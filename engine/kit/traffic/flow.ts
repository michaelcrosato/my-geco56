// Cars on the lanes of a net. They keep their distance, slow down for corners, stop at lights and for people, let others go first, queue, and drive round what stands there. Only sums, the same on every
// machine: whoever is near a player gets a body (near.ts), and what all of them look like is up to fleet.ts.
import { clamp, type Rng } from '../../core/math'
import { here, Net, type At, type Lane, type Node, type Stop, type Stripes, type Turn } from './net'

/** What a kind of car is to those who only count: metres long and wide, metres between its axles, metres per second at most, and how hard it pulls. */
export interface Frame { len: number; wide: number; base: number; top: number; pull: number }
/** Most that brakes do when all goes well, and when not; the gap that is left in a queue; seconds behind whoever drives ahead. */
const EASE = 3.2, HARD = 8.5, GAP = 1.7, BEHIND = 1.05
let numbers = 0
export class Car {
  readonly id = ++numbers; s = 0; v = 0; /** What its foot does: metres per second squared. */ a = 0; lane!: Lane; /** Where it goes on: a way round a corner, or the lane behind that. */ next?: Lane; /** Where it came from. */ was?: Lane
  readonly half: number; /** Metres to the right of the middle of its lane, where it wants to be, and where its rear wheels are. */ side = 0; aside = 0; tail = 0; /** What it is driving round. */ past?: Stop['who']
  /** Seconds it has stood because of others, and when it came to the end of its lane. */ wait = 0; since = Infinity; /** The node it has set out to cross. */ goes?: Node; /** Why it stands: 'red' 'room' 'people' 'others' 'thing' or nothing. */ why = ''
  /** -1 it says that it turns left, 1 right. */ blink = 0; /** Seconds for which it only wants to get away. */ fear = 0; /** Its driver's way: 1 is average, more is quick. */ nerve: number; /** Lanes it takes one after the other, instead of any. */ route?: Lane[]
  x = 0; y = 0; z = 0; yaw = 0; /** How far its front wheels are turned. */ steer = 0; /** Where it was one step ago. */ x0 = 0; y0 = 0; z0 = 0; yaw0 = 0; /** It has just been put somewhere. */ fresh = true
  /** Metres it has driven: wheels turn by it. */ gone = 0; /** Yours to use. */ data: Record<string, unknown> = {}
  constructor(/** Which kind of the fleet. */ readonly kind: number, readonly frame: Frame, nerve = 1) { this.half = frame.len / 2; this.nerve = nerve }
}
/** Follows somebody at a distance (gap) who goes slower by dv: what the foot should do. */
const follow = (v: number, top: number, gap: number, dv: number, pull: number, least = GAP) => { const want = least + Math.max(0, v * BEHIND + v * dv / (2 * Math.sqrt(pull * EASE))), k = v / top, q = want / Math.max(gap, 0.05); return pull * (1 - k * k * k * k - q * q) }

/** Metres of a lane that cars take up. */
const taken = (l: Lane) => { let n = 0; for (const c of l.cars) n += c.frame.len + GAP; return n }
const p = here(), q = here()
export class Flow {
  readonly cars: Car[] = []; time = 0; private tick = 0; private touched: Lane[] = []; /** What somebody should hear of: a horn, brakes. */ readonly news: { what: 'honk' | 'brakes'; car: Car }[] = []
  constructor(readonly net: Net, readonly rng: Rng) {}

  // ---- who is where ----
  /** Puts a car on a lane, if there is room for it. */
  put(car: Car, lane: Lane, s: number, v = lane.limit * 0.7): boolean {
    const l = lane.cars; let i = 0; while (i < l.length && l[i].s > s) i++; const ahead = l[i - 1], behind = l[i]; if (ahead && ahead.s - ahead.half - s - car.half < GAP || behind && s - car.half - behind.s - behind.half < GAP) return false
    l.splice(i, 0, car); car.lane = lane; car.s = s; car.v = Math.min(v, ahead ? Math.max(0, (ahead.s - ahead.half - s - car.half) * 0.5) : v, Math.sqrt(Math.max(0, lane.len - s - car.half) * 4)); car.was = car.goes = undefined; car.since = Infinity; car.wait = car.side = car.aside = car.tail = 0; car.past = undefined; car.fresh = true; this.choose(car); this.cars.push(car); this.stand(car); return true
  }
  /** Takes it off the road. */
  drop(car: Car) { const i = this.cars.indexOf(car); if (i < 0) return; this.cars.splice(i, 1); const l = car.lane.cars, k = l.indexOf(car); if (k >= 0) l.splice(k, 1); this.leave(car) }
  private leave(car: Car) { const l = car.goes?.inside, i = l ? l.indexOf(car) : -1; if (i >= 0) l!.splice(i, 1); car.goes = undefined }
  private choose(car: Car) {
    const { lane, route } = car; if (route) { const i = route.indexOf(lane); if (i >= 0 && route[i + 1] && lane.on.includes(route[i + 1])) { car.next = route[i + 1]; return } if (i < 0 || !route[i + 1]) car.route = undefined }
    if (lane.on.length < 2) { car.next = lane.on[0]; return } let sum = 0; const w = (l: Lane) => (l.turn!.way === 0 ? 5 : l.turn!.way === 2 ? 0.2 : 2.4) * Math.max(0.02, 1 - taken(l.turn!.into) / l.turn!.into.len) ** 2 /* rather not where it is full already */; for (const l of lane.on) sum += w(l); let k = this.rng.next() * sum; for (const l of lane.on) if ((k -= w(l)) <= 0) { car.next = l; return } car.next = lane.on[lane.on.length - 1]
  }
  /** Something is in the way there, in this step. x, z: its middle; r: half its width; vx, vz its speed. half: half its length, if it is longer than wide along the lane. */
  block(who: unknown, x: number, y: number, z: number, r: number, vx: number, vz: number, lanes: Iterable<Lane>, half = r) {
    for (const l of lanes) { const n = l.path.near(x, z), o = l.path.at(n.s, p); if (Math.abs(n.side) > r + 1.5 || Math.abs(o.y - y) > 2.2 || (n.s <= 0 || n.s >= l.len) && Math.hypot(o.x - x, o.z - z) > r + 1.5) continue; if (!l.stops.length) this.touched.push(l); l.stops.push({ s: n.s, side: n.side, half, wide: r, v: vx * o.dx + vz * o.dz, who }) }
  }

  // ---- one step ----
  step(dt: number) {
    this.time += dt; this.tick++; const { cars } = this; for (const c of cars) if (Math.abs(c.side) > 1.2 && c.lane.back) this.warn(c)
    for (const c of cars) this.think(c, dt); for (const c of cars) this.go(c, dt); for (const l of this.touched) l.stops.length = 0; this.touched.length = 0
  }
  /** Whoever drives on the wrong side is in the way of those who come. */
  private warn(c: Car) { const B = c.lane.back!; if (!B.stops.length) this.touched.push(B); B.stops.push({ s: B.len - c.s, side: c.side * -1 - (c.lane.off + B.off) * this.net.side, half: c.half, wide: c.frame.wide / 2, v: -c.v, who: c }) }
  private think(c: Car, dt: number) {
    const { lane } = c, { v } = c, K = c.frame, scared = c.fear > 0, top = Math.max(1, Math.min(K.top, lane.limit * c.nerve * (scared && !lane.turn ? 1.5 : 1)) * (Math.abs(c.side) > 1 ? 0.5 : 1)), far = 14 + v * 3.2, pull = K.pull * (scared ? 1.5 : 1), front = lane.len - c.s - c.half
    let a = follow(v, top, 1e6, 0, pull), why = '', thing: Stop | undefined; const less = (x: number, w: string) => { if (x < a) { a = x; why = w } }
    // Whoever drives ahead, on this lane or on the ones behind it.
    const l = lane.cars, i = l.indexOf(c), n = c.next, n2 = n?.turn?.into; let gap = Infinity, lead: Car | undefined
    if (i > 0) { lead = l[i - 1]; gap = lead.s - lead.half - c.s - c.half } else if (n && front < far) {
      lead = n.cars[n.cars.length - 1]; if (lead) gap = lane.len - c.s + lead.s - lead.half - c.half; else if (n2) { lead = n2.cars[n2.cars.length - 1]; if (lead) gap = lane.len - c.s + n.len + lead.s - lead.half - c.half }
      if (n.turn) for (const o of lane.on) if (o !== n) { const t = o.cars[o.cars.length - 1]; if (t && t.s < 7) { const g = lane.len - c.s + t.s - t.half - c.half; if (g < gap) { gap = g; lead = t } } } }
    if (lane.turn && c.s < 7) for (const o of lane.turn.from.on) if (o !== lane) for (const t of o.cars) if (t.s > c.s && t.s < 8) { const g = t.s - t.half - c.s - c.half; if (g < gap) { gap = g; lead = t } }
    if (lead && gap < far) less(follow(v, top, gap, v - lead.v, pull), lead.why === 'thing' || lead.why === 'people' ? lead.why : 'others')
    // What stands or walks there.
    const see = (L: Lane, off: number) => { for (const s of L.stops) { if (s.who === c || s.who === c.past) continue; const g = off + s.s - s.half - c.s - c.half; if (g < -s.half * 2 - c.half || g > far) continue; const side = L === lane ? c.side : c.aside, near = Math.abs(s.side - side) - s.wide - K.wide / 2; if (near > 0.25) continue; const x = follow(v, top, Math.max(0.05, g), v - s.v, pull, 1.3); if (x < a) thing = s; less(x, 'thing') } }
    if (lane.stops.length) see(lane, 0); if (n?.stops.length && front < far) see(n, lane.len); if (n2?.stops.length && front + n!.len < far) see(n2, lane.len + n!.len)
    // The corner, and whoever comes first there.
    if (n && front < far) {
      const slow = n.turn ? n.limit * Math.min(1.1, c.nerve) * (scared ? 1.3 : 1) : 99; if (v > slow) { const need = (v * v - slow * slow) / (2 * Math.max(0.5, front + c.half)); if (need > 1.5) less(-need, why) }
      if (n.turn && !c.goes) { if (front < 4 && c.since === Infinity) c.since = this.time; const no = this.may(c, n.turn, front, scared); if (no === 'room' && c.wait > 3 && !c.route && (this.tick + c.id) % 60 === 0) this.choose(c) /* another way will do */; if (no) less(follow(v, top, Math.max(0.03, front + 0.2), v, pull, 0.5), no); else if (front < 1.5 + v * 0.3 + v * v / (2 * EASE)) { c.goes = n.turn.node; c.goes.inside.push(c) } }
    }
    if (lane.turn) { for (const s of lane.turn.stripes) { const g = s.s0 - 0.5 - c.s - c.half; if (g < -1.2 || g > far || !this.busy(s, g < 0 ? 1.2 : 1.7, g / Math.max(v, 2))) continue; less(follow(v, top, Math.max(0.05, g), v, pull, 0.4), 'people') } }
    else if (c.goes && n?.turn) for (const s of n.turn.stripes) if (this.busy(s, 1.7, (front + s.s0) / Math.max(v, 2))) less(follow(v, top, Math.max(0.05, front + s.s0 - 0.5), v, pull, 0.4), 'people')
    const was = c.a; c.a = clamp(a, -HARD, pull); if (c.a < -6.5 && was >= -6.5 && v > 5) this.news.push({ what: 'brakes', car: c })
    // Whoever has stood behind something for a while drives round it.
    c.why = v < 0.6 ? why : ''; if (c.why && c.why !== 'red') c.wait += dt; else if (v > 1.5) c.wait = 0; if (c.fear > 0) c.fear -= dt
    if (c.past) { let there = false; for (const s of lane.stops) if (s.who === c.past && s.s + s.half > c.s - c.half - 1) there = true; if (!there) { c.past = undefined; c.aside = 0 } } else if (thing && v < 1.5 && Math.abs(thing.v) < 0.8 && c.wait > 1.6 + (c.id % 7) * 0.3 && lane.stops.includes(thing) && !lane.turn) this.round(c, thing)
    if (c.why === 'thing' && c.wait > 2.4 + (c.id % 5) * 0.6 && ((c.data.$honk as number) ?? -9) < this.time - 4 - (c.id % 3)) { c.data.$honk = this.time; this.news.push({ what: 'honk', car: c }) }
    c.blink = c.past || c.aside ? c.aside < 0 ? -1 : 1 : lane.turn ? Math.abs(lane.turn.way) === 1 ? lane.turn.way : 0 : n?.turn && front < 34 && Math.abs(n.turn.way) === 1 ? n.turn.way : 0
  }
  /** Room to drive past something, on the side of the middle of the road: where to, if it is free. */
  private round(c: Car, t: Stop) {
    const m = this.net.side, { lane } = c, need = t.side - (t.wide + c.frame.wide / 2 + 0.55) * m; if (Math.abs(need) > lane.off * 2 + 1.2) return
    if (Math.abs(need) > lane.off - c.frame.wide / 2 + 0.2) { // into the lane of those who come
      const B = lane.back; if (!B || lane.len - t.s - t.half < 9) return; const at = B.len - c.s, till = B.len - t.s - t.half - 9; for (const o of B.cars) if (o.s - o.half < at + 2 && o.s + o.half > till - 6 - o.v * 5) return; for (const s of B.stops) if (s.who !== t.who && s.s < at && s.s > till) return; if (B.on.length) for (const x of this.net.lanes) if (x.turn && x.turn.into === B && x.cars.length && till < 25) return
    }
    c.past = t.who; c.aside = need
  }
  /** Is somebody on a crossing in the way, or soon will be? near: metres to either side; soon: seconds until one is there. */
  private busy(s: Stripes, near: number, soon: number) { for (const w of s.walk.on) { const d = s.u - w.s; if (Math.abs(d) < near) return true; if (d * w.dir > 0 && Math.abs(d) < near + w.v * Math.min(2.6, soon + 1.2)) return true } return false }
  /** What keeps a car from setting out across a node, or nothing. */
  private may(c: Car, t: Turn, front: number, scared: boolean): string {
    const { node } = t, arm = c.lane.arm!, across = t.way === -this.net.side || t.way === 2; let late = false
    if (node.lights && !scared) { const g = Net.sign(arm, this.time); if (g.is === 'red') return 'red'; if (g.is === 'yellow') { if (across && front < 3) late = true; else if (front > c.v * c.v / (2 * 4.2)) return 'red' } }
    for (const s of t.stripes) if (s.s0 < 5 && this.busy(s, 1.7, front / Math.max(c.v, 2.5))) return 'people'
    const last = t.into.cars[t.into.cars.length - 1]; let need = c.frame.len + 1; for (const o of node.inside) if (o !== c && (o.lane === t.into ? false : o.lane.turn?.into === t.into || o.goes && o.next?.turn?.into === t.into)) need += o.frame.len + GAP; if (last && last.v < 2.5 && last.s - last.half < need) return 'room'; if (need + taken(t.into) > t.into.len) return 'room'
    for (const m of t.meets) {
      const W = m.with; for (const o of node.inside) { const s = o.lane === W ? o.s : o.goes && o.next === W ? o.s - o.lane.len : NaN; if (s - o.half < m.o1 + 0.2 && !(c.wait > 14 && o.v < 0.1 && o.id > c.id)) return 'others' }
      const o = W.turn!.from.cars[0]; if (!o || o.goes || o.next !== W || o.why === 'red' || o.why === 'room' || o.why === 'people') continue
      const left = W.turn!.from.len - o.s - o.half; if (node.lights ? !across || late || this.across(W.turn!) && (o.since > c.since || o.since === c.since && o.id > c.id) || Net.sign(W.turn!.from.arm!, this.time).is === 'red' : !this.first(o, c, left, front)) continue
      if ((left + m.o0) / Math.max(o.v, 3.5) < (front + m.s1 + c.frame.len) / clamp(c.v + 1.5, 3.5, 9) + 0.6) return 'others'
    } return ''
  }
  private across(t: Turn) { return t.way === -this.net.side || t.way === 2 }
  /** Where there are no lights: the wider road goes first, then whoever came first. */
  private first(o: Car, c: Car, left: number, front: number) { const a = o.lane.arm!, b = c.lane.arm!; if (Math.abs(a.half - b.half) > 0.8) return a.half > b.half; if (left > 14) return false; if (o.since !== c.since) return o.since < c.since; return left === front ? o.id < c.id : left < front }
  private go(c: Car, dt: number) {
    const was = c.v; c.v = Math.max(0, c.v + c.a * dt); let d = (was + c.v) / 2 * dt; if (c.v < 0.02 && c.a <= 0.05) { c.v = 0; d = 0 } c.s += d; c.gone += d
    if (c.s >= c.lane.len && c.next) {
      const from = c.lane; from.cars.splice(from.cars.indexOf(c), 1); c.s -= from.len; c.was = from; c.lane = c.next; const l = c.lane.cars; let i = l.length; while (i > 0 && l[i - 1].s < c.s) i--; l.splice(i, 0, c); c.since = Infinity; if (c.lane.turn) { c.next = c.lane.turn.into; c.past = undefined; c.aside = 0 } else this.choose(c)
    } else if (c.s > c.lane.len) { c.s = c.lane.len; c.v = 0 }
    if (c.goes && c.goes === c.was?.turn?.node && c.s > c.half + 0.6) this.leave(c)
    if (d) { const by = Math.min(1.7, 0.5 + c.v * 0.3) * dt; c.side += clamp(c.aside - c.side, -by, by); c.tail += (c.side - c.tail) * Math.min(1, d * 1.6 / c.frame.base) }
    c.x0 = c.x; c.y0 = c.y; c.z0 = c.z; c.yaw0 = c.yaw; if (d || c.fresh) this.stand(c)
  }
  /** Where its wheels are says where it is and how it is turned. */
  private stand(c: Car) {
    const b = c.frame.base / 2; this.along(c, b, c.side, p); this.along(c, -b, c.tail, q); c.x = (p.x + q.x) / 2; c.y = (p.y + q.y) / 2; c.z = (p.z + q.z) / 2; c.yaw = Math.atan2(p.x - q.x, p.z - q.z); if (c.fresh) { c.fresh = false; c.x0 = c.x; c.y0 = c.y; c.z0 = c.z; c.yaw0 = c.yaw }
    const w = p.dx * Math.cos(c.yaw) - p.dz * Math.sin(c.yaw); c.steer = clamp(-Math.asin(clamp(w, -1, 1)), -0.6, 0.6)
  }
  /** A place on its way so far ahead of its middle, or behind it. */
  private along(c: Car, d: number, side: number, out: At) { const s = c.s + d; if (s > c.lane.len && c.next) c.next.path.at(s - c.lane.len, out, side); else if (s < 0 && c.was) c.was.path.at(c.was.len + s, out, side); else c.lane.path.at(s, out, side) }
}
