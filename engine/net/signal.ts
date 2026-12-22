// How players find each other without a server of ours: several free public services at once, each used as a notice board.
// Everything that goes out is sealed with the room code, so the services see random bytes under a random name.
import { Reader, Writer, base64, hex, toBytes, toText, unbase64 } from './codec'
import { Keys, open, random, seal, sha256, stretch } from './crypto'

/** A notice board: what one player posts, every other player of the room gets. */
export interface Board {
  name: string
  /** Posts get through now. */ ready: boolean
  /** May also carry the game itself, when no direct connection can be made. */ carries: boolean
  /** Milliseconds to leave between packets of the game, so that the service does not hold them back. */ gap: number
  /** Quick and free to use: other tabs, or a relay of your own. Better than any public service. */ shared?: boolean
  post(data: Uint8Array): void
  close(): void
}
type Got = (data: Uint8Array, from: Board) => void

/**
 * Public services that need no account. A game is one file that should still connect in years, so there are three independent
 * kinds, and more of each than needed.
 */
export const SERVERS = {
  mqtt: ['wss://broker.emqx.io:8084/mqtt', 'wss://public:public@public.cloud.shiftr.io', 'wss://broker.hivemq.com:8884/mqtt'],
  nostr: ['wss://nostr.bitcoiner.social', 'wss://purplerelay.com', 'wss://relay.snort.social', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom'],
  torrent: ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev'],
}

/** A WebSocket that comes back by itself. */
abstract class Wire implements Board {
  ready = false; carries = false; gap = 48; name: string
  protected ws?: WebSocket; private closed = false; private tries = 0; private beat?: any
  constructor(readonly url: string, readonly topic: string, readonly got: Got, private protocol?: string) { this.name = url.replace(/^wss?:\/\/([^/]*@)?/, '').replace(/[:/].*/, ''); this.connect() }
  private connect() {
    let ws: WebSocket; try { ws = this.ws = new WebSocket(this.url.replace(/\/\/[^/]*@/, '//'), this.protocol) } catch { return }
    ws.binaryType = 'arraybuffer'
    const slow = setTimeout(() => ws.close(), 9000)
    ws.onopen = () => { clearTimeout(slow); this.hello(); this.beat = setInterval(() => { if (ws.readyState === 1) this.pulse() }, 25000) }
    ws.onmessage = (e) => { try { this.take(e.data) } catch { /* not for us */ } }
    ws.onclose = () => { clearTimeout(slow); clearInterval(this.beat); this.ready = false; if (!this.closed && ++this.tries < 8) setTimeout(() => { if (!this.closed) this.connect() }, Math.min(20000, 700 * 2 ** this.tries)) }
  }
  protected up() { this.ready = true; this.tries = 0 }
  protected raw(d: string | Uint8Array) { if (this.ws?.readyState === 1) this.ws.send(d as any) }
  protected abstract hello(): void
  protected abstract take(d: any): void
  protected pulse() {}
  abstract post(data: Uint8Array): void
  close() { this.closed = true; this.ready = false; clearInterval(this.beat); this.ws?.close() }
}

/** MQTT 3.1.1, the part a notice board needs. Fast, and meant for many small messages, so it can carry the game too. */
class Mqtt extends Wire {
  carries = true; private rest = new Uint8Array(0)
  constructor(url: string, topic: string, got: Got) { super(url, topic, got, 'mqtt'); if (/emqx/.test(url)) this.gap = 115 } // it takes about ten a second
  private packet(type: number, body: Uint8Array) { this.raw(new Writer(body.length + 5).u8(type).block(body).done()) }
  private word(w: Writer, s: string) { const b = toBytes(s); return w.u8(b.length >> 8).u8(b.length & 255).bytes(b) }
  protected hello() {
    this.rest = new Uint8Array(0); const who = /\/\/([^:/@]*):([^/@]*)@/.exec(this.url), w = this.word(new Writer(), 'MQTT').u8(4).u8(who ? 0xc2 : 2).u8(0).u8(60); this.word(w, hex(random(8))); if (who) { this.word(w, who[1]); this.word(w, who[2]) }
    this.packet(0x10, w.done())
  }
  protected take(d: ArrayBuffer) {
    const all = new Uint8Array(this.rest.length + d.byteLength); all.set(this.rest); all.set(new Uint8Array(d), this.rest.length); const r = new Reader(all); let used = 0
    try { for (;;) { const type = r.u8(), body = r.block(); used = r.n; this.packetIn(type, body) } } catch (e) { if (!(e instanceof RangeError)) throw e } this.rest = all.slice(used)
  }
  private packetIn(type: number, b: Uint8Array) {
    const kind = type >> 4
    if (kind === 2) { if (b[1]) this.ws!.close(); else this.packet(0x82, this.word(new Writer().u8(0).u8(1), this.topic).u8(0).done()) }
    else if (kind === 9) this.up()
    else if (kind === 3) this.got(b.slice(2 + (b[0] << 8 | b[1]) + (type >> 1 & 3 ? 2 : 0)), this)
  }
  protected pulse() { this.raw(new Uint8Array([0xc0, 0])) }
  post(data: Uint8Array) { if (this.ready) this.packet(0x30, this.word(new Writer(data.length + 40), this.topic).bytes(data).done()) }
}

/** Nostr relays: signed notes of a kind that is passed on but never stored. */
class Nostr extends Wire {
  static keys?: Keys; static last?: { data: Uint8Array; text: string }
  protected hello() { this.raw(JSON.stringify(['REQ', 'room', { kinds: [24317], '#x': [this.topic] }])) }
  protected take(d: string) { const m = JSON.parse(d); if (m[0] === 'EOSE') this.up(); else if (m[0] === 'EVENT') this.got(unbase64(m[2].content), this); else if (m[0] === 'CLOSED') this.close() }
  protected pulse() { this.hello() }
  post(data: Uint8Array) {
    if (!this.ready) return
    if (Nostr.last?.data === data) return this.raw(Nostr.last.text) // signed once for all relays
    const k = Nostr.keys ??= new Keys(), e = { pubkey: hex(k.pub), created_at: Math.floor(Date.now() / 1000), kind: 24317, tags: [['x', this.topic]], content: base64(data) }
    const id = sha256(toBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))), text = JSON.stringify(['EVENT', { ...e, id: hex(id), sig: hex(k.sign(id)) }]); Nostr.last = { data, text }; this.raw(text)
  }
}

/** WebTorrent trackers: they hand every "offer" to other members of a swarm, and ours is the room. */
class Torrent extends Wire {
  private id = hex(random(10)); private get swarm() { return this.topic.slice(0, 20) }
  private announce(o: any) { this.raw(JSON.stringify({ action: 'announce', info_hash: this.swarm, peer_id: this.id, uploaded: 0, downloaded: 0, left: 1, ...o })) }
  protected hello() { this.announce({ event: 'started', numwant: 0, offers: [] }) }
  protected take(d: string) { const m = JSON.parse(d); if (m.info_hash !== this.swarm) return; if (m.offer?.sdp) this.got(unbase64(m.offer.sdp), this); else if (m.interval || m.complete !== undefined) this.up() }
  protected pulse() { this.announce({ numwant: 0, offers: [] }) }
  post(data: Uint8Array) { if (this.ready) { const sdp = base64(data); this.announce({ numwant: 10, offers: Array.from({ length: 10 }, () => ({ offer_id: hex(random(10)), offer: { type: 'offer', sdp } })) }) } }
}

/** A relay of your own: tools/relay.mjs. */
class Relay extends Wire {
  carries = true; shared = true; gap = 0
  constructor(url: string, topic: string, got: Got) { super(`${url.replace(/\/+$/, '')}/${topic}`, topic, got) }
  protected hello() { this.up() }
  protected take(d: any) { if (typeof d !== 'string') this.got(new Uint8Array(d), this) }
  protected pulse() { this.raw('') }
  post(data: Uint8Array) { this.raw(data) }
}

/** Other tabs of this browser: works without internet. */
class Tabs implements Board {
  name = 'this computer'; ready = true; carries = true; shared = true; gap = 0; private ch: BroadcastChannel
  constructor(topic: string, got: Got) { this.ch = new BroadcastChannel(topic); this.ch.onmessage = (e) => got(new Uint8Array(e.data), this) }
  post(data: Uint8Array) { this.ch.postMessage(data) }
  close() { this.ready = false; this.ch.close() }
}

/** Where to meet: 'tabs' for other tabs of this browser, 'public' for the free services, or the address of a relay. */
export type Place = 'tabs' | 'public' | (string & {})
export function openBoards(where: Place[], topic: string, got: Got): Board[] {
  const out: Board[] = []
  for (const w of where) {
    if (w === 'tabs') { if (typeof BroadcastChannel === 'function') out.push(new Tabs(topic, got)) }
    else if (w === 'public') out.push(...SERVERS.mqtt.map((u) => new Mqtt(u, topic, got)), ...SERVERS.nostr.map((u) => new Nostr(u, topic, got)), ...SERVERS.torrent.map((u) => new Torrent(u, topic, got)))
    else if (w.startsWith('mqtt:')) out.push(new Mqtt(w.slice(5), topic, got))
    else if (w.startsWith('nostr:')) out.push(new Nostr(w.slice(6), topic, got))
    else if (w.startsWith('torrent:')) out.push(new Torrent(w.slice(8), topic, got))
    else out.push(new Relay(w, topic, got))
  }
  return out
}

/** Letters that are hard to mix up, and no vowels, so that no code spells a word. */
export const LETTERS = 'BCDFGHJKMNPRSTWXYZ'
export const newCode = () => { let s = ''; while (s.length < 4) { const v = random(1)[0]; if (v < 252) s += LETTERS[v % 18] } return s }

/** The secret and the public name of a room, both made from its code. */
export function roomKey(game: string, code: string) { const key = stretch(`geco/1/${game}/${code}`); return { key, topic: hex(sha256(toBytes('topic'), key)).slice(0, 40) } }
const ALL = '0'.repeat(16)
/** The meeting point of one room: sealed messages to everybody or to one member, over every board at once. */
export class Meeting {
  readonly boards: Board[]; private seen: string[] = []; private count = random(3).reduce((n, x) => n * 256 + x, 0)
  /** me is eight bytes in hex, made up for this visit. got has no body for a copy that came over another board before. */
  constructor(private key: Uint8Array, topic: string, readonly me: string, where: Place[], private got: (from: string, body: Uint8Array | null, board: Board) => void) { this.boards = openBoards(where, topic, (d, b) => this.take(d, b)) }
  get ready() { return this.boards.some((b) => b.ready) }
  /** to: a member, or '' for everybody. Without a board it goes out on all of them. */
  send(to: string, body: Uint8Array, board?: Board) {
    const box = seal(this.key, new Writer(body.length + 48).bytes(toBytes(this.me)).bytes(toBytes(to || ALL)).num(++this.count).bytes(body).done())
    if (board) board.post(box); else for (const b of this.boards) if (b.ready) b.post(box)
  }
  private take(box: Uint8Array, board: Board) {
    const plain = open(this.key, box); if (!plain) return
    const r = new Reader(plain), from = toText(r.bytes(16)), to = toText(r.bytes(16)), id = from + r.num(); if (from === this.me || to !== this.me && to !== ALL || !/^[0-9a-f]{16}$/.test(from)) return
    if (this.seen.includes(id)) return this.got(from, null, board); this.seen.push(id); if (this.seen.length > 600) this.seen.splice(0, 300)
    this.got(from, plain.slice(r.n), board)
  }
  close() { for (const b of this.boards) b.close() }
}
