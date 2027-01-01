// Lockstep. Every machine runs the same steps from the same input, so only input travels. The host puts everybody's input in
// order, one bundle per step. The bundles since the scene began are kept: playing them again is how someone joins late,
// comes back, or gets back in step.
import type { SceneChangeOptions } from '../core/loading'
import type { Game } from '../game'
import { HZ, STEP } from '../core/time'
import { FRAME_BYTES, type Player } from '../input/input'
import { report, warn } from '../core/errors'
import { Log, Print, Reader, Writer, getChange, putChange, sameFrame, toBytes, toText } from './codec'
import { Feed, Pace, blank, rest } from './pace'
import type { Member } from './room'

/** What a session needs of those who play together: who is there, who leads, and a way to each of them. A room of our own (room.ts), or a round of 52in1 (hub/world.ts). */
export interface Company {
  readonly me: { id: string; seats: number }; readonly leads: boolean; readonly host: string; readonly term: number; readonly here: Member[]; readonly facts: Record<string, any>
  member(id: string): Member | undefined
  readonly lines: ReadonlyMap<string, { readonly kind: string; /** Milliseconds that a line wants between two packets. */ readonly gap: number; /** Bytes that still wait in it. */ readonly owed: number }>
  /** sure: it arrives, and in order. */ send(to: string, d: Uint8Array, sure: boolean): void
  /** Tells everyone for how many milliseconds we may not answer; 0: that is over. */ busy(ms: number): void
  /** The most bytes of one message. */ readonly most: number
  /** Where messages are counted one packet goes to all at once: so many bytes fit into it, and so many milliseconds lie between two. */ readonly cast?: { bytes: number; every: number; send(d: Uint8Array): void }
}
/** One place in g.players and who has it. */
export interface Seat {
  /** Whose device; '' for a computer player. */ peer: string
  /** Which person at that device. */ sub: number
  name: string; bot: boolean; /** Default: that of the place. */ color?: string
  /** The person left during this scene; the computer has the place until it ends. */ gone?: boolean
  data?: any
}
/** All that is needed to build a scene the same way everywhere. at is the number of its first step. */
export interface SceneStart { name: string; params: any; seed: number | string; at: number; session: any; save: any; shared: Record<string, any>; seats: Seat[] }
/** Something that happens on the same step on every machine, besides input. */
type Order = { o: 'join'; i: number; seat: Seat } | { o: 'wait'; seat: Seat } | { o: 'leave'; i: number } | { o: 'unwait'; peer: string } | { o: 'tell'; i: number; k: string; d: any } | { o: 'go'; name: string; params: any; how: SceneChangeOptions | number }
export interface Rules {
  max: number; bots: boolean
  /** What becomes of a leaver's character. */ leave: 'bot' | 'remove'
  /** Completes what the players and computer players chose, so that nobody goes without. The same everywhere. */ outfit(seats: Seat[], seed: number): void
  /** Values that other parts keep for themselves and that must be the same everywhere. */ shared: Map<string, { get(): any; set(v: any): void }>
  /** Tools: carry on when machines differ. */ keep?: boolean
}
export interface SessionHooks {
  g: Game; room: Company; rules: Rules
  /** The player's own saved values. */ own: Record<string, any>
  /** The game's own g.go. */ go(name: string, params: any, o: SceneChangeOptions | number): void
  event(kind: 'start' | 'stop' | 'live' | 'join' | 'leave' | 'wait' | 'differ', p?: Player): void
  /** May the first step of a scene be taken by now? And what comes right before it. */ begins?(): boolean; first?(): void
  /** Guest: an input of this device sets out; and a step has been taken, in time with the others. */ pressed?(seq: number, f: Uint8Array): void; stepped?(): void
}
// Kinds of packets.
const SCENE = 1, STEPS = 2, INPUT = 3, PRINT = 4, NOTE = 5, CAST = 6
/** So many steps are said again in a packet for all: whoever missed half a second of them asks. */
const AGAIN = 30

const copy = (v: any) => v === undefined ? undefined : JSON.parse(JSON.stringify(v)), draw = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1
/** A copy that can be sent. What cannot is left out, with a warning that says where it was. */
export function plain(v: any, where: string, depth = 0): any {
  if (v === undefined || v === null || typeof v === 'string' || typeof v === 'boolean') return v
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (Array.isArray(v)) return v.map((x, i) => plain(x, `${where}[${i}]`, depth + 1) ?? null)
  const proto = typeof v === 'object' && Object.getPrototypeOf(v)
  if (depth < 12 && (proto === Object.prototype || proto === null)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x, `${where}.${k}`, depth + 1)]).filter((e) => e[1] !== undefined))
  warn(`${where} cannot be sent to the other players: it is ${typeof v === 'function' ? 'a function' : proto ? `a ${v.constructor.name}` : `a ${typeof v}`}.`, 'Online, the parameters of a scene, g.session, g.save and player.data travel to everyone. Keep only numbers, text, true or false, lists and plain objects in them: a position as [x, y, z], an entity by its name.')
}
/** Names that begin with $ are settings of the device, except the options of the game itself, such as the difficulty, and what is being played: the campaign, the town. */
const mine = (k: string | symbol) => typeof k === 'string' && k[0] === '$' && !/^\$(options|campaign|battle|days|town_\w+)$/.test(k)
const saved = (o: Record<string, any>, where = 'g.save') => plain(Object.fromEntries(Object.keys(o).filter((k) => !mine(k)).map((k) => [k, o[k]])), where)
/** g.save for a guest: the host's values, kept in memory only, and the guest's own settings. */
function guestSave(own: Record<string, any>, shared: Record<string, any>) {
  const at = (k: string | symbol) => mine(k) ? own : shared
  return new Proxy(shared, { get: (_, k) => at(k)[k as string], set: (_, k, v) => { at(k)[k as string] = v; return true }, deleteProperty: (_, k) => delete at(k)[k as string], has: (_, k) => k in at(k) })
}
/** A number that sums up the state of the game. The same on every machine, or they have drifted apart. */
export function fingerprint(g: Game): number {
  const p = new Print(); for (const n of g.rng.save()) p.add(n)
  for (const e of g.entities) { p.add(e.id); p.add(e.pos.x); p.add(e.pos.y); p.add(e.pos.z); p.add(e.vel.x); p.add(e.vel.y); p.add(e.vel.z); p.add(e.quat.y); p.add(e.quat.w); p.add(e.hp) }
  for (const q of g.players) p.add(q.score)
  return p.value
}
/** What the host knows of one guest's machine. */
class Guest {
  feed: Feed; sentAt = 0; /** Number of their last input that counted on the step before. */ used = 0
  /** Knows whose steps the host has, and has given up those of its own that are not among them. */ told = false; /** Has built the scene. */ ready = false; /** Number of the newest packet from them, and the last step that was sent for certain. */ nr = 0; bulk = 0
  /** The last step they hold, the term in which they told us, and the last step they ran. */
  constructor(seats: number, public have: number, public term: number, public ran = have) { this.feed = new Feed(seats) }
}

export class Session {
  /** Playing now. */ on = false
  /** Number of the last step run, counted through all scenes. */ step = 0
  log = new Log(1); scene!: SceneStart; seats: Seat[] = []
  readonly pace = new Pace()
  /** Set while this machine runs through steps it missed. */ catching?: { from: number; to: number }
  /** Milliseconds from pressing a button to its effect, on a guest's machine: the middle one of the last few. */
  get delay() { return [...this.delays].sort((a, b) => a - b)[this.delays.length >> 1] ?? 0 }
  /** How often a machine was found to differ, where it was first, and how often this one played the scene again. */ differed = 0; differ?: { step: number; peer: string }; mended = 0

  // time
  private last = performance.now(); private due = 0; private alpha = 1; private shown = 0; private busy = false; private rate = 1; private did = 0; private should = 0; private holdUntil = 0
  private starting?: SceneStart; private entering?: SceneStart
  /** Places that will be ours later in this scene. Someone who comes late builds it knowing which character to look at. */ private places: number[] = []
  // input
  private now: Uint8Array[] = []; private reader?: Reader; private changed = 0; private took = false; private today: Order[] = []
  /** Guest: number of our newest input, and of the last one that has counted, by the step that was just run. */ newest = 0; used = 0
  private delays: number[] = []; private mine: { seq: number; f: Uint8Array }[] = []; private told = 0; private sentAt = 0; private nr = 0; private probe?: { seq: number; at: number; step?: number }
  // the host's side
  readonly guests = new Map<string, Guest>(); private orders: Order[] = []; private gather = 0; private asked = 0; private lastGo = -1e9; private castAt = 0; private wantAt = 0
  // the rest
  private waiting: Seat[] = []; private prints = new Map<number, number>(); private mendAt = 0; private stale = false; private taken = false
  /** The number of the host that puts the steps in order, drawn when it began to. Guest: 0 until it is known up to which step its own log is the same as that host's. */ private reign = 0; private wonderedAt = 0
  /** What somebody has told a new host who still asks around: whose steps they have. */ private given?: { from: string; reigns: [number, number][]; last: number }
  private asks = 0; private open = new Map<number, { who: number; show(): void; done(v: any): void; close?: any; said?: any }>()

  constructor(readonly h: SessionHooks) {}
  private get g() { return this.h.g }
  private get room() { return this.h.room }
  private get leads() { return this.h.room.leads }
  private get others() { return this.room.here.filter((m) => m.id !== this.room.me.id && !m.pad) }

  // ---- scenes ----
  /** Host: starts a scene for everyone in the room. */
  start(name: string, params: any) {
    const seats: Seat[] = []
    for (const m of this.room.here) if (!m.pad) for (let sub = 0; sub < m.seats && seats.length < this.h.rules.max; sub++) seats.push(this.seatFor(m, sub))
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]; this.fill(seats, seed, params); this.guests.clear(); this.orders = []; this.rate = 1; this.gather = 0; this.log = new Log(this.step + 1); this.log.mark(this.step + 1, this.reign = draw())
    const s: SceneStart = { name, params: plain(params, 'params') ?? {}, seed, at: this.step + 1, session: plain(this.g.session, 'g.session') ?? {}, save: saved(this.h.own), shared: this.sharedNow(), seats }
    for (const m of this.others) this.invite(m, s)
    this.begin(s)
  }
  private seatFor(m: Member, sub: number): Seat { return { peer: m.id, sub, name: sub ? `${m.name} ${sub + 1}` : m.name, bot: false, data: copy(m.data?.[sub]) } }
  /** Computer players take the empty places; in a challenge only as many as belong to it. */
  private fill(seats: Seat[], seed: number, params?: any) {
    const { bots, max } = this.h.rules, dare = this.dare(params), most = dare ? Math.min(max, seats.length + dare.bots) : bots ? max : 0; for (let n = 1; seats.length < most; n++) if (!seats.some((s) => s.name === `CPU ${n}`)) seats.push({ peer: '', sub: 0, name: `CPU ${n}`, bot: true, data: copy(this.room.facts.bots?.[n - 1]) })
    this.h.rules.outfit(seats, seed)
  }
  private dare(params: any) { return this.g.challenges?.list.find((c) => c.id === params?.challenge) }
  private sharedNow() { return Object.fromEntries([...this.h.rules.shared].map(([k, x]) => [k, plain(x.get(), k)])) }
  /** Host: sends one member the scene, and which places are or will be theirs. What happened in it so far follows. */
  private invite(m: Member, s: SceneStart, places: number[] = []) { const x = new Guest(m.seats, s.at - 1, this.room.term); x.told = !this.gather; this.guests.set(m.id, x); this.room.send(m.id, new Writer().u8(SCENE).num(this.room.term).json(s).json(places).json(this.log.reigns).done(), true) }
  /** Everybody knows the scene already, and builds it as the first of the page. All saves are new, and so the same. */
  stand(o: Omit<SceneStart, 'at' | 'session' | 'save' | 'shared'>) {
    const s: SceneStart = { ...o, at: 1, session: {}, save: saved(this.h.own), shared: this.sharedNow() }; this.on = true; this.entering = s; this.step = s.at - 1; this.log = new Log(s.at); this.log.mark(s.at, this.reign = 1) /* the same host for everybody, until the end */; if (this.leads) for (const m of this.others) { const x = new Guest(m.seats, this.step, this.room.term); x.told = true; this.guests.set(m.id, x) } this.h.event('start')
  }
  private begin(s: SceneStart) { this.on = true; this.g.paused = false; this.starting = s; this.stale = false; this.last = performance.now(); this.h.event('start') }
  /** Builds the scene from its beginning. */
  private async enter(s: SceneStart) {
    const g = this.g; this.room.busy(30000); this.entering = s; this.step = s.at - 1; this.due = 0; this.pace.reset(); this.mine = []; this.probe = undefined; this.used = 0; this.newest = 0
    await g._enter(s.name, copy(s.params))
    this.last = performance.now()
    if (this.leads) this.hold(12000)
    else { this.catching = this.log.last - this.step > 90 ? { from: this.step, to: this.log.last } : undefined; this.sendInput(true) }
  }
  /** A seed for a scene that was given none: the shared one, or one that follows from it. */
  seed() { return this.entering ? this.entering.seed : Math.imul(this.step, 0x9e3779b1) ^ Number(this.scene.seed) >>> 0 }
  /** From the plugin whenever a scene starts, before the game's own function builds it. */
  sceneStart() {
    if (!this.on) return
    const s = this.entering, g = this.g; this.entering = undefined; this.asks = 0; this.standIn = undefined; this.open.clear(); this.prints.clear(); this.orders = this.orders.filter((o) => o.o !== 'go' && o.o !== 'tell')
    if (s) {
      this.scene = s; this.seats = copy(s.seats); this.waiting = []; g.session = copy(s.session); for (const [k, v] of Object.entries(s.shared)) this.h.rules.shared.get(k)?.set(copy(v))
      // Online, everyone reads the host's saved values.
      g.save = this.leads ? this.h.own : guestSave(this.h.own, copy(s.save))
    }
    else if (g.sceneName === 'title') { if (this.leads) for (const [id, x] of this.guests) this.sendSteps(id, x, 1e7, true); this.stop(); return } // the last steps must reach everybody
    else {
      // The rules changed the scene, on the same step everywhere. Computer players keep their places, and those of people who left;
      // whoever waited gets one of these.
      this.room.busy(30000)
      let seats: Seat[] = this.seats.map((x, i) => ({ ...x, data: plain(Object.fromEntries(Object.entries(g.players[i]?.data ?? {}).filter(([k]) => k[0] !== '$' /* the engine's own, about things of the scene that ends */)), 'player.data') })); if (this.dare(g.sceneParams)) seats = seats.filter((x) => !x.bot); else if (!this.h.rules.bots) seats = seats.filter((x) => !x.gone)
      for (const w of this.waiting) { const i = [(x: Seat) => x.bot && !x.peer, (x: Seat) => !!x.gone].map((f) => seats.findIndex(f)).find((k) => k >= 0); if (i !== undefined) seats[i] = { ...w, data: { ...seats[i].data, ...w.data } }; else if (seats.length < this.h.rules.max) seats.push(w) }
      this.waiting = []; this.fill(seats, this.step, g.sceneParams); this.seats = seats; this.places = []
      this.scene = { name: g.sceneName, params: plain(g.sceneParams, 'params') ?? {}, seed: g.seed, at: this.step + 1, session: plain(g.session, 'g.session') ?? {}, save: saved(g.save), shared: this.sharedNow(), seats: copy(seats) }
      if (this.leads) this.hold(8000)
    }
    this.now = this.seats.map(blank); this.sit()
  }
  /** From the plugin, when the scene stands. Its first pictures may still take seconds, so this machine is given more time until it has had two for itself: a clock runs late just as long as everything else. */
  sceneReady() { clearTimeout(this.free); if (!this.on) return; this.room.busy(8000); this.free = setTimeout(() => this.room.busy(0), 2000) }
  private free?: ReturnType<typeof setTimeout>
  /** Gives everybody their place in g.players: the same order on every machine. */
  sit() { const g = this.g; if (!this.on) return; g.inputs.setPlayers(Math.max(1, this.seats.length)); this.seats.forEach((x, i) => { const p = g.players[i]; this.place(p, x); p.data = copy(x.data) ?? {}; p.input.yaw = p.input.pitch = 0 }) }
  /** The first person at this device. */
  get player(): Player { const g = this.g, i = this.seats.findIndex((s) => s.peer === this.room.me.id && !s.gone); return g.players[i >= 0 ? i : this.places[0] ?? 0] ?? g.players[0] }
  private place(p: Player, s: Seat) {
    p.bot = s.bot; p.local = !s.bot && s.peer === this.room.me.id; p.name = s.name; if (s.color) p.color = s.color; p.view = p.local ? s.sub : 0
    p.device = s.bot ? 'bot' : !p.local ? 'online' : p.device === 'online' || p.device === 'bot' ? 'keyboard' : p.device
  }
  /** The game is over and everyone is back in the room, or this device has left. */
  stop() {
    if (!this.on) return
    this.on = false; this.starting = this.catching = undefined; this.guests.clear(); this.orders = []; this.open.clear(); this.g.save = this.h.own; this.h.event('stop')
  }

  // ---- time ----
  /** Runs the steps that are due. Takes the place of the game's own way while a session is on. Gives how far the picture is between two steps, or -1 for no picture: whoever has minutes to catch up on spends the time on those. */
  async advance(): Promise<number> {
    if (this.busy) return this.alpha
    this.busy = true; const t = performance.now(), real = Math.min(0.25, (t - this.last) / 1000); this.last = t
    try {
      if (this.starting) { const s = this.starting; this.starting = undefined; this.alpha = 1; await this.enter(s) }
      else if (this.step < this.scene.at && this.h.begins && !this.h.begins() && this.log.last <= this.step) this.alpha = 1
      else if (this.gather) { this.alpha = 1; this.collect(t) }
      else if (this.leads) await this.leadSteps(real, t)
      else await this.followSteps(real, t)
    } catch (e) { report(e, 'online play') }
    this.busy = false; if (this.catching) { if (t - this.shown < 500) return -1; this.shown = t } return this.alpha
  }
  /** Names of those whose machines are still building the scene; the game starts when all are ready. */
  get waitingFor(): string[] {
    if (!this.on || !this.scene || this.step >= this.scene.at || this.h.begins /* they all wait for the same moment */) return []
    return this.leads ? this.others.filter((m) => this.guests.get(m.id)?.ready === false).map((m) => m.name) : this.entering || this.starting ? [] : [this.room.member(this.room.host)?.name ?? '']
  }
  /** How the game last had the computer play for somebody, for those who leave. */ standIn?: [any, any]
  /** How many wait for g.on('join'), and how many of them are parts of the engine: only a game that waits for it makes characters for newcomers. */
  get listening(): number { return (this.g as any).listeners.get('join')?.length ?? 0 } partsListen = 0
  private get going() { return this.on && !this.starting }
  /** A scene starts for everyone at once: the host waits a little for slower machines, but not for one that is still catching up. */
  private hold(ms: number) { this.holdUntil = performance.now() + ms; for (const x of this.guests.values()) x.ready = this.step - x.ran > 300 }
  private async leadSteps(real: number, t: number) {
    const g = this.g
    if (this.holdUntil) { if (t < this.holdUntil && this.others.some((m) => this.guests.get(m.id)?.ready === false)) { this.alpha = 1; this.flush(t); return } this.holdUntil = 0 }
    // A new host first plays what the old one had sent out.
    if (this.step < this.scene.at) this.h.first?.()
    while (this.step < this.log.last && this.going && performance.now() - t < 80) await g._tick()
    if (this.taken && this.step >= this.log.last) this.takeStock()
    const speed = g.speed * ((g as any).hurry ?? 1), most = 12 * ((g as any).hurry ?? 1); this.due += real * speed; this.should += real * speed * HZ; let n = 0
    while (this.due >= STEP && n < most && this.going) { this.due -= STEP; n++; await g._tick() }
    if (n === most) this.due = 0
    this.did += n; if (this.should > 30) { this.rate += (Math.max(0.1, Math.min(1.1, this.did / this.should)) - this.rate) * 0.6; this.did = this.should = 0 }
    this.alpha = this.due / STEP; if (this.on) this.flush(t)
  }
  private async followSteps(real: number, t: number) {
    const g = this.g; if (this.step < this.scene.at && this.log.last > this.step) this.h.first?.()
    if (this.catching || this.log.last - this.step > 100) {
      const c = this.catching ??= { from: this.step, to: 0 }; c.to = this.log.last; this.alpha = 1; this.due = 0
      while (this.step < this.log.last && this.going && performance.now() - t < 85) await g._tick()
      if (this.log.last - this.step < 3 && !this.stale) { this.catching = undefined; this.pace.reset(); for (const a of this.open.values()) a.show(); this.h.event('live') }
    } else {
      // Between two steps the picture may run up to the next one we hold.
      this.due += this.pace.move(this.step + this.due / STEP, this.log.last + 0.999, real, HZ * g.speed * ((g as any).hurry ?? 1) * this.rate) * STEP
      while (this.due >= STEP && this.step < this.log.last && this.going) { this.due -= STEP; await g._tick(); this.h.stepped?.() }
      this.due = Math.min(this.due, STEP); this.alpha = this.due / STEP
    }
    if (this.on) this.sendInput(false)
  }
  /** Messages keep the game going while the page is hidden and draws nothing. */
  private wake() { if (this.on && document.hidden && performance.now() - this.last > 14) this.advance() }

  // ---- one step ----
  /** From the plugin, at the very start of a step. */
  tick() {
    if (!this.on) return
    if (this.step >= this.scene.at && this.step % HZ === 0) this.compare(this.step, fingerprint(this.g))
    this.step++
    if (this.step > this.log.last) { this.reader = undefined; this.today = this.orders.splice(0) }
    else { const r = this.reader = new Reader(this.log.get(this.step)), h = r.num(); this.changed = h >> 2; this.took = (h & 2) > 0; this.today = h & 1 ? r.json() : [] }
    for (const o of this.today) this.obey(o)
  }
  /** Takes the input read from this machine's devices, and gives everybody's for this step. */
  frames(local: Uint8Array[]): Uint8Array[] {
    const me = this.room.me.id, r = this.reader
    if (this.g.paused) this.seats.forEach((s, i) => { if (s.peer === me && local[i]) rest(local[i]) })
    if (r) {
      // How many of our own inputs this step has used up: one, unless they came unevenly.
      let mine = 1; for (let k = this.took ? r.num() : 0; k > 0; k--) { const i = r.num(), n = r.num(); if (this.seats[i]?.peer === me) mine = n } this.used += mine
      for (let i = 0; i < this.seats.length; i++) if (this.changed >> i & 1) getChange(r, this.now[i]); if (!this.leads && !this.catching) this.keep(local)
    }
    else {
      const fresh = new Map([...this.guests].map(([id, x]) => [id, x.feed.next()])), next = this.seats.map((s, i) => {
        if (s.bot) return this.now[i]
        if (s.peer === me) return local[i] ?? this.now[i]
        const f = fresh.get(s.peer), at = s.sub * FRAME_BYTES; return f && f.length > at ? f.subarray(at, at + FRAME_BYTES) : this.now[i]
      })
      const w = new Writer(96), odd = [...this.guests].map(([id, x]) => { const n = Math.max(0, x.feed.used - x.used); x.used = x.feed.used; return [this.seats.findIndex((s) => s.peer === id), n] }).filter(([i, n]) => i >= 0 && n !== 1); let changed = 0; next.forEach((f, i) => { if (!sameFrame(f, this.now[i])) changed |= 1 << i })
      w.num(changed << 2 | (odd.length ? 2 : 0) | (this.today.length ? 1 : 0)); if (this.today.length) w.json(this.today); if (odd.length) { w.num(odd.length); for (const [i, n] of odd) w.num(i).num(n) }
      next.forEach((f, i) => { if (changed >> i & 1) { putChange(w, this.now[i], f); this.now[i].set(f) } }); this.log.add(w.done())
    }
    // Computer players think the same thoughts everywhere, so their input never travels.
    return this.g.players.map((p, i) => p.bot ? local[i] : this.now[i] ?? local[i])
  }
  /** Guest: puts away this step's own input, to be sent. */
  private keep(local: Uint8Array[]) {
    const f = new Uint8Array(this.room.me.seats * FRAME_BYTES); let any = false
    this.seats.forEach((s, i) => { if (s.peer === this.room.me.id && !s.bot) { any = true; f.set(local[i] ?? this.now[i], s.sub * FRAME_BYTES) } }); if (!any) return
    this.mine.push({ seq: ++this.newest, f }); this.h.pressed?.(this.newest, f); if (this.mine.length > 120) this.mine.splice(0, 60)
    const p = this.probe, t = performance.now(); if (!p || t - p.at > 4000) this.probe = { seq: this.newest, at: t }
    else if (p.step !== undefined && this.step >= p.step) { this.delays.push(t - p.at); if (this.delays.length > 7) this.delays.shift(); this.probe = undefined }
  }
  private obey(o: Order) {
    const g = this.g
    if (o.o === 'join') {
      if (o.i >= g.players.length) g.inputs.setPlayers(o.i + 1)
      const fresh = !this.seats[o.i]; this.seats[o.i] = copy(o.seat); this.now[o.i] = blank(); const p = g.players[o.i]; this.place(p, o.seat); (g as any).autopilot?.(p).free(); p.input.free() /* what the computer held down in this place is let go */; if (fresh) p.data = copy(o.seat.data) ?? {}
      g.emit('join', p); if (p.local) this.lookAt(p); this.h.event('join', p)
    } else if (o.o === 'wait') { this.waiting.push(copy(o.seat)); this.h.event('wait') }
    else if (o.o === 'unwait') this.waiting = this.waiting.filter((w) => w.peer !== o.peer)
    else if (o.o === 'leave') {
      const s = this.seats[o.i], p = g.players[o.i]; if (!s || s.gone) return
      s.gone = s.bot = true; this.place(p, s); p.input.free(); p.unseen.yaw = p.input.yaw /* the computer begins with empty hands and looks where they looked: what they had just pressed, and through which camera they see, only their own machine knows, which runs through this step as well when they come back */; if (!p.think && this.standIn) (g as any).bot?.(p, ...this.standIn); if (this.h.rules.leave === 'remove' && p.entity) { p.entity.remove(); p.entity = undefined }
      for (const [id, a] of this.open) if (a.who === o.i) this.answer(id, undefined)
      g.emit('leave', p); this.h.event('leave', p)
    } else if (o.o === 'go') this.h.go(o.name, o.params, o.how)
    else if (o.k === '$answer') this.answer(o.d.id, o.d.a)
    else g.emit(o.k, g.players[o.i], o.d)
  }

  /** The camera was following somebody else until this device's player got a character. */
  private lookAt(p: Player) { const rig = this.g.render.rigs[p.view], t = rig?.target; if (p.entity && t !== p.entity && this.g.players.some((q) => q !== p && q.entity && q.entity === t)) { rig.follow(p.entity, { ...rig.o, mode: rig.mode }); rig.cut() } }

  // ---- telling everyone something on the same step ----
  order(o: Order) {
    if (!this.leads) { this.room.send(this.room.host, new Writer().u8(NOTE).json(o).done(), true); return }
    if (o.o === 'go') { if (this.step - this.lastGo < 45) return; this.lastGo = this.step } // two players pressed "again"
    this.orders.push(o)
  }
  private answer(id: number, v: any) { const a = this.open.get(id); if (!a) return; this.open.delete(id); this.g.clock.woke = true; if (typeof a.close === 'function') a.close(); a.done(v) }
  /**
   * Shows a choice, and gives every machine the answer on the same step. It is shown on the device of one player, of the host, or of
   * everybody, and then the first answer counts. show may return a function that takes it away again.
   */
  choose(who: Player | 'all' | undefined, show: (done: (answer: any) => void) => any): Promise<any> {
    if (typeof who === 'object' && who.bot) return Promise.resolve(undefined)
    const id = ++this.asks, i = typeof who === 'object' ? who.index : -1
    return new Promise((done) => {
      let shown = false; const a = { who: i, done, close: undefined as any, said: undefined as any, show: () => {
        if (shown || this.catching || (who === 'all' ? false : who ? !who.local : !this.leads)) return
        shown = true; a.close = show((v) => { if (!a.said) { a.said = { o: 'tell', i: Math.max(0, i), k: '$answer', d: { id, a: plain(v, 'The answer') } }; this.order(a.said) } })
      } }
      this.open.set(id, a); a.show()
    })
  }

  // ---- what travels ----
  /** Host: sends every guest the steps they do not hold yet. Each packet repeats all that is not confirmed, so losing one costs nothing. */
  private flush(t: number) {
    if (this.gather) return
    if (this.room.cast) this.cast(t); else for (const [id, x] of this.guests) {
      const l = this.room.lines.get(id); if (!l || x.term !== this.room.term) continue; if (!x.told) { x.told = true; this.tellReigns(id) }
      if (this.log.last - Math.max(x.have, x.bulk) > 150) { if (l.kind !== 'none' && l.owed < 200000) x.bulk = this.sendSteps(id, x, this.room.most, true); continue }
      if (t - x.sentAt < Math.max(l.gap, !x.ready || this.log.last <= x.have ? 90 : this.guests.size > 4 ? 28 : 0)) continue
      x.sentAt = t; this.sendSteps(id, x, 1000, false)
    }
    // Steps from before this scene are kept until everyone is past them.
    if (this.log.first < this.scene.at && this.step > this.scene.at + 600 && [...this.guests.values()].every((x) => x.have >= this.scene.at)) this.log.drop(this.scene.at)
  }
  /** Host, where one packet goes to all: the newest steps, as far back as fit, and what has come of each guest's input. Whoever lacks an older one asks for it. */
  private cast(t: number) {
    const C = this.room.cast!, { log } = this; if (t - this.castAt < C.every) return; this.castAt = Math.max(t - C.every * 0.5, this.castAt + C.every)
    const w = new Writer(C.bytes + 64).u8(CAST).num(this.room.term).num(this.reign).u8(Math.round(this.rate * 100)).num(this.guests.size); for (const [id, x] of this.guests) w.num(id.length).bytes(toBytes(id)).num(x.feed.seq).num(x.feed.used)
    let from = log.last + 1, size = w.n + 6; while (from > log.first && log.last - from < AGAIN) { size += log.get(from - 1).length + 1; if (size > C.bytes) break; from-- } log.write(w, from, 1e7); C.send(w.done())
  }
  /** By a clock of its own, where so many packets a second are asked for whatever the screen does. */
  beat() { const t = performance.now(); if (!this.on || !this.scene || this.starting) return; if (this.leads) this.flush(t); else this.sendInput(false) }
  private tellReigns(to: string) { this.room.send(to, new Writer().u8(NOTE).json({ o: 'reigns', term: this.room.term, reigns: this.log.reigns, first: this.log.first, last: this.log.last }).done(), true) }
  private sendSteps(id: string, x: Guest, max: number, sure: boolean): number {
    const w = new Writer(sure ? 32768 : 512).u8(STEPS).num(this.room.term).num(this.reign).num(x.feed.seq).num(x.feed.used).u8(Math.round(this.rate * 100)), to = this.log.write(w, Math.max(x.have, x.bulk) + 1, max)
    this.room.send(id, w.done(), sure); return to
  }
  /** Guest: sends what this machine's players do, and how far it has got. */
  private sendInput(now: boolean) {
    const t = performance.now(), l = this.room.lines.get(this.room.host); if (!l || this.stale || this.room.term < 0) return // who led before has steps of their own, which nobody shall count on
    if (!now && t - this.sentAt < Math.max(l.gap, this.newest > this.told || this.room.cast ? 0 : 60)) return
    this.sentAt = this.room.cast ? Math.max(t - l.gap * 0.5, this.sentAt + l.gap) : t; this.told = this.newest; this.nr++
    const pack = (list: { seq: number; f: Uint8Array }[]) => {
      const size = list[0]?.f.length ?? 0, w = new Writer(512).u8(INPUT).num(this.room.term).num(this.nr).num(this.log.last).num(this.step).num(list[0]?.seq ?? 0).num(list.length).num(size / FRAME_BYTES); let was: Uint8Array = new Uint8Array(size)
      for (const m of list) { for (let i = 0; i < size; i += FRAME_BYTES) putChange(w, was.subarray(i, i + FRAME_BYTES), m.f.subarray(i, i + FRAME_BYTES)); was = m.f } return w.done()
    }
    let n = 60, d = pack(this.mine.slice(-n)); while (d.length > (this.room.cast?.bytes ?? Infinity) && n > 1) d = pack(this.mine.slice(-(n >>= 1))); this.room.send(this.room.host, d, false)
  }
  /** Bytes from another machine. */
  data(from: string, d: Uint8Array) {
    const r = new Reader(d), kind = r.u8()
    if (kind === STEPS) this.steps(from, r)
    else if (kind === CAST) this.heard(from, r)
    else if (kind === INPUT) this.input(from, r)
    else if (kind === SCENE) { const term = r.num(), s: SceneStart = r.json(), places: number[] = r.json(), reigns: [number, number][] = r.json(); if (term === this.room.term && from === this.room.host) { this.log = new Log(s.at); this.log.reigns = reigns; this.reign = reigns[reigns.length - 1][1]; this.places = places; this.begin(s) } }
    else if (kind === PRINT) {
      const step = r.num(), v = r.u32(), mine = this.prints.get(step); if (!this.leads || mine === undefined || mine === v) return
      this.differed++; this.differ ??= { step, peer: from }; this.h.event('differ'); this.room.send(from, new Writer().u8(NOTE).json({ o: 'differ', step }).done(), true)
    } else if (kind === NOTE) {
      const o = r.json()
      if (o.o === 'over') { if (this.on && !this.leads && from === this.room.host) { this.stop(); this.h.go('title', {}, 0.3) } }
      else if (o.o === 'differ') { this.differed++; this.differ ??= { step: o.step, peer: from }; this.h.event('differ'); this.mend() }
      else if (o.o === 'reigns') { if (this.leads) this.given = { from, reigns: o.reigns, last: o.last }; else if (from === this.room.host && o.term === this.room.term && this.on && !this.stale) this.measure(o.reigns, o.first, o.last) }
      else if (o.o === 'whose') { const x = this.guests.get(from); if (x) { x.told = false; x.bulk = 0 } }
      else if (o.o === 'anew') { const m = this.room.member(from); if (this.leads && this.on && m) this.joined(m, { on: true }) }
      else if (o.o === 'want') { if (!this.leads) this.tellReigns(from); const w = new Writer(32768).u8(STEPS).num(this.room.term).num(this.leads ? this.reign : 0).num(0).num(0).u8(100); this.log.write(w, o.from, this.room.cast ? this.room.most : 1e7); this.room.send(from, w.done(), true) }
      else if (this.leads && this.on && (o.o === 'go' || o.o === 'tell' && (o.k === '$answer' || this.seats[o.i]?.peer === from))) this.order(o)
    }
    this.wake()
  }
  private steps(from: string, r: Reader) {
    const term = r.num(), reign = r.num(), got = r.num(), used = r.num(), rate = r.u8() / 100; if (term !== this.room.term || !this.on || this.stale || this.leads && !this.gather) return
    // A new host takes in what others have more, if it goes on from what it has itself. What went another way does not count.
    if (this.leads) { const G = this.given, { last } = this.log; if (G?.from !== from || this.log.same(G.reigns, G.last) < last) return; this.log.read(r); for (const [at, by] of G.reigns) if (at > last && at <= this.log.last) this.log.mark(at, by); return }
    if (reign !== this.reign) return this.wonder(); this.log.read(r)
    this.rate = rate; while (this.mine.length && this.mine[0].seq <= got) this.mine.shift()
    if (this.probe && this.probe.step === undefined && used >= this.probe.seq) this.probe.step = this.log.last
  }
  /** Guest: these steps belong to a host that has not told yet whose steps it goes on from: it is asked again now and then. */
  private wonder() { const t = performance.now(); if (t - this.wonderedAt < 500) return; this.wonderedAt = t; this.room.send(this.room.host, new Writer().u8(NOTE).json({ o: 'whose' }).done(), true) }
  /**
   * Guest: whose steps the host has. The numbers of steps say nothing: while the lead went from hand to hand, two machines may each have made a step 300 of their own. What this one has beyond the last
   * step that is the same never happened. If it has played some of that it plays the scene again, from its own log; and if even the scene began otherwise, or the host's log begins only after that, for it has
   * come in there itself, it needs everything anew.
   */
  private measure(reigns: [number, number][], first: number, last: number) {
    const s = this.starting ?? this.entering ?? this.scene, same = this.log.same(reigns, last); if (same < Math.max(s.at, first) - 1) { this.forget(); this.room.send(this.room.host, new Writer().u8(NOTE).json({ o: 'anew' }).done(), true); return }
    this.reign = reigns[reigns.length - 1][1]; this.log.cut(same + 1); this.log.reigns = reigns; if (this.step > same && !this.starting) this.starting = { ...this.scene }
  }
  /** Nothing that this machine has played counts for the others: it stands until it has been told everything. */
  private forget() { this.stale = true; this.catching = { from: this.step, to: this.step }; this.log.cut(this.step + 1) }
  /** Guest: a packet that goes to all. */
  private heard(from: string, r: Reader) {
    const term = r.num(), reign = r.num(), rate = r.u8() / 100, n = r.num(); let got = 0; if (term !== this.room.term || from !== this.room.host || !this.on || this.leads) return; if (reign !== this.reign) return this.wonder()
    for (let i = 0; i < n; i++) { const id = toText(r.bytes(r.num())), seq = r.num(), used = r.num(); if (id !== this.room.me.id) continue; got = seq; if (this.probe && this.probe.step === undefined && used >= this.probe.seq) this.probe.step = this.log.last }
    this.rate = rate; while (this.mine.length && this.mine[0].seq <= got) this.mine.shift(); const { last } = this.log, at = r.n, first = r.num(); r.n = at; this.log.read(r)
    const t = performance.now(); if (first > last + 1 && this.log.last === last && t - this.wantAt > 350) { this.wantAt = t; this.room.send(from, new Writer().u8(NOTE).json({ o: 'want', from: last + 1 }).done(), true) }
  }
  private input(from: string, r: Reader) {
    const term = r.num(), nr = r.num(), have = r.num(), ran = r.num(), first = r.num(), n = r.num(), seats = r.num(), x = this.guests.get(from); if (!this.leads || !this.on || !x || term !== this.room.term || nr <= x.nr) return
    x.nr = nr // one that was overtaken says nothing new
    const t = performance.now(); if (this.gather && have > this.log.last && t - this.asked > 300) { this.asked = t; this.room.send(from, new Writer().u8(NOTE).json({ o: 'want', from: this.log.last + 1 }).done(), true) }
    // Their newest word counts, also when they have less than before: whoever begins the scene again, or drops steps of an old host that never counted, needs all from there on once more.
    if (x.term !== term || have < x.have) x.bulk = 0; x.term = term; x.have = Math.min(have, this.log.last)
    x.ran = ran; if (this.scene && ran >= this.scene.at - 1) x.ready = true
    if (!n) return
    if (x.feed.seats !== seats || x.feed.seq >= first + n) x.feed = new Feed(seats) // they count from one again
    let was = new Uint8Array(seats * FRAME_BYTES); for (let k = 0; k < n; k++) { const f = was.slice(); for (let i = 0; i < f.length; i += FRAME_BYTES) getChange(r, f.subarray(i, i + FRAME_BYTES)); x.feed.add(first + k, f); was = f }
  }

  // ---- staying together ----
  private compare(step: number, v: number) {
    this.prints.set(step, v); if (this.prints.size > (this.h.rules.keep ? 5000 : 30)) this.prints.delete(this.prints.keys().next().value!)
    // Under a new host the steps still at hand are those of the old one, of which the new one may have had fewer or others: only what is known to be the same is measured against its own.
    if (!this.leads && this.reign) this.room.send(this.room.host, new Writer(12).u8(PRINT).num(step).u32(v).done(), true)
  }
  /** This machine has drifted: plays the scene again from its beginning. Not more often than it helps. */
  private mend() {
    const t = performance.now(); if (this.h.rules.keep || this.starting || this.catching || t < this.mendAt) return
    this.mendAt = t + 20000 * 2 ** Math.min(5, this.mended++); this.starting = { ...this.scene }
    warn('This device was out of step with the others, and has played the scene again to get back.', 'Something in the rules differs between machines. Find out what with: ./geco net <game>')
  }

  // ---- people come and go ----
  /** Host: someone came in, or came back. */
  joined(m: Member, hello: any) {
    if (!this.on && hello.on) this.room.send(m.id, new Writer().u8(NOTE).json({ o: 'over' }).done(), true) // they still stand in a round that ended without them
    if (!this.on || m.pad) return
    const s = this.starting ?? this.scene
    // A short break: they still have the scene, and only miss the last steps.
    const short = !this.starting && !this.gather && hello.at === s.at && hello.reign === this.reign && hello.have >= s.at - 1 && hello.have <= this.log.last
    const places = this.seatOrders(m); if (short) { const x = new Guest(m.seats, hello.have, this.room.term); x.ready = x.told = true; this.guests.set(m.id, x) } else this.invite(m, s, places)
  }
  /** Host: orders that give a member their places: those they had, a computer player's, a new one, or one in the next scene. */
  private seatOrders(m: Member): number[] {
    const places: number[] = [], seated = this.seats.map((x, i) => x.peer === m.id ? i : -1).filter((i) => i >= 0)
    for (const i of seated) { places.push(i); if (this.seats[i].gone) this.orders.push({ o: 'join', i, seat: { ...this.seats[i], bot: false, gone: undefined } }); else this.orders = this.orders.filter((o) => o.o !== 'leave' || o.i !== i) /* given up since the last step and here again before the next one: they have never been away */ }
    const asked = (f: (o: any) => boolean) => this.orders.filter((o) => (o.o === 'join' || o.o === 'wait') && f(o)).length
    for (let sub = seated.length + (seated.length ? 0 : asked((o) => o.seat.peer === m.id)); sub < m.seats; sub++) {
      const free = (k: number) => !asked((o) => o.i === k); let i = this.seats.findIndex((x, k) => x.bot && !x.peer && free(k)); if (i < 0) i = this.seats.findIndex((x, k) => !!x.gone && free(k))
      const next = this.seats.length + asked((o) => o.i >= this.seats.length)
      if (i < 0 && next < this.h.rules.max && this.listening > this.partsListen) i = next
      if (i >= 0) places.push(i); this.orders.push(i >= 0 ? { o: 'join', i, seat: this.seatFor(m, sub) } : { o: 'wait', seat: this.seatFor(m, sub) })
    }
    return places
  }
  /** Host: someone left. */
  left(m: Member) {
    this.guests.delete(m.id); if (!this.on) return
    this.orders = this.orders.filter((o) => !((o.o === 'join' || o.o === 'wait') && o.seat.peer === m.id)); this.seats.forEach((s, i) => { if (s.peer === m.id && !s.gone) this.orders.push({ o: 'leave', i }) }); this.orders.push({ o: 'unwait', peer: m.id })
  }
  /** Someone else leads now. */
  led(old: string) {
    if (!this.on) return
    this.pace.reset(); this.due = 0
    this.orders = []; for (const a of this.open.values()) if (a.said) this.order(a.said) // the old host may have taken it to the grave
    if (!this.leads) { this.gather = this.reign = 0; this.wonderedAt = performance.now(); if (old === this.room.me.id || this.room.term < 0 /* it knocks at another door: what it has played may not count there */) this.forget(); return }
    this.guests.clear(); this.rate = 1; this.catching = undefined; this.stale = false /* whoever leads, leads from where they are */; this.gather = performance.now(); this.asked = 0; this.taken = true; this.given = undefined
    for (const m of this.others) this.guests.set(m.id, new Guest(m.seats, 0, -1))
  }
  /** A new host, once it has played all the old one sent out: whoever has gone gives up their place, and whoever has none yet gets one. */
  private takeStock() {
    this.taken = false; const here = new Set(this.room.here.map((m) => m.id)); this.seats.forEach((s, i) => { if (s.peer && !s.gone && !here.has(s.peer)) this.orders.push({ o: 'leave', i }) })
    for (const w of this.waiting) if (!here.has(w.peer)) this.orders.push({ o: 'unwait', peer: w.peer })
    for (const m of this.others) if (!this.seats.some((s) => s.peer === m.id && !s.gone) && !this.waiting.some((w) => w.peer === m.id)) this.seatOrders(m)
  }
  /** A new host asks the others for steps of the old one that it does not have, before it goes on. */
  private collect(t: number) {
    if (t - this.gather < 1500 && ([...this.guests.values()].some((x) => x.term !== this.room.term) || t - this.asked < 400)) return
    this.gather = 0; this.given = undefined; this.log.mark(this.log.last + 1, this.reign = draw()); for (const x of this.guests.values()) x.told = false; for (const a of this.open.values()) a.show()
  }
  /** What a returning member says about where it was. */
  greeting() { return !this.on || this.leads ? {} : this.stale || this.starting ? { on: true } : { on: true, at: this.scene.at, have: this.log.last, reign: this.reign } }
  /** Does it wait for the round of another host, because its own steps do not count there? */ get lost() { return this.on && this.stale }
}
