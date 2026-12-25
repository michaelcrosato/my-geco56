// One world for all in a round of 52in1: the lockstep of session.ts over the hub's line. Every copy knows from the welcome who plays, so all of them build the same scene at once;
// from the common start on, the host puts everybody's input in order and sends it to all, fifty times a second and over again, so that nothing lost on the way holds anybody up.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { ChallengeInfo } from '../../kit/challenge/table'
import { base64, unbase64 } from '../codec'
import type { HubClient, HubInfo } from '../hub'
import type { Member } from '../room'
import type { Company, Seat, Session } from '../session'
import { Ahead } from './ahead'

/** A message of the hub is one packet up to 1,100 letters of JSON, and it takes sixty a second from everybody. */
const LETTERS = 1098, EVERY = 20

export class World implements Company {
  readonly me: Member; readonly host: string; readonly term = 1; readonly facts = {}; readonly lines: Map<string, { kind: string; gap: number; owed: number }>; readonly most = 11000; readonly cast: Company['cast']
  /** The hero of this device, a step ahead. The host needs none: its buttons count at once. */ ahead?: Ahead
  private members: Member[]; private session?: Session; private timer?: ReturnType<typeof setInterval>
  constructor(readonly g: Game, readonly c: HubClient, readonly info: HubInfo) {
    const member = (id: number, name: string, seats: number): Member => ({ id: String(id), pub: '', name, seats, ready: true }); this.members = info.players.map((p) => member(p.id, p.name, 1)); this.host = String(info.host); const mine = String(info.me)
    if (!this.members.some((m) => m.id === this.host)) this.members.push(member(info.host, '', 0)) // it runs the world, and nobody plays there
    this.me = this.members.find((m) => m.id === mine) ?? this.members.find((m) => m.id === this.host)!; this.lines = new Map(this.members.filter((m) => m !== this.me).map((m) => [m.id, { kind: 'direct', gap: EVERY, owed: 0 }]))
    this.cast = { bytes: Math.floor(LETTERS / 4) * 3, every: EVERY, send: (d) => { this.c.send(base64(d), { reliable: false }) } }
  }

  // ---- what a session asks for ----
  get leads() { return this.me.id === this.host }
  get here() { return this.members }
  member(id: string) { return this.members.find((m) => m.id === id) }
  send(to: string, d: Uint8Array, sure: boolean) { this.c.send(base64(d), { to: +to, reliable: sure }) }
  busy() { /* the hub itself sees who has gone */ }

  // ---- the round ----
  /** The scene is made on every machine from what all of them know, before anything has come from anybody. */
  open(round: ChallengeInfo) {
    const { g, c, info } = this, { net } = g, P = g.config.players, places = typeof P === 'number' ? P : P?.max ?? 1, seats: Seat[] = info.players.map((p) => ({ peer: String(p.id), sub: 0, name: p.name.slice(0, 16), color: p.color, bot: false }))
    const A = this.leads || (globalThis as any).__noAhead ? undefined : this.ahead = new Ahead(g), s: Session = this.session = net.sessionIn(this, undefined, { begins: () => c.time() >= 0, first: () => g.challenges.go(), pressed: (seq, f) => A?.press(seq, f), stepped: () => A?.follow(s.used) }); if (typeof P === 'object' && P.bots) for (let n = 1; seats.length < places; n++) seats.push({ peer: '', sub: 0, name: `CPU ${n}`, bot: true })
    s.h.rules.outfit(seats, info.seed); s.stand({ name: round.scene, params: { challenge: round.id }, seed: info.seed, seats })
    c.on('message', (d, from) => { if (typeof d === 'string') s.data(String(from), unbase64(d)) }); this.timer = setInterval(() => s.beat(), 8)
    c.on('leave', ({ id }) => { const m = this.member(String(id)); if (!m) return; this.members = this.members.filter((x) => x !== m); this.lines.delete(m.id); if (this.leads) s.left(m) })
  }
  sceneStart() { this.g.on('$time', () => this.g.challenges.stop()) }
  /** The number the hub gave to somebody, or nothing for a computer player and for those who have left. */
  idOf(p: Player): number | undefined { const s = this.session?.seats[p.index]; return s && s.peer && !s.gone ? +s.peer : undefined }
  /** Time is up for all of them on the same step. */
  timeUp() { if (this.leads) this.session?.order({ o: 'tell', i: 0, k: '$time', d: 0 }) }
  /** Once a picture: the harness of the hub hears where everybody stands. */
  frame() { for (const p of this.g.players) { const id = this.idOf(p), e = p.entity; if (id === undefined || !e?.alive) continue; let top = e; while (top.parent) top = top.parent; const { x, y, z } = top._ob.position; this.c.drawn(id, x, y, z) } }
  close() { clearInterval(this.timer) }
}
