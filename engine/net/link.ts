// A line to one other player. It works as soon as any way through exists, moves to a direct WebRTC connection when one forms,
// and falls back if that breaks, without losing or reordering anything that was promised to arrive.
import { Reader, Writer, toBytes, toText } from './codec'
import { open, seal, sha256 } from './crypto'
import type { Board } from './signal'

/** Makes the network worse on purpose, for tests: milliseconds there and back, extra random milliseconds, percent lost. */
export interface Sim { ping?: number; jitter?: number; loss?: number; /** And milliseconds until the line to somebody who has gone is given up. */ forget?: number }
/** What a line needs from its room. */
export interface Wires {
  sim?: Sim
  ice: RTCIceServer[]
  /** Leaves sealed bytes for a member on a notice board. */
  post(line: Line, box: Uint8Array, board: Board): void
  /** Sends sealed bytes that help to set up a direct connection, by any way there is. */
  signal(line: Line, box: Uint8Array): void
}
// The game puts its own seeded source in Math.random; the network must not draw from it.
const dice = Math.random
const FAST = 0, SURE = 1, GOT = 2, PING = 3, PONG = 4, PIECE = 12000
/** How many lines this page has begun. */ let begun = 0

/** A direct connection, or the attempt to make one. */
class Direct {
  readonly pc: RTCPeerConnection; up = false; readonly since = performance.now(); private fast: RTCDataChannel; private sure: RTCDataChannel
  private found: RTCIceCandidateInit[] = []; private told = false; private late: RTCIceCandidateInit[] = []; private timer?: any
  constructor(readonly line: Line, readonly n: number) {
    const pc = this.pc = new RTCPeerConnection({ iceServers: line.w.ice })
    this.fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); this.sure = pc.createDataChannel('sure', { negotiated: true, id: 2 })
    for (const c of [this.fast, this.sure]) {
      c.binaryType = 'arraybuffer'; c.onmessage = (e) => line.take(new Uint8Array(e.data))
      c.onopen = () => { if (this.fast.readyState === 'open' && this.sure.readyState === 'open') { this.up = true; line.moved() } }; c.onclose = () => this.end()
    }
    pc.onicecandidate = (e) => { if (e.candidate) { this.found.push(e.candidate.toJSON()); if (this.told) this.tellSoon() } }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.end() }
  }
  get waiting() { return this.sure.bufferedAmount }
  send(f: Uint8Array, sure: boolean) { try { (sure ? this.sure : this.fast).send(f as any) } catch { this.end() } }
  private tellSoon() { this.timer ??= setTimeout(() => { this.timer = undefined; const c = this.found.splice(0); if (c.length) this.line.say({ n: this.n, ice: c }) }, 120) }
  /** Sends our side of the description, with the addresses found in the first moments. */
  private async tell() {
    await new Promise<void>((r) => { const t = setTimeout(r, 250); this.pc.onicegatheringstatechange = () => { if (this.pc.iceGatheringState === 'complete') { clearTimeout(t); r() } } })
    if (this.pc.signalingState === 'closed') return
    this.found.length = 0; this.told = true; const d = this.pc.localDescription!; this.line.say({ n: this.n, sdp: d.sdp, type: d.type })
  }
  async call() { await this.pc.setLocalDescription(await this.pc.createOffer()); await this.tell() }
  async hear(m: any) {
    if (m.sdp) {
      if (this.pc.signalingState === 'closed' || this.pc.remoteDescription) return
      await this.pc.setRemoteDescription({ type: m.type, sdp: m.sdp }); for (const c of this.late.splice(0)) await this.pc.addIceCandidate(c).catch(() => {})
      if (m.type === 'offer') { await this.pc.setLocalDescription(await this.pc.createAnswer()); await this.tell() }
    }
    for (const c of m.ice ?? []) if (this.pc.remoteDescription) await this.pc.addIceCandidate(c).catch(() => {}); else this.late.push(c)
  }
  end() { if (this.line.direct === this) { this.line.direct = undefined; this.line.moved() } this.up = false; clearTimeout(this.timer); this.pc.onconnectionstatechange = null; this.pc.close() }
}

export class Line {
  /** Milliseconds there and back. */ rtt = 0
  /** When something last arrived. */ heard = performance.now()
  direct?: Direct
  /** Notice boards both sides reach that may carry the game. */ readonly boards: Board[] = []
  /** Milliseconds for which they said that they may be silent, because they build a scene; 0 when they have said that this is over. */ busy = 0
  readonly born = performance.now(); /** @internal */ hailed = 0
  /** Names this line on both sides, so that neither goes on with an old one when the other has begun anew: what they number runs from one on. Each has a lock of its own, so nothing that comes late from an old one gets into the next. */
  get tag() { return this.name } set tag(n: number) { this.name = n; this.lock = sha256(this.key, new Writer(8).u32(n).done()) }
  private name = 0; private lock!: Uint8Array
  /** The one the other side had when it knocked and got this one. */ asked = -1
  /** Bytes sent so far. */ sent = 0
  /** Called with what arrives, and when the way through changes. */
  onData: (data: Uint8Array, sure: boolean) => void = () => {}
  onMove: () => void = () => {}
  /** Counts up with every line of this page, and goes with what is promised: one side may begin anew under the name that the other still has. Theirs: of the line from which the last came. */ private readonly nr = ++begun; private theirs = 0
  private next = 1; private got = 1; private calls = 0; private failed = 0; private pinged = 0; private closed = false
  private out: { seq: number; d: Uint8Array; /** 1: the last piece, 2: the first. */ ends: number; at: number }[] = []; private early = new Map<number, Uint8Array>(); private parts: Uint8Array[] = []; private stash: any[] = []
  constructor(readonly peer: string, readonly key: Uint8Array, readonly pub: string, readonly w: Wires, tag = Math.floor(dice() * 1e9)) { this.tag = tag }

  /** 'direct', 'relayed' through a public service or relay, 'tabs' on this computer, or 'none' yet. */
  get kind(): 'direct' | 'relayed' | 'tabs' | 'none' { if (this.direct?.up) return 'direct'; const b = this.best(); return !b ? 'none' : b.name === 'this computer' ? 'tabs' : 'relayed' }
  /** The board to use now: tabs before a relay of our own, and that before the quickest public service that does not hold packets back. */
  private best(): Board | undefined { const cost = (b: Board) => b.name === 'this computer' ? -2 : b.shared ? -1 : (this.trips.get(b) ?? 900) + b.gap * 8; return this.boards.filter((b) => b.ready).sort((a, b) => cost(a) - cost(b))[0] }
  /** Milliseconds to leave between packets. */
  get gap() { return this.direct?.up ? 0 : this.best()?.gap ?? 48 }
  /** How long notes take there and back, by board. */ readonly trips = new Map<Board, number>()
  /** It takes the place of another line to the same device, which may go on with its own: what has come from there is not taken twice. */
  follows(was: Line) { this.theirs = was.theirs; this.got = was.got; this.early = was.early; this.parts = was.parts }
  /** Bytes promised but not confirmed yet. */
  get owed() { let n = 0; for (const o of this.out) n += o.d.length + 5; return n }

  /** Sends something that is only useful now. It may get lost. */
  fast(d: Uint8Array) { this.put(new Writer(d.length + 1).u8(FAST).bytes(d).done(), false) }
  /** Sends something that must arrive, in order. Any size. */
  sure(d: Uint8Array) {
    for (let i = 0; i === 0 || i < d.length; i += PIECE) this.out.push({ seq: this.next++, at: 0, ends: (i + PIECE >= d.length ? 1 : 0) | (i ? 0 : 2), d: d.slice(i, i + PIECE) })
    this.pump()
  }
  private get lossy() { return !this.direct?.up || !!this.w.sim }
  private pump() {
    if (this.kind === 'none') return
    const now = performance.now(), window = this.direct?.up ? 40 : 8, again = 250 + this.rtt * 2
    for (let i = 0; i < this.out.length && i < window; i++) { const o = this.out[i]; if (o.at && (!this.lossy || now - o.at < again)) continue; if (this.direct?.up && this.direct.waiting > 1e6) break; o.at = now; this.put(new Writer(o.d.length + 20).u8(SURE).num(this.nr).num(o.seq).num(o.seq - this.out[0].seq /* whoever has just begun waits for nothing that came before these */).u8(o.ends).bytes(o.d).done(), true) }
  }
  private put(f: Uint8Array, sure: boolean) {
    const s = this.w.sim; if (!s) return this.go(f, sure)
    if (dice() * 100 >= (s.loss ?? 0)) setTimeout(() => this.go(f, sure), (s.ping ?? 0) / 2 + dice() * (s.jitter ?? 0))
  }
  private go(f: Uint8Array, sure: boolean) {
    if (this.closed) return
    this.sent += f.length; if (this.direct?.up) return this.direct.send(f, sure)
    const b = this.best(); if (b) this.w.post(this, seal(this.lock, f), b)
  }
  /** Bytes from a notice board. */
  unseal(box: Uint8Array): Uint8Array | null { return open(this.lock, box) }
  take(f: Uint8Array) {
    if (this.closed || !f.length) return
    this.heard = performance.now(); const r = new Reader(f), kind = r.u8()
    if (kind === FAST) this.onData(f.subarray(1), false)
    else if (kind === SURE) {
      const nr = r.num(), seq = r.num(), first = seq - r.num(); if (nr < this.theirs) return // late, from the line before this one
      if (nr > this.theirs) { this.theirs = nr; this.got = first; this.early.clear(); this.parts = [] }
      if (seq >= this.got) this.early.set(seq, f.subarray(r.n))
      for (let p: Uint8Array | undefined; (p = this.early.get(this.got));) {
        this.early.delete(this.got++); if (p[0] & 2) this.parts = []; else if (!this.parts.length) continue /* its beginning went to the line before */; this.parts.push(p.subarray(1)); if (!(p[0] & 1)) continue
        const all = this.parts.splice(0), w = new Writer(all.reduce((n, x) => n + x.length, 1)); for (const x of all) w.bytes(x); this.onData(w.done(), true)
      }
      this.put(new Writer(12).u8(GOT).num(nr).num(this.got).done(), false)
    } else if (kind === GOT) { if (r.num() !== this.nr) return; const n = r.num(); while (this.out.length && this.out[0].seq < n) this.out.shift(); this.pump() }
    else if (kind === PING) this.put(new Writer(8).u8(PONG).u32(r.u32()).done(), false)
    else if (kind === PONG) { const ms = (Math.round(performance.now()) >>> 0) - r.u32(); if (ms >= 0 && ms < 20000) this.rtt = this.rtt ? this.rtt + (Math.min(ms, this.rtt * 2 + 300) - this.rtt) * 0.25 : Math.min(ms, 2000) } // somebody who stood still for seconds does not make the way longer
  }
  /** Called a few times a second. */
  tick(now: number) {
    if (this.out.length) this.pump()
    if (now - this.pinged > 900) { this.pinged = now; this.put(new Writer(8).u8(PING).u32(Math.round(now)).done(), false) }
    if (this.direct && !this.direct.up && now - this.direct.since > 12000) { this.direct.end(); this.failed = now }
    // Whoever called tries again twice: networks change.
    if (this.failed && now - this.failed > 20000 && this.calls < 3 && !this.direct && this.kind === 'relayed') { this.failed = 0; this.call() }
  }
  /** @internal the way through changed: whatever is not confirmed goes out again on the new one */
  moved() { for (const o of this.out) o.at = 0; this.pump(); this.onMove() }
  /** Heard them on this board. */
  via(b: Board) { if (b.carries && !this.boards.includes(b)) { this.boards.push(b); this.moved() } }

  // ---- setting up the direct connection ----
  /** The direct connection has gone quiet. Browsers take half a minute to notice; meanwhile go another way. */
  drop() { this.direct?.end() }
  /** Tries to connect directly. */
  call() { if (typeof RTCPeerConnection !== 'function' || this.direct?.up) return; this.failed = 0; this.direct?.end(); this.direct = new Direct(this, ++this.calls); this.direct.call().catch(() => this.direct?.end()) }
  say(m: any) { this.w.signal(this, seal(this.lock, toBytes(JSON.stringify(m)))) }
  hear(box: Uint8Array) {
    const b = this.unseal(box); if (!b || typeof RTCPeerConnection !== 'function') return
    const m = JSON.parse(toText(b)); this.heard = performance.now()
    if (m.type === 'offer' && this.direct?.n !== m.n) {
      this.direct?.end(); this.direct = new Direct(this, m.n); this.calls = Math.max(this.calls, m.n, 3) // the other side does the calling
      for (const x of this.stash.splice(0)) if (x.n === m.n) this.direct.hear(x)
    }
    if (this.direct?.n === m.n) this.direct!.hear(m).catch(() => this.direct?.end()); else if (m.ice && this.stash.length < 9) this.stash.push(m) // overtook its offer
  }
  close() { this.closed = true; const d = this.direct; this.direct = undefined; if (d) setTimeout(() => d.end(), 150) }
}
