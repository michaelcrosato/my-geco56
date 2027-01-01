import type { SceneChangeOptions } from '../core/loading'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { resetIds } from '../core/entity'
import { fail, warn } from '../core/errors'
import { Print } from './codec'
import { exactMath } from './dmath'
import type { Sim } from './link'
import { Lobby } from './lobby'
import { PadHost, isPad, listed, runPad, travelLight } from './pad'
import { Room, newId, type Member } from './room'
import { Session, fingerprint, plain, type Company, type Rules, type Seat, type SessionHooks } from './session'
import { LETTERS, type Place } from './signal'
import { sourceOf, t } from '../ui/lines'

declare module '../input/input' {
  interface PlayersOptions {
    /** Address of your own relay (tools/relay.mjs), or a list, used instead of the free public services. Add 'public' to the list to keep those as well. */
    relay?: string | string[]
    /** What becomes of the character of someone who leaves an online game: the computer takes over ('bot', the default), or it is taken out of the world. */
    leave?: 'bot' | 'remove'
    /** Set false to let nobody in while an online game is running. */
    late?: boolean
    /** TURN servers of your own, for networks that block direct connections: [{ urls, username, credential }]. */
    ice?: object[]
  }
}
declare module '../game' {
  interface Game {
    /** Online play: the room, who is in it, and messages that reach every machine on the same step. */
    net: Net
  }
}
/** Someone in the room: a device with one or more people. */
export interface Person {
  id: string; name: string
  /** This device. */ me: boolean
  /** Leads the room. */ host: boolean
  ready: boolean
  /** People at that device. */ seats: number
  /** The connection broke; they may come back. */ away: boolean
  /** Milliseconds there and back, 0 while not known. */ ping: number
  /** How we are connected. */ line: 'direct' | 'relayed' | 'tabs' | 'none' | ''
  /** What they brought along: player.data for each person there. */ data: Record<string, any>[]
}
export type NetStatus = 'off' | 'connecting' | 'lobby' | 'playing' | 'catching up' | 'lost'
/** News: 'change' something to show, 'in' and 'out' the room, 'join' and 'leave' the game, 'wait' for the next scene, 'host' has changed, 'start', 'stop', 'live' after catching up, 'differ', 'over' with a reason in g.net.why, 'left'. */
export type NetNews = 'change' | 'in' | 'out' | 'join' | 'leave' | 'wait' | 'host' | 'start' | 'stop' | 'live' | 'differ' | 'over' | 'left'
/** What somebody is called who has not chosen a name yet. */ const animals = () => t`Otter Falcon Badger Lynx Panda Heron Fox Raven Bison Gecko Koala Marten Owl Puffin Seal Tiger Viper Wolf Yak Zebra Ibex Hare Crane Moose Newt Orca Quail Robin Stork Tapir` /* first names for players who have not chosen one: animals, each in one word, with a blank between two */.split(/\s+/)
/** The script this code is in. */ const SELF = typeof document === 'object' ? document.currentScript?.textContent ?? '' : ''
/** The list of what is in the file, as it was before a controller left most of it out. */
const whole = isPad() ? listed() : undefined; if (whole !== undefined) travelLight()
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], TAB = 'geco-room'

/** Online play. A game needs none of this to be played online; screens of your own and special rules may use it. */
export class Net {
  /** Is online play switched on for this game? */ readonly enabled: boolean
  /** Why the last attempt failed or the room closed, in words for the player. */ why = ''
  /** What start() begins. The lobby sets it from the game's modes and levels. */ scene = 'play'; params: any = {}
  /** The screen for opening and joining rooms. */ readonly lobby: Lobby
  /** @internal */ room?: Room
  /** @internal */ session?: Session
  /** Phones used as controllers for this screen, once openPads() was called. */ pads?: PadHost; /** @internal This page is such a phone: says how its talk with the screen goes. */ phone?: () => string
  private rules: Rules; private where: Place[]; private ice: RTCIceServer[]; private sim?: Sim; private late: boolean; private id = newId(); private people_ = 0; private brings: Record<string, any>[] = []
  private watchers = new Set<(what: NetNews, who?: any) => void>(); private later: (() => void)[] = []; private own: Record<string, any>; private go: Game['go']; private print?: string

  constructor(readonly g: Game) {
    const p = g.config.players, o = typeof p === 'object' ? p : {}, t = g.tool.net ?? {}, near = (globalThis as any).__GECO_RELAY
    this.enabled = !!o.online || g.hub.mode === 'shared-world' || !!g.tool.net && !!g.config.hub?.play?.some((w) => w.startsWith('shared-world')) /* ./geco net tries what 52in1 will play */; this.late = o.late !== false; this.own = g.save; this.sim = t.sim
    if (o.online && !((o.max ?? 1) > 1)) fail('players.online needs places for more than one player.', 'Say how many can play: players: { max: 4, online: true }.')
    // A game that was opened from a relay in the same network uses that one.
    this.where = t.where ?? ['tabs', ...(near ? [near] : o.relay ? [o.relay].flat() : ['public'])]; this.ice = t.ice ?? [...STUN, ...(o.ice as any ?? [])]
    this.rules = { max: typeof p === 'number' ? p : o.max ?? 1, bots: !!o.bots, leave: o.leave ?? 'bot', shared: new Map(), keep: t.keep, outfit: (seats, seed) => this.outfit(seats, seed) }
    this.go = g.go.bind(g); g.go = (name, params = {}, o = {}) => this.goOnline(name, params, o)
    // A scene that was given no seed gets one that all machines share.
    const enter = g._enter.bind(g); g._enter = (name, params) => {
      if (!this.session?.on) return enter(name, params)
      const { tool } = g, own = tool.seed; tool.seed = this.session.seed(); const done = enter(name, params); if (own === undefined) delete tool.seed; else tool.seed = own; return done
    }
    if (this.enabled) this.takeInput()
    // The person at this device has a place before the computer hands it over, so that camera and displays are made for them.
    const own = Object.getOwnPropertyDescriptor(g, 'player')?.get; if (this.enabled && own) Object.defineProperty(g, 'player', { get: () => this.session?.on && this.session.seats.length ? this.session.player : own.call(g), configurable: true })
    this.lobby = new Lobby(this); if (this.enabled) this.wrapScreens()
    addEventListener('pagehide', () => this.leave())
  }
  /** What someone reads or chooses on one screen has to reach the rules of every machine on the same step. */
  private wrapScreens() {
    const g = this.g as any, { menu, ask, say, report, shop } = g, sheet = g.ui?.sheet.bind(g.ui), screen = g.ui?.screen.bind(g.ui)
    // What a button of somebody's own pause menu opens is theirs alone.
    const on = () => this.session?.on && !g.ui?.shell.acting
    if (menu) g.menu = (o: any) => on() ? this.choose(o?.player, (done) => { menu(o).then(done) }).then((x) => x ?? null) : menu(o)
    if (sheet) g.ui.sheet = (o: any) => { if (!on()) return sheet(o); let here: any; return Object.assign(this.choose(o?.player, (done) => { here = sheet(o); here.then(done); return here.close }).then((x) => x ?? null), { close: () => here?.close(), redraw: () => here?.redraw() }) }
    if (screen) g.ui.screen = (html: any, o: any) => { if (!on() || o?.title) return screen(html, o); let here: any; const none = document.createElement('div'), out = this.choose(o?.player, (done) => { here = screen(html, o); here.then(done); return here.close }).then((x) => x ?? null); return Object.defineProperty(Object.assign(out, { close: () => here?.close(), redraw: () => here?.redraw() }), 'el', { get: () => here?.el ?? none /* somebody else has it before them */ }) }
    if (ask) g.ask = (q: string, a: string[], o: any) => { if (!on()) return ask(q, a, o); const free = g.config.waits === false ? undefined : g.update(() => { if (!g.over) for (const p of g.players) if (p.entity && !p.bot && (!o?.player || p === o.player)) p.entity.safe = Math.max(p.entity.safe, 0.3) }); return this.choose(o?.player, (done) => { ask(q, a, o).then(done) }).then((x) => { free?.(); return x ?? o?.cancel ?? 0 }) }
    if (report) g.report = (o: any) => on() ? this.choose(o?.player ?? 'all', (done) => { report(o).then((yes: boolean) => done(yes ? 1 : 0)); return () => g.ui?.boxes?.shut?.() }).then((x) => x !== 0) : report(o)
    // The host shops, and what they bought is written down everywhere at once.
    if (shop) g.shop = (o: any) => { if (!on() || !o?.keep) return shop(o); const at = Object.fromEntries([o.keep, o.money, '$own'].filter((k) => k && g.save[k] !== undefined).map((k) => [k, g.save[k]])), was = at[o.keep]; return this.choose(undefined, (done) => { shop({ ...o, change: undefined }, at).then(() => done(at)) }).then((x) => { Object.assign(g.save, x); const now = g.save[o.keep]; if (now !== was) o.change?.(now); return now }) }
    if (say) g.say = (who: any, text: string, o: any) => on() ? this.choose(o?.player ?? 'all', (done) => { say(who, text, o).then(() => done(1)); return () => g.ui?.talk?.skip?.() }).then(() => {}) : say(who, text, o)
  }

  /**
   * Computer players made with g.bot() in an online scene, also anew for each round: a person stays a person, and the computer only plays for them
   * once they have left. Whoever leaves without having got one is played like the others.
   */
  lendBots() {
    const g = this.g as any, was = g.bot; if (typeof was !== 'function' || was.lent) return
    g.bot = Object.assign((p: Player, how: any, o?: any) => {
      const s = this.session, person = s?.on && p?.input && s.seats[p.index]?.bot === false, { device } = p ?? {}, made = was(p, how, o)
      if (s?.on) s.standIn = [how, o]; if (person) { p.bot = false; p.device = device } return made
    }, { lent: true })
  }
  private takeInput() { this.g.inputs.source = (local) => { this.pads?.fill(local); return this.session?.on ? this.session.frames(local) : local } }
  private get setup() { return { where: this.where, ice: this.ice, sim: this.sim, max: this.rules.max, version: this.print ??= this.version() } }
  /** @internal */ get padSetup() { return this.setup }
  /** Can phones be controllers here? Only when the game is at a web address that they can open. */
  get canPads() { return /^https?:/.test(location.protocol) && typeof (this.g.inputs.devices as any).offer === 'function' }
  /** Lets phones be controllers for this screen: they scan the code of g.net.pads.link. Gives the four letters. Works in games without online play as well. */
  async openPads(): Promise<string> {
    if (!this.canPads) fail('Phones cannot be controllers here.', 'They have to open this game themselves, so it must be at a web address: put it on a web page, or use ./geco serve <game>.')
    if (!this.pads) {
      this.pads = new PadHost(this, this.setup, () => { if (this.pads && this.enabled && this.pads.phones.size > this.seats) this.seats = this.pads.phones.size; this.tell('change') }); this.takeInput()
      const d = this.g.inputs.devices as any, rumble = d.rumble.bind(d); d.rumble = (p: Player, s: number, t: number, high?: number) => { if (!this.pads?.rumble(p, s, t)) rumble(p, s, t, high) }; await this.pads.open()
    } return this.pads.code
  }

  // ---- what is going on ----
  /** 'off', 'connecting', in the 'lobby', 'playing', 'catching up' after joining late, or 'lost' while looking for the others. */
  get status(): NetStatus {
    const r = this.room; if (!r) return !this.session?.on ? 'off' : this.session.catching ? 'catching up' : 'playing'
    if (r.status === 'connecting' || r.status === 'closed') return 'connecting'; if (r.status === 'lost') return 'lost'
    return this.session?.catching ? 'catching up' : this.session?.on ? 'playing' : 'lobby'
  }
  /** Four letters that let others in. */
  get code() { return this.room?.code ?? '' }
  /** A link that opens the game and joins the room. Empty when the game was opened from a file, which has no address for others. */
  get link() { return this.code && /^https?:/.test(location.protocol) ? `${location.href.split('#')[0]}#room=${this.code}` : '' }
  /** Does this device lead the room? */
  get host() { return !!(this.room ?? this.session?.h.room)?.leads }
  /** Everyone in the room, in the order they came. */
  get people(): Person[] {
    const r = this.room, s = this.session; if (!r && s?.on) return s.h.room.here.map((m) => ({ id: m.id, name: m.name, me: m.id === s.h.room.me.id, host: m.id === s.h.room.host, ready: true, seats: m.seats, away: false, ping: 0, line: 'direct', data: [] })); return r ? r.members.filter((m) => !m.pad).map((m) => { const l = r.lines.get(m.id), me = m.id === r.me.id; return { id: m.id, name: m.name, me, host: m.id === r.host, ready: m.ready, seats: m.seats, away: !!m.away, ping: Math.round(l?.rtt ?? 0), line: me ? '' : l?.kind ?? 'none', data: m.data ?? [] } }) : []
  }
  /** Milliseconds to the host and back. */
  get ping() { return Math.round(this.room?.lines.get(this.room.host)?.rtt ?? 0) }
  /** Milliseconds between pressing a button and seeing what it does. 0 for the host. */
  get delay() { return Math.round(this.session?.delay ?? 0) }
  /** 0 to 1 while this device runs through what it missed, otherwise 1. Leave out sounds and effects while it is below 1. */
  get progress() { const c = this.session?.catching; return c ? Math.min(0.999, (this.session!.step - c.from) / Math.max(1, c.to - c.from)) : 1 }
  /** Calls fn with every piece of news, in all scenes, until you call the function it returns. Within a scene g.on('net', fn) hears the same. Only for screens: rules use g.on('join', (player) => …) and g.on('leave', (player) => …). */
  watch(fn: (what: NetNews, who?: Person | Player) => void) { this.watchers.add(fn); return () => { this.watchers.delete(fn) } }
  private tell(what: NetNews, who?: Person | Player) { for (const f of [...this.watchers]) f(what, who); this.g.emit('net', what, who) }

  // ---- the room ----
  /** Name of this device's player, kept between visits. Up to 16 letters. */
  get name(): string { if (this.own.$name) return this.own.$name; const l = animals(); return this.own.$name = l[crypto.getRandomValues(new Uint8Array(1))[0] % l.length] }
  set name(n: string) { this.own.$name = String(n).trim().slice(0, 16); this.room?.update({ name: this.name }) }
  /** How many people play at this device. */
  get seats() { return this.people_ || 1 }
  set seats(n: number) { this.people_ = Math.max(1, Math.min(4, this.rules.max, Math.round(n) || 1)); this.room?.update({ seats: this.people_ }) }
  /** Values for player.data on every machine when the game starts: g.net.bring({ car: 'taxi' }). person is 0 for the first at this device. */
  bring(data: Record<string, any>, person = 0) { this.brings[person] = { ...this.brings[person], ...plain(data, 'g.net.bring()') }; for (let i = 0; i < person; i++) this.brings[i] ??= {}; this.room?.update({ data: this.brings }) }
  private make(id = this.id): Room {
    if (!this.enabled) fail('This game is not set up for online play.', 'Add it: game({ players: { max: 4, online: true } }).')
    this.leave(); this.why = ''; const picks = (this.g.config as any).menu?.picks; if (picks && !this.brings[0]) this.brings[0] = Object.fromEntries(Object.entries(this.own.$picks ?? {}).filter(([k]) => k in picks))
    const room: Room = this.room = new Room(sourceOf(this.g.config.title), { id, name: this.name, seats: this.seats, data: this.brings }, this.setup, {
      change: () => this.tell('change'), hello: () => session.greeting(), lost: () => session.lost || !!room.facts.playing && !session.on, data: (from, d) => session.data(from, d),
      closed: (m) => session.on && !this.late && !session.seats.some((s) => s.peer === m.id) /* whoever has a place in it may come back */,
      joined: (m, hello) => { session.joined(m, hello); this.tell('in', this.person(m)) },
      left: (m) => { const who = this.person(m); session.left(m); this.tell('out', who) },
      led: (old) => { session.led(old); this.tell('host', this.people.find((p) => p.host)) },
      over: (why) => { this.why = why; session.stop(); if (this.room === room) this.room = this.session = undefined; this.mark(''); this.tell(why ? 'over' : 'left') },
    })
    const session = this.sessionIn(room, (on) => { room.facts = { ...room.facts, playing: on }; if (room.leads) room.share() })
    return room
  }
  /** @internal A session among those who are there, in a room of our own or in a round of 52in1. */
  sessionIn(room: Company, said?: (on: boolean) => void, more?: Pick<SessionHooks, 'begins' | 'first' | 'pressed' | 'stepped'>): Session {
    const session: Session = this.session = new Session({ g: this.g, room, rules: this.rules, own: this.own, go: this.go, ...more, event: (kind, p) => {
      if (kind === 'start' || kind === 'stop') { const on = kind === 'start', shell = (this.g as any).ui?.shell; this.g.pace = on ? () => session.advance() : undefined; if (shell) { shell.online = on; if (on) { shell.seated = true; shell.acted = false } } if (on) this.sayWhatRuns(shell); else this.alone(); said?.(on) }
      this.tell(kind, p)
    } }); return session
  }
  private person(m: Member) { return this.people.find((p) => p.id === m.id) }
  /** Opens a room and gives its code: four letters for the others. */
  async create(code?: string): Promise<string> { const r = this.make(); await r.create(code); if (r.status === 'open') this.mark(r.code); return r.code }
  /** Joins the room with this code. False if that did not work; g.net.why then says why, for the player. */
  async join(code: string): Promise<boolean> {
    code = String(code).toUpperCase().replace(/[^A-Z]/g, '')
    if (code.length !== 4 || [...code].some((c) => !LETTERS.includes(c))) { this.leave(); this.why = code ? t`${code} is not the code of a room. A code has four letters, and never A, E, I, L, O, Q, U or V.` : t`This is not the code of a room. A code has four letters, and never A, E, I, L, O, Q, U or V.`; this.tell('over'); return false }
    const r = this.make(); await r.join(code); if (r.status === 'open') this.mark(code); return r.status === 'open'
  }
  /** For the host: tells everybody what the room is about to play: whom the computer plays, and the rules in words. */
  tellFacts(o: Record<string, any>) { const r = this.room; if (!r?.leads || Object.entries(o).every(([k, v]) => JSON.stringify(r.facts[k]) === JSON.stringify(v))) return; r.facts = { ...r.facts, ...o }; r.share() }
  /** Tells the others whether the people at this device are ready. */
  ready(on = true) { this.room?.update({ ready: on }) }
  /** For the host: starts the game for everyone in the room. */
  start(scene = this.scene, params: any = this.params) {
    if (!this.room || !this.session) fail('g.net.start() needs a room.', 'Open one first: await g.net.create().')
    if (!this.host) fail('Only the host can start the game.', 'Check g.net.host, and offer g.net.ready() to the others.')
    if (!this.g.sceneTable()[scene]) fail(`g.net.start('${scene}'): there is no scene called "${scene}".`, `Scenes: ${Object.keys(this.g.sceneTable()).join(', ')}.`)
    this.session.start(scene, params)
  }
  /** Leaves the room. The others play on, and if this device led the room, the next one does. */
  leave() { this.room?.leave() }
  /** Puts the code in the address of the page, so that reloading it, or passing the address on, leads to the room. */
  private mark(code: string) { try { history.replaceState(history.state, '', code ? `#room=${code}` : location.pathname + location.search); if (code) sessionStorage.setItem(TAB, JSON.stringify({ code, id: this.id, host: this.host })) } catch { /* files and some frames do not allow it */ } }
  /** @internal The first scene stands. A link with the code of a room goes straight there; a page that was reloaded goes back to its room and its place. */
  _arrive() {
    const code = /[#&]room=([a-z]{4})\b/i.exec(location.hash)?.[1]?.toUpperCase(); if (!code || !this.enabled) return
    let was: any; try { was = (performance.getEntriesByType('navigation')[0] as any)?.type === 'reload' && JSON.parse(sessionStorage.getItem(TAB) ?? 'null') } catch { /* no storage here */ }
    if (was?.code === code) this.id = was.id
    const back = was?.code === code; void this.lobby.enter(async () => { const ok = await this.join(code); if (!ok && back && was.host) await this.create(code) }, code, back)
  }
  /** Back to playing alone. In the middle of a scene the computer takes over for everybody else. */
  private alone() {
    if (this.g.sceneName !== 'title') { for (const p of this.g.players) if (!p.local) { p.local = p.bot = true; p.device = 'bot' } return }
    const g = this.g, I = g.inputs as any, p = g.config.players, least = I.least ?? Math.max(1, typeof p === 'object' ? p.min ?? 1 : 1); g.inputs.setPlayers(I.fills ? I.most : least)
    g.players.forEach((x, i) => { x.local = true; x.bot = i >= least; x.device = x.bot ? 'bot' : 'keyboard'; x.name = `Player ${i + 1}`; x.view = 0; x.data = {} })
  }
  /** Everyone must run the same file: a sum over its code and its list of assets. */
  private version() { const p = new Print(); p.text(SELF); p.text(whole ?? listed()); return p.value.toString(36) }
  /** Everyone gets one of each of the game's menu.picks: their own choice, or one that is still free. */
  private outfit(seats: Seat[], seed: number) {
    for (const [k, c] of Object.entries((this.g.config as any).menu?.picks ?? {}) as [string, any][]) seats.forEach((s, i) => {
      const taken = new Set(seats.slice(0, i).map((x) => x.data?.[k])), fine = (id: any) => c.items.some((x: any) => x.id === id) && (c.same || !taken.has(id)); if (fine(s.data?.[k])) return
      const free = c.items.filter((x: any) => !x.locked && fine(x.id)), list = free.length ? free : c.items; s.data = { ...s.data, [k]: list[(seed + i * 7) % list.length].id }
    })
    // The computer goes by the name of whom it plays, as in the lobby at home.
    for (const s of seats) if (s.bot && /^CPU \d+$/.test(s.name)) for (const [k, c] of Object.entries((this.g.config as any).menu?.picks ?? {}) as [string, any][]) { const it = c.items.find((x: any) => x.id === s.data?.[k]); if (!it?.model && !it?.image) continue; const own = sourceOf(it.label); let name = own; for (let i = 2; seats.some((x) => x !== s && x.name === name); i++) name = `${own} ${i}`; s.name = name; break }
  }
  /** The end screens want to know which mode and level this is, on every machine. */
  private sayWhatRuns(shell: any) { const p = this.session?.scene?.params ?? this.params, m = (this.g.config as any).menu; if (!shell?.run || !m) return; const mode = m.modes?.find((x: any) => x.id === p?.mode), list = mode?.levels === false ? [] : mode?.levels ?? m.levels ?? []; shell.run = { mode, level: list.find((x: any) => x.id === p?.level), list } }

  // ---- for games and other parts of the engine ----
  /**
   * Sends an event to every machine, where it arrives on the same step: g.net.send('buy', 'sword'), and
   * g.on('buy', (player, what) => …). For everything that does not come from g.input, such as a click on HTML of your own. Works offline too.
   */
  send(event: string, data?: any, player: Player = this.g.player) {
    const d = plain(data, `g.net.send('${event}')`)
    if (this.session?.on) this.session.order({ o: 'tell', i: player.index, k: event, d }); else this.later.push(() => this.g.emit(event, player, d))
  }
  /**
   * Asks something on a screen of your own and gives every machine the answer on the same step. show(done) runs only on that player's
   * device; without a player the host decides, and with 'all' everybody sees it and the first answer counts. It may return a function
   * that takes the screen away. Gives undefined for a computer player, or if the player leaves. g.menu, g.ask and g.say do this by themselves.
   */
  choose<T>(who: Player | 'all' | undefined, show: (done: (answer: T) => void) => void | (() => void)): Promise<T | undefined> {
    if (this.session?.on) return this.session.choose(who, show)
    return new Promise((r) => { if (typeof who === 'object' && who.bot) return r(undefined); let close: any; close = show((v) => { this.later.push(() => { this.g.clock.woke = true; if (typeof close === 'function') close(); r(v) }) }) })
  }
  /** For parts of the engine: a value of theirs that must be the same on every machine when a scene starts. The host's counts. */
  share(name: string, get: () => any, set: (v: any) => void) { this.rules.shared.set(name, { get, set }) }
  /** A number that sums up the whole state of the game, equal on every machine. */
  fingerprint() { return fingerprint(this.g) }

  /** g.go called by a rule happens on every machine anyway. Called by a button, it has to be passed on. */
  private goOnline(name: string, params: any, o: SceneChangeOptions | number) {
    const s = this.session; if (!s?.on || this.g._inTick || !this.g.sceneTable()[name]) return this.go(name, params, o)
    // "Quit to title" while the game is running is for this device alone; after the round it takes everyone back to the lobby.
    if (name === 'title' && !this.g.over) { this.leave(); return this.go(name, params, o) }
    s.order({ o: 'go', name, params: plain(params, 'params') ?? {}, how: plain(o, 'g.go') })
  }
  /** @internal */ _tick() { if (this.session?.on) this.session.tick(); else for (const f of this.later.splice(0)) f() }
}
export const netPlugin: Plugin = {
  name: 'net', order: -60,
  install(g) {
    const n = g.net = new Net(g); if (isPad()) { runPad(n, n.padSetup); return } if (!n.enabled) { exactMath(false); return }
    // Other parts may rearrange the players when a scene starts; online they sit where the host put them.
    g.plugins.push({ name: 'net seats', order: 999, sceneStart() { const s = n.session; if (s) s.partsListen = s.listening; n.lendBots(); if (s?.on && (g.players.length !== s.seats.length || g.players.some((p, i) => p.bot !== s.seats[i].bot || p.name !== s.seats[i].name))) { warn('Something changed g.players while an online scene was starting.', 'Online, the lobby decides who plays. Leave g.players and g.inputs.setPlayers alone while g.net.status is not "off".'); s.sit() } } })
  },
  sceneStart(g) { resetIds(); g.net.session?.sceneStart() },
  sceneReady(g) { g.net.session?.sceneReady(); if (!isPad()) g.net.lobby.sceneReady(); g.net.pads?.seat() },
  tick(g) { g.net._tick() },
  frame(g, dt) { g.net.lobby.frame(dt); g.net.pads?.frame(dt) },
}
