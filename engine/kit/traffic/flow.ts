// Cars on the lanes of a net. They keep their distance, slow down for corners, stop at lights and for people, let others go first, queue, and drive round what stands there. Only sums, the same on every
// machine: whoever is near a player gets a body (near.ts), and what all of them look like is up to fleet.ts.
// A crossing is given to one after the other: whoever wants to go over asks for his way (may), and gets it only when nobody is on a way that meets it, when there is room behind it and nobody walks before it.
// So whoever is on a crossing never has to wait for another car there: nothing can lock up, and nobody touches.
import { clamp, type Rng } from '../../core/math'
import { here, Net, type At, type Lane, type Node, type Stop, type Stripes, type Turn, type Walk } from './net'

/** What a kind of car is to those who only count: metres long and wide, metres between its axles, metres per second at most, and how hard it pulls. */
export interface Frame { len: number; wide: number; base: number; top: number; pull: number }
/** What keeps a car: a light, no room behind the crossing, people, other cars, a thing on the road. */
export type Why = '' | 'red' | 'room' | 'people' | 'others' | 'thing'
/** Most that brakes do when all goes well, and when not; the gap that is left in a queue, and to something one may have to drive round; seconds behind whoever drives ahead. */
const EASE = 3.2, HARD = 8.5, GAP = 1.7, BERTH = 3.6, BEHIND = 1.05, /** Metres from which on a car counts as a long one. */ LONG = 6
/** Seconds after which a driver waves no more: whoever comes from the smaller road goes in turn, and people at the kerb let him go. */
const PATIENCE = 7
export class Car {
  /** Its number in this scene, the same on every machine. */ id = 0; /** @internal metres along its lane */ s = 0; /** Metres per second. */ v = 0; /** What its foot does: metres per second squared. */ a = 0; /** @internal */ lane!: Lane; /** @internal Where it goes on: a way round a corner, or the lane behind that. */ next?: Lane; /** @internal Where it came from. */ was?: Lane
  readonly half: number; /** Metres to the right of the middle of its lane, where it wants to be, and where its rear wheels are. */ side = 0; aside = 0; tail = 0; /** So far along its lane it stays there. */ till = 0
  /** Seconds it has stood because of others, and when it first asked for the crossing. */ wait = 0; since = Infinity; /** @internal The node it has set out to cross, and its way over it. */ goes?: Node; /** @internal */ way?: Lane; /** Why it stands. */ why: Why = ''
  /** -1 it says that it turns left, 1 right. */ blink = 0; /** Seconds for which it only wants to get away, and for which it keeps to the kerb for a siren. */ fear = 0; heed = 0; /** Its driver's way: 1 is average, more is quick. */ nerve: number; /** @internal Lanes it takes one after the other, instead of any. */ route?: Lane[]; /** It stays where it is: its driver gets out, or somebody holds the door. */ held = false; /** It has a siren: no light and no limit counts, and it takes the middle of the road. */ rush = false; /** @internal The vehicle that follows it: somebody drives by these sums (chauffeur.ts). */ led?: object
  x = 0; y = 0; z = 0; yaw = 0; /** How far its nose is down. */ pitch = 0; /** How far its front wheels are turned. */ steer = 0; /** Where it was one step ago. */ x0 = 0; y0 = 0; z0 = 0; yaw0 = 0; /** It has just been put somewhere. */ fresh = true
  /** Metres it has driven: wheels turn by it. */ gone = 0; /** When it last sounded its horn. */ honked = -9; /** Yours to use. */ data: Record<string, unknown> = {}
  constructor(/** Which kind of the fleet. */ readonly kind: number, readonly frame: Frame, nerve = 1) { this.half = frame.len / 2; this.nerve = nerve }
}
/** Follows somebody at a distance (gap) who goes slower by dv: what the foot should do. */
const follow = (v: number, top: number, gap: number, dv: number, pull: number, least = GAP) => { const want = least + Math.max(0, v * BEHIND + v * dv / (2 * Math.sqrt(pull * EASE))), k = v / top, q = want / Math.max(gap, 0.05); return pull * (1 - k * k * k * k - q * q) }
/** Metres of a lane that cars take up. */
const taken = (l: Lane) => { let n = 0; for (const c of l.cars) n += c.frame.len + GAP; return n }
/** How far a car is on its way across a node: below 0 before it, more than that is long behind it. */
export const along = (c: Car) => c.lane === c.way ? c.s : c.was === c.way ? c.way!.len + c.s : c.s - c.lane.len
const p = here(), q = here()

export class Flow {
  readonly cars: Car[] = []; private numbers = 0; time = 0; private tick = 0; private touched: Lane[] = []; /** What somebody should hear of: a horn, brakes. */ readonly news: { what: 'honk' | 'brakes'; car: Car }[] = []
  constructor(readonly net: Net, readonly rng: Rng) {}

  // ---- who is where ----
  /** Puts a car on a lane, if there is room for it. */
  put(car: Car, lane: Lane, s: number, v = lane.limit * 0.7): boolean {
    if (s < car.half + 0.3 || s > lane.len - car.half - 0.3) return false; const l = lane.cars; let i = 0; while (i < l.length && l[i].s > s) i++; const ahead = l[i - 1], behind = l[i]; if (ahead && ahead.s - ahead.half - s - car.half < GAP || behind && s - car.half - behind.s - behind.half < GAP + behind.v * 0.6) return false
    car.id ||= ++this.numbers; l.splice(i, 0, car); car.lane = lane; car.s = s; car.v = Math.min(v, ahead ? Math.max(0, (ahead.s - ahead.half - s - car.half) * 0.5) : v, Math.sqrt(Math.max(0, lane.len - s - car.half) * 4)); car.was = car.goes = car.way = undefined; car.since = Infinity; car.wait = car.side = car.aside = car.tail = car.till = car.fear = 0; car.why = ''; car.fresh = true; this.choose(car); this.cars.push(car); this.stand(car); return true
  }
  /** Takes it off the road. */
  drop(car: Car) { const i = this.cars.indexOf(car); if (i < 0) return; this.cars.splice(i, 1); const l = car.lane.cars, k = l.indexOf(car); if (k >= 0) l.splice(k, 1); this.leave(car) }
  private leave(car: Car) { const l = car.goes?.inside, i = l ? l.indexOf(car) : -1; if (i >= 0) l!.splice(i, 1); car.goes = car.way = undefined }
  /** Is a lane long and wide enough for it? A bus cannot turn into a narrow street. */ static fits(f: Frame, l: Lane) { return l.len > f.len + GAP * 2 && (f.len < LONG || !l.edge || l.edge.street.width - l.edge.street.park * 2 >= 8) }
  /** Which way next: along its route, or anywhere where it is not full and a car of its length fits. */
  private choose(car: Car) {
    const { lane, route } = car; if (route) { const i = route.indexOf(lane); if (i >= 0 && route[i + 1] && lane.on.includes(route[i + 1])) { car.next = route[i + 1]; return } if (i < 0 || !route[i + 1]) car.route = undefined }
    let sum = 0; const w = (l: Lane) => { const T = l.turn; if (!T) return 1; const { into } = T, fits = Flow.fits(car.frame, into) ? 1 : 1e-4; return (T.way === 0 ? 5 : T.way === 2 ? 0.02 : T.way === this.net.side ? 2.4 : 1.5 /* rather not across the others */) * fits * Math.max(0.02, 1 - taken(into) / into.len) ** 2 }
    for (const l of lane.on) sum += w(l); let k = this.rng.next() * sum; for (const l of lane.on) if ((k -= w(l)) <= 0) { car.next = l; return } car.next = lane.on[lane.on.length - 1]
  }
  /** Something is in the way there, in this step. x, z: its middle; wide: half its width; vx, vz its speed. long, yaw: half its length and the way it looks, if it is no round thing. */
  block(who: unknown, x: number, y: number, z: number, wide: number, vx: number, vz: number, long = wide, yaw = NaN) {
    for (const l of this.net.near(x, z, Math.max(wide, long) + 2)) { const n = l.path.near(x, z), o = l.path.at(n.s, p), k = long === wide ? 1 : Math.abs(Math.sin(yaw) * o.dx + Math.cos(yaw) * o.dz), m = Math.sqrt(Math.max(0, 1 - k * k)), half = k * long + m * wide, r = k * wide + m * long; if (Math.abs(n.side) > r + 1.5 || Math.abs(o.y - y) > 2.2 || (n.s <= 0 || n.s >= l.len) && Math.abs((x - o.x) * o.dx + (z - o.z) * o.dz) > half) continue; this.stop(l, { s: n.s, side: n.side, half, wide: r, v: vx * o.dx + vz * o.dz, who }) }
  }
  private stop(l: Lane, s: Stop) { if (!l.stops.length) this.touched.push(l); l.stops.push(s) }
  /** A siren comes: whoever drives there keeps to the kerb and lets it pass. */
  siren(x: number, z: number, r: number, but?: Car) { for (const c of this.cars) if (c !== but && (c.x - x) ** 2 + (c.z - z) ** 2 < r * r) c.heed = 1.5 }

  // ---- one step ----
  step(dt: number) {
    this.time += dt; this.tick++; const { cars } = this; for (const c of cars) if (Math.abs(c.side) > 1.1 && !c.rush /* for a siren they have made room */) this.strays(c)
    for (const c of cars) this.think(c, dt); for (const c of cars) this.go(c, dt); for (const l of this.touched) l.stops.length = 0; this.touched.length = 0
  }
  /** Whoever swings out is in the way on the lane beside his own as well. */
  private strays(c: Car) {
    const L = c.lane, m = this.net.side, inner = c.side * m < 0; if (L.turn) return; const B = inner ? m > 0 ? L.left : L.right : m > 0 ? L.right : L.left; if (B) { this.stop(B, { s: c.s * B.len / L.len, side: c.side - (inner ? -1 : 1) * m * Math.abs(B.off - L.off), half: c.half, wide: c.frame.wide / 2, v: c.v, who: c }); return }
    if (inner && L.back) this.stop(L.back, { s: L.back.len - c.s * L.back.len / L.len, side: -c.side - (L.off + L.back.off) * m, half: c.half, wide: c.frame.wide / 2, v: -c.v, who: c })
  }
  private think(c: Car, dt: number) {
    const { lane, v, frame: K } = c, scared = c.fear > 0 || c.rush, out = Math.abs(c.side) > 1, far = 14 + v * 3.2, pull = K.pull * (scared ? 1.5 : 1), front = lane.len - c.s - c.half, n = c.next, T = n?.turn, into = T?.into
    const bend = lane.pace ? lane.pace[Math.min(lane.pace.length - 1, Math.max(0, Math.floor((c.s + c.half * 0.5) / 3)))] : Infinity, top = Math.max(1, Math.min(K.top, bend * (scared ? 1.2 : 1), lane.limit * c.nerve * (c.rush ? lane.turn ? 1.35 : 2.2 : scared && !lane.turn ? 1.5 : 1)) * (out && !c.rush ? 0.45 : 1) * (c.heed > 0 && !c.rush && !lane.turn && c.s > c.half + 5 ? 0.25 : 1))
    let a = follow(v, top, 1e6, 0, pull), why = '' as Why, thing: Stop | undefined; const less = (x: number, w: Why) => { if (x < a) { a = x; why = w } }
    // Whoever drives ahead: on this lane, on the way over the crossing, on the lane behind it.
    const l = lane.cars, i = l.indexOf(c), leads = i === 0 || c.rush || !!l[i - 1].goes; let gap = Infinity, lead: Car | undefined; const behind = (o: Car | undefined, off: number) => { if (!o || c.rush && Math.abs(o.side - c.aside) > (o.frame.wide + K.wide) / 2 + 0.2 && !o.lane.turn) return; const g = off + o.s - o.half - c.s - c.half; if (g < gap) { gap = g; lead = o } }
    if (i > 0) { if (c.rush) for (let k = i - 1; k >= 0 && !lead; k--) behind(l[k], 0); else behind(l[i - 1], 0) } else if (n && front < far) { behind(n.cars[n.cars.length - 1], lane.len); if (into && !lead) behind(into.cars[into.cars.length - 1], lane.len + n.len) }
    if (T) { if (front < far) for (const f of T.forks) for (const o of f.with.cars) if (o.s - o.half < f.o1) behind(o, lane.len) } else if (lane.turn) for (const f of lane.turn.forks) for (const o of f.with.cars) if (o.s > c.s && o.s - o.half < f.o1) behind(o, 0)
    if (lead && gap < far) less(follow(v, top, gap, v - lead.v, pull), lead.why === 'thing' || lead.why === 'people' ? lead.why : 'others')
    // What stands or walks there. Past it is whoever has already swung out so far that it does not touch it.
    const see = (L: Lane, off: number) => { for (const s of L.stops) { if (s.who === c || s.who === c.led) continue; const g = off + s.s - s.half - c.s - c.half; if (g < -s.half * 2 - c.half * 2 || g > far) continue; const gapTo = (side: number) => Math.abs(s.side - side) - s.wide - K.wide / 2; if (gapTo(L === lane ? c.aside : 0) > 0.2 && (g > 0 || gapTo(L === lane ? c.side : 0) > 0)) continue; const car = s.v > 1; less(follow(v, top, Math.max(0.05, g), v - s.v, pull, car ? GAP : BERTH), 'thing'); if (why === 'thing' && (!thing || g < off + thing.s - thing.half - c.s - c.half)) thing = L === lane ? s : undefined } }
    if (lane.stops.length) see(lane, 0); if (n?.stops.length && front < far) see(n, lane.len); if (into?.stops.length && front + n!.len < far) see(into, lane.len + n!.len)
    // The corner, and whoever comes first there.
    if (n && front < far + 6) {
      const slow = T ? n.limit * Math.min(1.1, c.nerve) * (c.rush ? 1.5 : scared ? 1.3 : 1) : Infinity; if (v > slow) { const need = (v * v - slow * slow) / (2 * Math.max(0.5, front + c.half)); if (need > 1.5) less(-need, why) }
      if (T && c.rush && front < 32) for (const s of T.stripes) s.walk.hold = this.time + 1.5 // people let a siren pass
      if (T && !c.goes) {
        const asks = leads && front < 2 + v * 0.35 + v * v / (2 * EASE); if (asks && c.since === Infinity) c.since = this.time; const no = asks && !c.held ? this.may(c, n, T, front, scared) : ''
        if (no === 'room' && c.wait > 3 && !c.route && (this.tick + c.id) % 60 === 0) this.choose(c) /* another way will do */; if (no) { less(follow(v, top, Math.max(0.03, front + 0.2), v, pull, 0.5), no); if (no === 'people' && c.wait > PATIENCE && front < 2) for (const s of T.stripes) if (this.busy(s, 1.7, 0, 3, 0)) s.walk.hold = this.time + 3 } else if (asks && !c.held) { c.goes = T.node; c.way = n; T.node.inside.push(c) }
      }
    }
    // People on the crossings of the way that is his.
    const W = lane.turn ? lane : c.goes && T ? n : undefined; if (W) for (const s of W.turn!.stripes) { const g = s.s0 - 0.4 - (W === lane ? c.s : c.s - lane.len) - c.half; if (g > -0.7 && g < far && this.busy(s, W.turn!.way ? 2.1 : 1.7, g, v, K.len)) { less(follow(v, top, Math.max(0.05, g), v, pull, 0.4), 'people'); if (c.wait > PATIENCE) s.walk.hold = this.time + 3 } }
    const was = c.a; c.a = c.held ? v > 0 ? -5 : 0 : clamp(a, -HARD, pull); if (c.a < -6.5 && was >= -6.5 && v > 5) this.news.push({ what: 'brakes', car: c })
    c.why = v < 0.6 ? why : ''; if (c.why && c.why !== 'red') c.wait += dt; else if (v > 1.5) c.wait = 0; if (c.fear > 0) c.fear -= dt; if (c.heed > 0) c.heed -= dt
    // Whoever has stood behind something for a while drives round it, and back when it lies behind him.
    if (c.till && c.s - c.half > c.till) c.aside = c.till = 0; else if (c.rush && !c.till) c.aside = -this.net.side * (lane.turn ? 1 : lane.off - 0.15); else if (c.heed > 0 && !c.till && !lane.turn) c.aside = this.net.side * Math.max(0, (lane.edge!.street.width / 2 - lane.edge!.street.park - lane.off) - K.wide / 2 - 0.15); else if (!c.till && !lane.turn) c.aside = 0
    if (thing && !c.till && !lane.turn && v < 1.5 && Math.abs(thing.v) < 0.8 && c.wait > 1.4 + (c.id % 7) * 0.3) this.round(c, thing)
    if (c.why === 'thing' && c.wait > 2.4 + (c.id % 5) * 0.6 && c.honked < this.time - 4 - (c.id % 3)) { c.honked = this.time; this.news.push({ what: 'honk', car: c }) }
    c.blink = c.till ? c.aside < 0 ? -1 : 1 : lane.turn ? Math.abs(lane.turn.way) === 1 ? lane.turn.way : 0 : T && front < 34 && Math.abs(T.way) === 1 ? T.way : 0
  }
  /** Room to drive past something, and past what stands beside or right behind it: in his own lane, on the one beside it, or on that of those who come, if it is free. */
  private round(c: Car, t: Stop) {
    const m = this.net.side, { lane } = c, w = c.frame.wide / 2 + 0.5; let lo = Infinity, hi = -Infinity, end = t.s + t.half; for (let again = true; again;) { again = false; for (const s of lane.stops) if (s.who !== c && s.s - s.half < end + 9 && s.s + s.half > c.s && Math.abs(s.side) < 2.4 + s.wide) { lo = Math.min(lo, s.side - s.wide); hi = Math.max(hi, s.side + s.wide); if (s.s + s.half > end + 0.01) { end = s.s + s.half; again = true } } }
    const inner = m > 0 ? lo - w : hi + w, outer = m > 0 ? hi + w : lo - w, own = lane.edge!.street.width / 2 - lane.edge!.street.park, kerb = own - lane.off - c.frame.wide / 2, room = lane.off + own - c.frame.wide / 2
    if (outer * m <= kerb) { c.aside = outer; c.till = end; return } if (-inner * m > room || lane.len - end < 7) return
    const beside = m > 0 ? lane.left : lane.right, reach = -inner * m + c.frame.wide / 2, half = own / (lane.edge!.lanes.length / 2) / 2; if (reach > half) { // over the line
      const B = beside ?? lane.back; if (!B) return; const k = B.len / lane.len, on = beside ? c.s * k : B.len - c.s * k, to = beside ? end * k : B.len - end * k, a = Math.min(on, to) - 9, b = Math.max(on, to) + (beside ? 6 : 3)
      for (const o of B.cars) if (beside ? o.s + o.half > a - o.v * 2 && o.s - o.half < b : o.s - o.half < b && o.s + o.half > a - 5 - o.v * 5) return; for (const s of B.stops) if (s.who !== t.who && s.who !== c && s.s + s.half > a && s.s - s.half < b) return; if (!beside && a < 12) for (const o of B.from) if (o.cars.length) return
    } c.aside = inner; c.till = end
  }
  /** Is somebody on a crossing in the way, or will he be before one is over it? near: metres to either side; gap: metres to it, at so many metres per second, with a car so long. */
  private busy(s: Stripes, near: number, gap: number, v: number, len: number) {
    const L = Math.max(0, gap) + s.s1 - s.s0 + len, soon = Math.min(4, (Math.sqrt(v * v + 3 * L) - v) / 1.5); for (const w of s.walk.on) { const d = s.u - w.s; if (Math.abs(d) < near) return true; if (d * w.dir > 0 && Math.abs(d) < near + Math.max(w.v, 1.2) * soon) return true } return false
  }
  /** What keeps a car from setting out across a node, or nothing. */
  private may(c: Car, W: Lane, t: Turn, front: number, scared: boolean): Why {
    const { node, into } = t, arm = c.lane.arm!; let late = false; const chased = c.heed > 0 && !c.rush && c.lane.cars.some((o) => o.rush && o.s < c.s); if (c.heed > 0 && !c.rush && !chased) return 'others' /* whoever hears a siren waits, but not before its nose */; scared ||= chased; if (node.lights && !scared) { const g = Net.sign(arm, this.time); if (g.is === 'red') return 'red'; if (g.is === 'yellow') { late = front < 3 && c.wait > 1 && t.way === -this.net.side; if (!late && front > c.v * c.v / 8.4) return 'red' } }
    for (const s of W.stops) if (Math.abs(s.side) < s.wide + c.frame.wide / 2 + 0.2) return 'thing'
    // Behind the crossing there has to be room for all who have been let go.
    let need = c.rush ? 0 : c.frame.len + GAP; if (need) for (const o of node.inside) if (o.lane !== into && o.way!.turn!.into === into) need += o.frame.len + GAP; const last = into.cars[into.cars.length - 1]; if (need) if (last ? last.s - last.half + Math.max(0, last.v - 1.5) < need : into.len < need && need > c.frame.len + GAP + 0.1) return 'room'; if (need) for (const s of into.stops) if (s.s - s.half < need && Math.abs(s.side) < s.wide + 1.2) return 'room'
    const [first, then] = t.stripes[1]?.s0 < t.stripes[0]?.s0 ? [t.stripes[1], t.stripes[0]] : t.stripes; if (first && this.busy(first, 1.7, front, c.v, c.frame.len) || then && then.s0 - first.s1 < c.frame.len + 0.6 /* else it would stand on the first */ && this.busy(then, 1.7, front + then.s0, Math.max(c.v, 2), c.frame.len)) return 'people'
    for (const o of node.inside) if (o !== c) for (const m of c.frame.len > LONG || o.frame.len > LONG ? t.sweeps : t.meets) if (o.way === m.with && along(o) - o.half < m.o1 + 0.3) return 'others'
    // Who goes first? Whoever is let go in front of others has to be over before they come.
    for (const m of t.meets) for (const o of m.with.turn!.from.cars) {
      if (o.goes) continue; if (o.next !== m.with) break; const left = m.with.turn!.from.len - o.s - o.half; if (left > 40 || o.why === 'red' || o.why === 'room' || o.why === 'people' || o.why === 'thing' || o.held || c.rush || !this.first(o, m.with.turn!, c, t, late)) break
      if ((left + m.o0) / Math.max(o.v, 3.5) < (front + m.s1 + c.frame.len) / clamp(c.v + 1.5, 3.5, 9) + 0.6) return 'others'; break
    } return ''
  }
  /** Whoever turns off across the others lets them go, until the light changes; where there is none the wider road goes first, then whoever came first. */
  private first(o: Car, T: Turn, c: Car, t: Turn, late: boolean) {
    const { side } = this.net, over = (x: Turn) => x.way === -side || x.way === 2; if (t.node.lights) { if (Net.sign(T.from.arm!, this.time).is !== 'green') return false; return over(t) !== over(T) ? over(t) && !late && c.wait < 12 : o.since < c.since || o.since === c.since && o.id < c.id }
    const a = t.from.arm!, b = T.from.arm!, by = b.half - a.half; if (Math.abs(by) > 0.8 && (by > 0 ? c : o).wait < PATIENCE) return by > 0; return o.since < c.since || o.since === c.since && o.id < c.id
  }
  private go(c: Car, dt: number) {
    const was = c.v; c.v = Math.max(0, c.v + c.a * dt); let d = (was + c.v) / 2 * dt; if (c.v < 0.02 && c.a <= 0.05) { c.v = 0; d = 0 } c.s += d; c.gone += d
    if (c.s >= c.lane.len && c.next) {
      const from = c.lane; from.cars.splice(from.cars.indexOf(c), 1); c.s -= from.len; c.was = from; c.lane = c.next; const l = c.lane.cars; let i = l.length; while (i > 0 && l[i - 1].s < c.s) i--; l.splice(i, 0, c); c.since = Infinity; c.aside = c.till = 0; if (c.lane.turn) c.next = c.lane.turn.into; else this.choose(c)
    } else if (c.s > c.lane.len) { c.s = c.lane.len; c.v = 0 }
    if (c.goes && c.goes === c.was?.turn?.node && c.s > c.half + 0.6) this.leave(c)
    const creep = c.heed > 0 && Math.abs(c.aside - c.side) > 0.02 ? 0.45 * dt : 0 /* also whoever stands in a queue makes room for a siren */; if (d || creep) { const by = Math.max(creep, d * (c.v < 3 ? 0.75 : 0.75 * 3 / c.v)); c.side += clamp(c.aside - c.side, -by, by); c.tail += creep > d ? clamp(c.side - c.tail, -creep, creep) : (c.side - c.tail) * Math.min(1, d * 1.6 / c.frame.base) }
    c.x0 = c.x; c.y0 = c.y; c.z0 = c.z; c.yaw0 = c.yaw; if (d || creep || c.fresh) this.stand(c)
  }
  /** Where its way leads, so many metres on. */ ahead(c: Car, d: number, out: At) { this.on(c, d, c.aside, out); return out }
  /** Where its wheels are says where it is and how it is turned. */
  private stand(c: Car) {
    const b = c.frame.base / 2; this.on(c, b, c.side, p); this.on(c, -b, c.tail, q); c.x = (p.x + q.x) / 2; c.y = (p.y + q.y) / 2; c.z = (p.z + q.z) / 2; c.yaw = Math.atan2(p.x - q.x, p.z - q.z); c.pitch = Math.atan2(q.y - p.y, c.frame.base); if (c.fresh) { c.fresh = false; c.x0 = c.x; c.y0 = c.y; c.z0 = c.z; c.yaw0 = c.yaw }
    const w = p.dx * Math.cos(c.yaw) - p.dz * Math.sin(c.yaw); c.steer = clamp(-Math.asin(clamp(w, -1, 1)), -0.6, 0.6)
  }
  /** A place on its way so far ahead of its middle, or behind it. */
  private on(c: Car, d: number, side: number, out: At) { const s = c.s + d; if (s > c.lane.len && c.next) c.next.path.at(s - c.lane.len, out, side); else if (s < 0 && c.was) c.was.path.at(c.was.len + s, out, side); else c.lane.path.at(s, out, side) }
}
export type { Walk }
