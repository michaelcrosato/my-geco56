// Who is in the room and who leads it: finding each other by the code, the list of members, lines between all of them,
// and handing the lead to someone else when the host goes.
import { report } from '../core/errors'
import { Writer, base64, hex, toBytes, toText, unbase64, unhex } from './codec'
import { Keys, random, sha256 } from './crypto'
import { Line, type Sim, type Wires } from './link'
import { Meeting, newCode, roomKey, type Board, type Place } from './signal'
import { t, texts } from '../ui/lines'

export interface Member {
  id: string; pub: string; name: string
  /** People at this device. */ seats: number
  ready: boolean
  /** A phone used as a controller for the host's screen. */ pad?: boolean
  /** Lost for now; may come back. */ away?: boolean; /** How often they have come. */ came?: number
  /** What each person at this device brings along: it becomes their player.data. */ data?: Record<string, any>[]
}
export interface RoomSetup { where: Place[]; ice: RTCIceServer[]; sim?: Sim; max: number; /** Everyone must run the same file. */ version: string }
/** What the room tells the rest of the net module. */
export interface RoomEvents {
  /** Something to show has changed. */ change(): void
  /** Bytes from a member; the first byte is above 0. */ data(from: string, d: Uint8Array, sure: boolean): void
  /** Host only: nobody can come in now. */ closed(m: Member): boolean
  /** Host only: someone came in, or came back. */ joined(m: Member, hello: any): void
  /** Host only: someone left, or has not been heard for a while. */ left(m: Member): void
  /** Someone else leads now: old was the host before. */ led(old: string): void
  /** Extra facts for the hello message. */ hello(): any
  /** Does this device still wait to be told everything anew? */ lost?(): boolean
  /** The end: this device is out of the room. */ over(why: string): void
}
/** Milliseconds of silence after which someone counts as gone, normally and while they build a scene. */
/** The same on all machines: everybody reads it in their own language. */ const NOBODY = texts([/* somebody in an online game who has given no name */ 'Guest'])
const CALM = 6000, HOST_CALM = 2500, BUSY = 30000
const clean = (s: any, n = 16) => String(s ?? '').replace(/[<>&"'`\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '').trim().slice(0, n)

/** Values of a guest, if they are few enough. */
const brought = (d: any): Record<string, any>[] | undefined => Array.isArray(d) && d.length <= 4 && JSON.stringify(d).length < 8000 ? d.map((x) => x && typeof x === 'object' ? x : {}) : undefined

/** Why somebody was not let in: the room says it in a word, and the machine that hears it in the language of whoever sits there. */
const refusal = ({ no, code, max }: { no: string; code: string; max: number }) => no === 'version' ? t`This is another version of the game than the one in room ${code}. Everyone must open the same file or the same link.` : no === 'full' ? t.n(max, { one: 'Room {code} is full: {count} can play.', other: 'Room {code} is full: {count} can play.' }, { code }) : t`The game in room ${code} has started, and lets nobody in until it is over.`
export class Room {
  readonly me: Member
  code = ''; host = ''
  /** Goes up by one each time the lead changes, so that an old host's messages are recognised. */ term = 0
  members: Member[] = []
  status: 'connecting' | 'open' | 'lost' | 'closed' = 'connecting'
  /** Anything the host wants everybody to know, sent with the list of members. */ facts: Record<string, any> = {}
  readonly lines = new Map<string, Line>(); readonly most = 30000
  private keys = new Keys(); private secret!: { key: Uint8Array; topic: string }; private meeting?: Meeting; private timer: any; private born = performance.now(); private last = performance.now()
  private knocked = new Map<Board, number>(); private seeking = 0; private greeted = ''; private lostAt = 0; private calm = 0
  private agreed = new Set<string>(); private denied = 0; private skipped = new Set<string>()
  /** When each of the others last knocked: whoever looks for a host does not lead. */ private adrift = new Map<string, number>(); /** Since when it waits to be taken in, or to be told what is played. */ private waiting = 0
  /** The highest term ever heard of, when we last said hello, and what stands for "no line" in a knock: another number each time that one is given up. */ private top = 0; private helloAt = -1e9; private none = dice()
  /** Leading: since when without a break, who has shown since then that they follow this device, when it last asked who else leads, and whether it has heard of one. */ private reign = 0; private with = new Set<string>(); private wondered = 0; private asks = new Set<number>(); private torn = false
  private wires: Wires

  constructor(readonly game: string, me: { id: string; name: string; seats: number; pad?: boolean; data?: Record<string, any>[] }, readonly o: RoomSetup, readonly on: RoomEvents) {
    this.me = { ready: false, ...me, name: clean(me.name), pub: hex(this.keys.pub) }
    this.wires = { sim: o.sim, ice: o.ice, post: (l, box, b) => this.meeting?.send(l.peer, mark(2, box), b), signal: (l, box) => this.signal(l, box) }
    this.timer = setInterval(() => this.tick(), 100)
  }
  get leads() { return this.host === this.me.id }
  member(id: string) { return this.members.find((m) => m.id === id) }
  /** Everyone here now. */
  get here() { return this.members.filter((m) => !m.away) }

  // ---- getting in ----
  /** Opens a room and leads it. */
  async create(code = newCode()) {
    this.enter(code); this.host = this.me.id; this.me.ready = true; this.members = [this.me]; this.reign = performance.now()
    await this.reached(); this.status = 'open'; this.shout({ k: 'who' }); this.on.change()
  }
  /** Joins the room with this code. */
  async join(code: string) {
    this.enter(code); this.seeking = performance.now(); await this.reached()
    const t0 = performance.now(); let found = 0
    while (this.status === 'connecting') {
      await nap(60); const now = performance.now(); if (!found && this.greeted) found = now
      if (!found && now - t0 > 11000) return this.close(t`Nobody has opened a room called ${code}. Check the letters. The person who opened it must keep the game open.`)
      if (found && now - found > 22000) return this.close(t`The room is there, but your two networks do not let you connect. Try another network, such as a phone hotspot.`)
    }
  }
  private enter(code: string) { this.code = code; this.secret = roomKey(this.game, code); this.open() }
  private open() { this.meeting ??= new Meeting(this.secret.key, this.secret.topic, this.me.id, this.o.where, (from, b, board) => this.note(from, b, board)) }
  private async reached() { const t0 = performance.now(); while (!this.meeting?.ready) { if (this.status === 'closed') return; if (performance.now() - t0 > 12000) return this.close(t`No way to the other players. Check that this device is online; some school and office networks block games.`); await nap(40) } }
  private shout(m: any, to = '', board?: Board) { this.meeting?.send(to, mark(0, toBytes(JSON.stringify(m))), board) }
  /** Knocks at every board that is up, again every one and a half seconds. */
  private knock(now: number) { for (const b of this.meeting?.boards ?? []) if (b.ready && now - (this.knocked.get(b) ?? -1e9) > 1500) { this.knocked.set(b, now); this.shout({ k: 'join', pub: this.me.pub, lost: this.lostAt > 0, tags: Object.fromEntries([...this.lines].map(([id, l]) => [id, l.tag])), none: this.none }, '', b) } }
  private note(from: string, b: Uint8Array | null, board: Board) {
    if (this.status === 'closed') return // the boards stay open for a moment, so that goodbyes arrive: whoever knocks there is not greeted by somebody who has left, and told that the round is over
    this.lines.get(from)?.via(board); if (!b) return; this.rouse(performance.now())
    if (b[0] === 0) {
      const m = JSON.parse(toText(b.subarray(1)))
      if (m.k === 'hail') this.shout({ k: 'back', t: m.t }, from, board)
      else if (m.k === 'back') { const l = this.lines.get(from), ms = performance.now() - m.t, was = l?.trips.get(board); if (l && ms >= 0 && ms < 30000) l.trips.set(board, was === undefined ? ms : was + (ms - was) * 0.4) }
      else if (m.k === 'who') { if (!this.leads) { if (m.claim && from === this.host && !this.seeking) this.shout({ k: 'yours', to: m.id }, from) } else if (performance.now() - this.born > 300) this.settle(from, m) }
      else if (m.k === 'yours') { if (this.leads && this.asks.has(m.to) && this.member(from)) this.with.add(from) } // what was said before this device slept proves nothing any more
      else if (m.k === 'here') { if (this.leads && this.members.length === 1 && performance.now() - this.born < 6000) { this.meeting?.close(); this.meeting = undefined; this.create() } /* the code is taken */ else if (this.leads && this.asks.has(m.to) && this.member(from)) this.turn(from) }
      else if (m.k === 'join' && this.leads) {
        // Somebody who slept has a line that was given up here, or none where there is one: then both begin a new one. The same knock comes over several boards.
        const has = m.tags?.[this.me.id] ?? m.none; let l = this.lines.get(from); if (!l || l.pub !== m.pub || l.tag !== has && l.asked !== has) { l = this.connect(from, m.pub); l.asked = has } else if (m.lost && l.direct?.up && performance.now() - l.direct.since > 3000) l.drop() // they do not hear us any more
        l.via(board); this.shout({ k: 'hi', pub: this.me.pub, tag: l.tag }, from)
        if (l.kind !== 'tabs' && (!l.direct || !l.direct.up && performance.now() - l.direct.since > 7000)) l.call()
      } else if (m.k === 'join') { const now = performance.now(); this.adrift.set(from, now); if (from === this.host && this.status === 'open' && !this.seeking) this.seek(now) /* whom it takes for the host looks for one too */ }
      else if (m.k === 'hi' && !this.leads && (this.seeking || from === this.host || this.lostAt > 0)) {
        this.adrift.delete(from); if (!this.seeking && from !== this.host) this.turn(from) // whoever led is gone, and this one leads by now
        let l = this.lines.get(from); const anew = !l || l.pub !== m.pub || l.tag !== m.tag; if (anew) l = this.connect(from, m.pub); l!.tag = m.tag; l!.via(board)
        if (this.seeking || anew) { this.greeted = from; this.host = from; this.term = -1 /* whatever its count is: another one may have led for a moment and counted further */; this.seeking = 0; l!.heard = performance.now(); this.hello() }
      }
      return
    }
    const l = this.lines.get(from); if (!l) return
    if (b[0] === 1) l.hear(b.subarray(1)); else { const f = l.unseal(b.subarray(1)); if (f) { l.via(board); l.take(f) } }
  }
  private connect(peer: string, pub: string): Line {
    const was = this.lines.get(peer); was?.close(); const l = new Line(peer, was?.pub === pub ? was.key : sha256(this.keys.shared(unhex(pub)), this.secret.key), pub, this.wires); if (was?.pub === pub) l.follows(was); this.lines.set(peer, l)
    l.onData = (d, sure) => { try { if (d[0]) this.on.data(peer, d, sure); else this.control(l, JSON.parse(toText(d.subarray(1)))) } catch (e) { report(e, 'A message from another player') } }; l.onMove = () => this.on.change()
    for (const b of this.meeting?.boards ?? []) if (b.shared && b.ready) this.shout({ k: 'hail' }, peer, b)
    return l
  }
  private hello() { this.helloAt = performance.now(); this.lines.get(this.host)?.sure(json({ t: 'hello', me: this.me, version: this.o.version, ...this.on.hello() })) }
  /** Bytes that help two members to connect directly: through the host if there is one between them, or over the boards. */
  private signal(l: Line, box: Uint8Array) {
    const h = !this.leads && l.peer !== this.host ? this.lines.get(this.host) : undefined
    if (h && h.kind !== 'none') h.sure(json({ t: 'pass', to: l.peer, d: base64(box) })); else this.meeting?.send(l.peer, mark(1, box))
  }

  // ---- talking ----
  send(to: string, d: Uint8Array, sure: boolean) { const l = this.lines.get(to); if (l) sure ? l.sure(d) : l.fast(d) }
  /** Host only: tells everybody the state of the room. */
  share() { if (!this.leads) return; const d = json({ t: 'room', term: this.term, host: this.host, members: this.members, facts: this.facts }); for (const l of this.lines.values()) l.sure(d); this.on.change() }
  /** Changes our own name, number of people or readiness. */
  update(o: Partial<Pick<Member, 'name' | 'seats' | 'ready' | 'data'>>) {
    if (o.name !== undefined) o.name = clean(o.name)
    Object.assign(this.me, o); const mine = this.member(this.me.id); if (mine && mine !== this.me) Object.assign(mine, o)
    if (this.leads) this.share(); else { this.lines.get(this.host)?.sure(json({ t: 'me', ...o })); this.on.change() }
  }
  /** Tells everyone for how many milliseconds we may not answer; 0: that is over. */
  busy(ms: number) { const d = json({ t: 'busy', ms }); for (const l of this.lines.values()) l.sure(d) }
  private control(l: Line, m: any) {
    const who = this.member(l.peer)
    if (m.t === 'busy') l.busy = Math.min(BUSY, Math.max(0, +m.ms || 0))
    else if (m.t === 'pass') { if (m.to && m.to !== this.me.id) this.lines.get(m.to)?.sure(json({ t: 'pass', from: l.peer, d: m.d })); else this.lines.get(m.from ?? l.peer)?.hear(unbase64(m.d)) }
    else if (m.t === 'lost') { const h = this.lines.get(this.host); if (this.leads) this.share(); else if (m.host === this.host) { if (this.lostAt || !h || performance.now() - h.heard > HOST_CALM) this.agreed.add(l.peer); else l.sure(json({ t: 'heard' })) } }
    else if (m.t === 'heard') this.denied = performance.now()
    else if (m.t === 'room') {
      // Only whoever has lost their host, or is counted among those of the other one, goes over by themselves. Somebody who was cut off and led on alone takes nobody along.
      if (l.peer === this.host ? m.term >= this.term : !this.leads && m.term > this.term && (this.lostAt > 0 || m.members.some((x: Member) => x.id === this.me.id && !x.away))) this.follow(m); else if (this.leads) this.torn = true
    } else if (m.t === 'gone') { if (l.peer === this.host && m.to !== this.me.id) this.turn(m.to) }
    else if (m.t === 'no') this.close(refusal(m))
    else if (m.t === 'bye') { if (l.peer === this.host && !this.leads) this.handover(m.next); else if (this.leads && who) { this.members = this.members.filter((x) => x !== who); this.on.left(who); this.share() } l.close(); this.lines.delete(l.peer) }
    else if (this.leads && m.t === 'hello') {
      const known = this.member(l.peer), seats = Math.max(1, Math.min(4, m.me.seats | 0)), n: Member = { id: l.peer, pub: l.pub, name: clean(m.me.name) || NOBODY[0], seats, ready: !!m.me.ready, pad: !!m.me.pad || undefined, data: brought(m.me.data), came: (known?.came ?? 0) + 1 }
      const taken = this.here.filter((x) => x.id !== l.peer).reduce((k, x) => k + (x.pad && !this.facts.pads ? 0 : x.seats), 0)
      const no = m.version !== this.o.version ? 'version' : taken + seats > this.o.max ? 'full' : this.on.closed(n) ? 'begun' : ''
      if (no) { l.sure(json({ t: 'no', no, code: this.code, max: this.o.max })); return }
      if (known) Object.assign(known, n, { away: undefined }); else this.members.push(n)
      this.with.add(l.peer); this.share(); this.on.joined(this.member(l.peer)!, m)
    } else if (this.leads && who && m.t === 'me') { if (m.name !== undefined) who.name = clean(m.name) || who.name; if (m.seats) who.seats = Math.max(1, Math.min(4, m.seats | 0)); if (m.ready !== undefined) who.ready = !!m.ready; if (m.data) who.data = brought(m.data); this.share() }
  }
  private follow(m: any) {
    if (this.status === 'connecting' && !m.members.some((x: Member) => x.id === this.me.id)) return // sent before our hello got there
    const old = this.host; this.term = m.term; this.top = Math.max(this.top, m.term); this.host = m.host; this.members = m.members; this.facts = m.facts ?? {}; this.lostAt = 0; this.agreed.clear(); this.skipped.clear()
    if (this.status !== 'open') { this.status = 'open'; this.calm = performance.now() }
    const mine = this.member(this.me.id); if (mine) { this.me.ready = mine.ready; this.me.seats = mine.seats }
    // Lines between all members, so that anyone can take the lead at once. Whoever has come back may have lost theirs: then both sides begin a new one, for its name says how often the two have come.
    for (const x of this.members) if (x.id !== this.me.id && x.id !== this.host && !x.away && !x.pad && !this.me.pad) { const name = (l: Line) => new DataView(sha256(l.key, toBytes([mine, x].map((p) => `${p?.id} ${p?.came ?? 0}`).sort().join())).buffer).getUint32(0) >>> 2; let l = this.lines.get(x.id); if (!l || l.pub !== x.pub || l.tag !== name(l)) { l = this.connect(x.id, x.pub); l.tag = name(l); const line = l; if (this.me.id < x.id && l.kind !== 'tabs') setTimeout(() => { if (this.lines.get(x.id) === line) line.call() }, 500 + parseInt(this.me.id.slice(0, 2), 16) * 5) } }
    if (old !== this.host) this.on.led(old); if ((!mine || mine.away || old !== this.host && this.on.lost?.()) && performance.now() - this.helloAt > 1000) this.hello()
    this.on.change()
  }

  // ---- losing people ----
  /** Did this device sleep? Then the others were not silent, and one of them may lead by now. What came meanwhile is read only after this. */
  private rouse(now: number) { const gap = now - this.last; this.last = now; if (gap > 1500) for (const l of this.lines.values()) l.heard += gap - 100; if (gap > HOST_CALM && this.leads) { this.with.clear(); this.asks.clear(); this.reign = now; this.torn = true } }
  private tick() {
    const now = performance.now(); this.rouse(now)
    for (const l of this.lines.values()) {
      l.tick(now)
      // Not directly connected: find out which of the services that may carry the game reach both of us, and how quick they are.
      if (l.kind !== 'direct' && l.kind !== 'tabs' && now - l.born > (this.o.where.includes('public') ? 1000 : 200) && now - l.hailed > 1500) { l.hailed = now; for (const b of this.meeting?.boards ?? []) if (b.carries && b.ready) this.shout({ k: 'hail', t: Math.round(now) }, l.peer, b) }
    }
    if (this.seeking) this.knock(now); if (this.orphaned(now)) return this.lead()
    // Who was greeted and not taken in, waits to be told of the round, or stands in the list as gone, looks for the host once more: the one who greeted may have given up the lead in that very moment.
    const waits = !this.leads && !this.seeking && !this.lostAt && (this.status !== 'open' || !!this.on.lost?.() || !!this.member(this.me.id)?.away); this.waiting = waits ? this.waiting || now : 0; if (waits && now - Math.max(this.waiting, this.helloAt) > 5000) this.seek(now)
    // Lines to people who have gone. If they come back they knock, and get a new one.
    for (const [id, l] of this.lines) if (now - l.heard > (this.o.sim?.forget ?? 25000) && !l.busy && id !== this.host && (this.leads || this.status === 'open') && (this.member(id)?.away ?? true)) { l.close(); this.lines.delete(id); this.none = dice() }
    if (this.leads) { for (const m of this.here) { const l = this.lines.get(m.id); if (m !== this.me && m.id !== this.me.id && (!l || now - l.heard > (l.busy || CALM))) { m.away = true; this.with.delete(m.id); this.on.left(m); this.share() } } this.wonder(now); return }
    if (this.status === 'open' || this.status === 'lost') this.watch(now)
  }
  private seek(now: number) { this.seeking = now; this.knocked.clear() }
  /**
   * Does whoever this device follows look for a host as well? Then nobody leads: all have given way to each other at one moment. Or is the host gone, and those who are left do not agree, for each takes
   * himself for the next? Then the first by number of those who knock takes the lead.
   */
  private orphaned(now: number): boolean {
    const since = Math.max(this.seeking, this.lostAt), all = [...this.adrift].filter(([id, t]) => now - t < 4000 && this.member(id)).map(([id]) => id); if (this.leads || this.me.pad || !since || !this.member(this.me.id) /* nobody has let it in yet */) return false
    return now - since > (all.includes(this.host) ? 3000 : this.lostAt ? 12000 : Infinity) && all.every((id) => id > this.me.id)
  }
  /** Is the host still there? If not, everyone agrees on who leads next: the first on the list who is still here. */
  private watch(now: number) {
    const h = this.lines.get(this.host), quiet = h ? now - h.heard : Infinity
    if (quiet < (h?.busy || HOST_CALM)) {
      if (this.lostAt) { this.lostAt = 0; this.agreed.clear(); this.status = 'open'; this.calm = now; this.on.change() }
      // Once we are connected directly the public services are no longer needed.
      if (this.meeting && !this.seeking && h!.kind === 'direct' && now - this.calm > 9000 && this.o.where.includes('public')) { this.meeting.close(); this.meeting = undefined; this.knocked.clear() }
      return
    }
    if (!this.lostAt) { this.lostAt = now; this.status = 'lost'; h?.drop(); this.open(); this.on.change() }
    this.knock(now); const waited = now - this.lostAt
    const next = this.members.find((m) => m.id !== this.host && !m.away && !m.pad && !this.skipped.has(m.id)); if (!next || this.me.pad) { if (waited > 40000) this.close(t`The connection to the room is lost.`); return }
    if (next.id === this.me.id) {
      const others = this.here.filter((m) => m.id !== this.me.id && m.id !== this.host && !m.pad && now - (this.lines.get(m.id)?.heard ?? -1e9) < HOST_CALM)
      if (now - this.denied > 2500 && (others.length ? waited > 400 && others.every((m) => this.agreed.has(m.id)) : waited > 6000)) this.lead()
    } else {
      const l = this.lines.get(next.id); if (l && now - l.heard < HOST_CALM && waited % 500 < 100) l.sure(json({ t: 'lost', host: this.host }))
      if (waited > 9000 * (this.skipped.size + 1)) this.skipped.add(next.id)
    }
  }
  /** The host said goodbye. Its line is gone, so everyone but the next in line now waits to hear from the new host. */
  private handover(next: string) { this.members = this.members.filter((m) => m.id !== this.host); if (next === this.me.id) this.lead() }
  /** Takes the lead. */
  private lead() {
    const old = this.host, now = performance.now(); this.term = this.top = Math.max(this.top, this.term) + 1; this.host = this.me.id; this.reign = now; this.with = new Set(this.agreed); this.seeking = this.lostAt = 0; this.agreed.clear(); this.status = 'open'; this.open()
    for (const m of this.here) { const l = this.lines.get(m.id); if (m.id !== this.me.id && (m.id === old || !l || now - l.heard > (l.busy || HOST_CALM))) m.away = true }
    this.on.led(old); this.share()
  }
  // ---- two who lead ----
  /** Whoever slept, or was cut off from the others, may lead alone by now, while they have gone on with somebody else. Now and then it asks. */
  private wonder(now: number) {
    const others = this.members.filter((m) => m.id !== this.me.id && !m.pad), claim = this.claim(now); if (!others.length) return
    if (now - this.wondered < (this.torn ? 300 : !claim.n ? 3000 : others.some((m) => m.away) ? 10000 : Infinity)) return
    this.wondered = now; this.torn = false; this.asks.add(now); if (this.asks.size > 20) this.asks.delete(this.asks.values().next().value!); this.shout({ k: 'who', id: now, claim })
  }
  /** What speaks for this device: how many follow it, and how long it has led without a break. Only those count who have said so since it last slept: whoever slept believes that everybody is still there. */
  private claim(now = performance.now()) { return { n: this.here.filter((m) => m.id !== this.me.id && !m.pad && this.with.has(m.id)).length, reign: Math.round(now - this.reign) } }
  /** Another one leads this room too. Whoever is asked decides for both, so that they never disagree. */
  private settle(from: string, { id, claim: other }: { id?: number; claim?: ReturnType<Room['claim']> }) {
    const c = this.claim(), wins = !other || !this.member(from) ? 1 : c.n - other.n || (Math.abs(c.reign - other.reign) > 1000 ? c.reign - other.reign : this.me.id > from ? 1 : -1)
    // What lay in the mail while this device slept was asked long ago, and speaks for less than there is by now: whoever has only just woken gives way, or asks back, and never wins by it.
    if (wins <= 0) this.turn(from); else if (other && !c.n && c.reign < 3000) this.torn = true; else this.shout({ k: 'here', to: id }, from)
  }
  /** Somebody else of this room leads on: this device takes those along who were with it, knocks there like whoever comes back, and hears what has been since. */
  private turn(to: string) {
    const old = this.host, now = performance.now(); if (this.leads) for (const [id, l] of this.lines) if (id !== to) l.sure(json({ t: 'gone', to }))
    this.host = to; this.with.clear(); this.term = -1; this.seeking = now; this.lostAt = 0; this.agreed.clear(); this.skipped.clear(); if (this.status === 'open') this.status = 'lost'; this.on.led(old); this.open(); this.knocked.clear(); this.knock(now); this.on.change()
  }
  /** Leaves the room. Whoever is next on the list leads it from now on. */
  leave() { const next = this.members.find((m) => m.id !== this.me.id && !m.away && !m.pad); const d = json({ t: 'bye', next: next?.id }); for (const l of this.lines.values()) l.sure(d); this.close('') }
  close(why: string) {
    if (this.status === 'closed') return
    this.status = 'closed'; clearInterval(this.timer); const lines = [...this.lines.values()], m = this.meeting; this.lines.clear()
    for (const l of lines) l.onData = l.onMove = () => {}
    // Goodbyes get a moment to arrive.
    let n = 0; const t = setInterval(() => { if (++n < 5) for (const l of lines) l.tick(performance.now()); else { clearInterval(t); for (const l of lines) l.close(); m?.close() } }, 160)
    this.on.over(why)
  }
}
export const json = (o: any) => mark(0, toBytes(JSON.stringify(o)))
const mark = (kind: number, b: Uint8Array) => new Writer(b.length + 1).u8(kind).bytes(b).done()
const dice = () => new DataView(random(4).buffer).getUint32(0) >>> 2
const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
export const newId = () => hex(random(8))
