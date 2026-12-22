import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { fail } from '../core/errors'
import { Print } from './codec'
import { exactMath } from './dmath'
import { Lobby } from './lobby'
import { Room, newId, type Member } from './room'
import { Session, fingerprint, plain, type Rules } from './session'
import { LETTERS, type Place } from './signal'
import type { Sim } from './link'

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
/** Someone in the room. */
export interface Person { id: string; name: string; /** This device. */ me: boolean; /** Leads the room. */ host: boolean; ready: boolean; /** People at their device. */ seats: number; /** The connection broke; they may come back. */ away: boolean; /** Milliseconds there and back, 0 if not known. */ ping: number; /** 'direct', 'relayed', 'tabs' or 'none'. */ line: string }
export type NetStatus = 'off' | 'connecting' | 'lobby' | 'playing' | 'catching up' | 'lost'
const ANIMALS = 'Otter Falcon Badger Lynx Panda Heron Fox Raven Bison Gecko Koala Marten Owl Puffin Seal Tiger Viper Wolf Yak Zebra Ibex Hare Crane Moose Newt Orca Quail Robin Stork Tapir'.split(' ')
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]

/** Online play. A game needs none of this to be played online; menus and special rules may use it. */
export class Net {
  /** Is online play switched on for this game? */ readonly enabled: boolean
  /** Why the last attempt failed or the room closed, in words for the player. */ why = ''
  /** @internal */ room?: Room
  /** @internal */ session?: Session
  /** The screen for opening and joining rooms. */ readonly lobby: Lobby
  /** Which scene start() begins, and with what. The lobby sets it from the game's modes and levels. */ scene = 'play'; params: any = {}
  private rules: Rules; private where: Place[]; private ice: RTCIceServer[]; private sim?: Sim; private late: boolean; private watchers = new Set<(what: string, who?: any) => void>(); private own: Record<string, any>
  private later: [string, number, any][] = []; private id = newId(); private go: Game['go']; private print?: string; private seats = 0

  constructor(readonly g: Game) {
    const p = g.config.players, o = typeof p === 'object' ? p : {}, t = g.tool.net ?? {}
    this.enabled = !!o.online; this.late = o.late !== false; this.own = g.save; this.sim = t.sim
    if (this.enabled && !((o.max ?? 1) > 1)) fail('players.online needs room for more than one player.', 'Say how many can play: players: { max: 4, online: true }.')
    // A game that was opened from a relay in the same network uses that one.
    const near = (globalThis as any).__GECO_RELAY; this.where = t.where ?? ['tabs', ...(near ? [near] : o.relay ? [o.relay].flat() : ['public'])]; this.ice = t.ice ?? [...STUN, ...(o.ice as any ?? [])]
    this.rules = { max: o.max ?? 1, bots: !!o.bots, leave: o.leave ?? 'bot', shared: new Map(), keep: t.keep }
    this.go = g.go.bind(g); g.go = (name, params = {}, fade = 0.35) => this.goOnline(name, params, fade)
    const alone = g._advance.bind(g), seed = g.newSeed
    g._advance = (real) => this.session?.on ? this.session.advance() : alone(real)
    g.newSeed = () => this.session?.on ? this.session.seed() : seed()
    g.inputs.source = (local) => this.session?.on ? this.session.frames(local) : local
    this.lobby = new Lobby(this)
  }

  // ---- what is going on ----
  get status(): NetStatus {
    const r = this.room; if (!r) return 'off'
    if (r.status === 'connecting') return 'connecting'; if (r.status === 'lost') return 'lost'
    return this.session?.catching ? 'catching up' : this.session?.on ? 'playing' : 'lobby'
  }
  /** Four letters that let others in. */
  get code() { return this.room?.code ?? '' }
  /** A link that opens the game and joins the room. Empty when the game was opened from a file and has no address. */
  get link() { return this.code && /^https?:/.test(location.protocol) ? `${location.href.split('#')[0]}#room=${this.code}` : '' }
  /** Does this device lead the room? */
  get host() { return !!this.room?.leads }
  /** Everyone in the room, in the order they came. */
  get people(): Person[] {
    const r = this.room; if (!r) return []
    return r.members.filter((m) => !m.pad).map((m) => { const l = r.lines.get(m.id); return { id: m.id, name: m.name, me: m.id === r.me.id, host: m.id === r.host, ready: m.ready, seats: m.seats, away: !!m.away, ping: Math.round(l?.rtt ?? 0), line: m.id === r.me.id ? '' : l?.kind ?? 'none' } })
  }
  /** Milliseconds there and back to the host. */
  get ping() { return Math.round(this.room?.lines.get(this.room.host)?.rtt ?? 0) }
  /** Milliseconds between pressing a button and seeing it. */
  get delay() { return Math.round(this.session?.delay ?? 0) }
  /** 0..1 while this device runs through what it missed, 1 otherwise. Leave out sounds and effects while it is below 1. */
  get progress() { const c = this.session?.catching; return c ? Math.min(0.999, (this.session!.step - c.from) / Math.max(1, c.to - c.from)) : 1 }
  /** Calls fn whenever something here changes, in every scene: g.net.watch((what, who) => redraw()). The same news comes as g.on('net', …) within a scene. */
  watch(fn: (what: string, who?: Person | Player) => void) { this.watchers.add(fn); return () => { this.watchers.delete(fn) } }
  private tell(what: string, who?: any) { for (const f of [...this.watchers]) f(what, who); this.g.emit('net', what, who) }

  // ---- the room ----
  /** Name of this device's player, kept between visits. */
  get name(): string { return this.own.$name || (this.own.$name = ANIMALS[crypto.getRandomValues(new Uint8Array(1))[0] % ANIMALS.length]) }
  set name(n: string) { this.own.$name = String(n).trim().slice(0, 16); this.room?.update({ name: this.name }) }
  /** How many people play at this device. */
  get local() { return this.seats || Math.max(1, this.g.players.filter((p) => p.local && !p.bot).length) }
  set local(n: number) { this.seats = Math.max(1, Math.min(4, this.rules.max, Math.round(n))); this.room?.update({ seats: this.seats }) }
  private make(): Room {
    if (!this.enabled) fail('This game is not set up for online play.', 'Add it: game({ players: { max: 4, online: true } }).')
    this.leave(); this.why = ''
    const room: Room = this.room = new Room(this.g.config.title, { id: this.id, name: this.name, seats: this.local }, { where: this.where, ice: this.ice, sim: this.sim, max: this.rules.max, version: this.print ??= this.version() }, {
      change: () => this.tell('change'), hello: () => session.greeting(),
      data: (from, d) => session.data(from, d),
      closed: () => session.on && !this.late ? `The game in room ${room.code} has started, and takes nobody in until it is over.` : '',
      joined: (m, hello) => { session.joined(m, hello); this.tell('in', this.person(m)) },
      left: (m) => { session.left(m); this.tell('out', this.person(m)) },
      led: (old) => { session.led(old); this.tell('host') },
      over: (why) => { this.why = why; session.stop(); if (this.room === room) this.room = this.session = undefined; this.mark(''); this.tell(why ? 'over' : 'left') },
    })
    const session: Session = this.session = new Session({ g: this.g, room, rules: this.rules, own: this.own, go: this.go, event: (kind, p) => {
      if (kind === 'stop') this.alone(); if (kind === 'start' || kind === 'stop') { room.facts = { playing: kind === 'start' }; if (room.leads) room.share() }
      this.tell(kind, p)
    } })
    return room
  }
  private person(m: Member) { return this.people.find((p) => p.id === m.id) }
  /** Opens a room and gives its code. */
  async create(code?: string): Promise<string> { const r = this.make(); await r.create(code); if (r.status === 'open') this.mark(r.code); return r.code }
  /** Joins the room with this code. False if that did not work; why says what to tell the player. */
  async join(code: string): Promise<boolean> {
    code = String(code).toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4 || [...code].some((c) => !LETTERS.includes(c))) { this.leave(); this.why = `"${code}" is not a room code. It has four letters, and none of them is A, E, I, L, O, Q, U or V.`; this.tell('over'); return false }
    const r = this.make(); await r.join(code); if (r.status === 'open') this.mark(code); return r.status === 'open'
  }
  /** Says whether this device's players are ready. */
  ready(on = true) { this.room?.update({ ready: on }) }
  /** Host: starts the game for everyone in the room. */
  start(scene = this.scene, params: any = this.params) {
    if (!this.room || !this.session) fail('g.net.start() needs a room.', 'Open one first: await g.net.create().')
    if (!this.host) fail('Only the host can start the game.', 'Check g.net.host, and offer g.net.ready() to the others.')
    if (!this.g.sceneTable()[scene]) fail(`g.net.start('${scene}'): there is no scene called "${scene}".`, `Scenes: ${Object.keys(this.g.sceneTable()).join(', ')}.`)
    this.session.start(scene, params)
  }
  /** Leaves the room. The others play on. */
  leave() { this.room?.leave() }
  /** Shows the code in the address, so that reloading the page comes back to the room. */
  private mark(code: string) { try { history.replaceState(null, '', code ? `#room=${code}` : location.pathname + location.search) } catch { /* not allowed for files in some browsers */ } }
  private alone() { const g = this.g, p = g.config.players, n = typeof p === 'object' ? p.min ?? 1 : 1; g.inputs.setPlayers(Math.max(1, n)); g.players.forEach((x, i) => { x.local = true; x.bot = false; x.device = 'keyboard'; x.name = `Player ${i + 1}`; x.view = i; x.data = {} }) }
  /** Everyone must run the same file: a sum over its code and its list of assets. */
  private version() { const p = new Print(); for (const s of document.scripts) if (!s.hasAttribute('data-asset')) p.text(s.textContent ?? ''); return p.value.toString(36) }

  // ---- for games and other parts of the engine ----
  /**
   * Sends an event to every machine, where it arrives on the same step: g.net.send('buy', 'sword'), and
   * g.on('buy', (player, what) => …). Use it for anything that does not come from g.input: a click on your own HTML, a menu.
   * Works offline too.
   */
  send(event: string, data?: any, player: Player = this.g.player) { const d = plain(data, `g.net.send('${event}')`); if (this.session?.on) this.session.order({ o: 'tell', i: player.index, k: event, d }); else this.later.push([event, player.index, d]) }
  /**
   * Asks one player something. show() runs only on that player's device and calls done(answer); every machine gets the answer on
   * the same step. Without a player the host decides. Gives undefined for a computer player, or if the player leaves.
   */
  choose<T>(player: Player | undefined, show: (done: (answer: T) => void) => void | (() => void)): Promise<T | undefined> {
    if (this.session?.on) return this.session.choose(player, show)
    return new Promise((r) => { if (player?.bot) return r(undefined); let close: any; close = show((v) => { this.later.push(['', 0, () => { if (typeof close === 'function') close(); r(v) }]) }) })
  }
  /** For parts of the engine: a value of theirs that must be the same on every machine when a scene starts, such as the chosen difficulty. */
  share(name: string, get: () => any, set: (v: any) => void) { this.rules.shared.set(name, { get, set }) }
  /** A number that sums up the whole state of the game; equal on every machine. */
  fingerprint() { return fingerprint(this.g) }

  /** @internal g.go called by a rule happens everywhere anyway; called by a button it has to be passed on */
  private goOnline(name: string, params: any, fade: number) {
    const s = this.session
    if (!s?.on || this.g._inTick || !this.g.sceneTable()[name]) return this.go(name, params, fade)
    if (name === 'title' && !this.g.over) { this.leave(); return this.go(name, params, fade) }
    s.order({ o: 'go', name, params: plain(params, 'params') ?? {}, fade })
  }
  /** @internal */ _tick() {
    if (this.session?.on) return this.session.tick()
    for (const [event, i, d] of this.later.splice(0)) if (event) this.g.emit(event, this.g.players[i] ?? this.g.player, d); else { this.g.clock.woke = true; d() }
  }
}
export const netPlugin: Plugin = {
  name: 'net', order: -60,
  install(g) { g.net = new Net(g); if (!g.net.enabled) exactMath(false) },
  sceneStart(g) { g.net.session?.sceneStart() },
  sceneReady(g) { g.net.lobby.arrive() },
  tick(g) { g.net._tick() },
}
