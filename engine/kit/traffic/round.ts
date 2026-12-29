// A way round whatever stands on the road: in one's own lane, on the one beside it, on that of those who come, or over a whole crossing; and where nobody gets through, back where one came from. All of it is
// driven in thought first, step by step as Flow.go will drive it: the car has to stay on the road, clear of all that stands there and of whoever else needs the place.
import { clamp } from '../../core/math'
import type { Car, Flow } from './flow'
import { here, Net, type Lane } from './net'

/** Metres aside for each metre on while it goes slowly, and how slowly that is. */
export const SLOPE = 0.75, SLOW = 2.9
/** Metres between two looks; between a car and what it passes; aside at most. */
const STEP = 0.4, CLEAR = 0.3, MOST = 9
/** So many metres before something that is so far aside and so wide a car has to begin to get past either side of it. */
export const berth = (side: number, wide: number, own: number) => (Math.abs(side) + wide + own / 2 + CLEAR) / SLOPE + 0.6
/** How far aside a car goes, for how many metres, and over which way across the crossing. */
export interface Round { aside: number; on: number; way?: Lane; /** Where on that way it is already. */ at?: { s: number; side: number; tail: number } }
/** A lane on its way, and how many metres before it that begins. */
interface Leg { L: Lane; from: number }
/** Something that stands there: metres to its middle, how far aside it is, half its length and width; close: so near the car is to it already. */
interface Thing { at: number; side: number; half: number; wide: number; close: number }
const p = here()

/** All that stands on its way or beside it, also who is parked on either side of the road. */
function standing(c: Car, legs: Leg[], net: Net): Thing[] {
  const all: Thing[] = [], w = c.frame.wide / 2, add = (at: number, side: number, half: number, wide: number) => { if (at + half > -c.half - 0.2) all.push({ at, side, half, wide, close: Math.abs(at) < half + c.half + 0.2 ? Math.abs(side - (at > 0 ? c.side : c.tail)) - wide - w : Infinity }) }
  for (const { L, from } of legs) {
    for (const s of L.stops) if (s.who !== c && s.who !== c.led) add(from + s.s, s.side, s.half, s.wide); for (const s of L.kerb) add(from + s.s, s.side, s.half, s.wide)
    const B = L.back; if (B) for (const s of B.kerb) add(from + (B.len - s.s) * L.len / B.len, -s.side - (L.off + B.off) * net.side, s.half, s.wide)
  } return all.sort((a, b) => a.at - a.half - b.at + b.half)
}
/** Metres to the end of what bars the way straight on: whatever stands close behind the first thing belongs to it. */
function barred(c: Car, all: Thing[]): number { let end = -Infinity; const w = c.frame.wide / 2 + 0.2; for (const t of all) if (Math.abs(t.side) < t.wide + w && (end === -Infinity || t.at - t.half < end + c.frame.len + 2)) end = Math.max(end, t.at + t.half); return end }
/** Past either side of each thing, the shortest way first. */
function asides(c: Car, all: Thing[], end: number): number[] { const l: number[] = []; for (const t of all) if (t.at - t.half < end + 1) for (const m of [-1, 1]) { const a = t.side + m * (t.wide + c.frame.wide / 2 + CLEAR); if (Math.abs(a) < MOST) l.push(a) } return l.sort((a, b) => Math.abs(a) - Math.abs(b)) }

/** Is there road under an axle so many metres ahead and so far aside, w metres to either side of it? */
function paved(net: Net, legs: Leg[], ahead: number, side: number, w: number): boolean {
  let k = legs.length - 1; while (k > 0 && legs[k].from > ahead) k--; const { L, from } = legs[k], s = ahead - from; if (s < 0) return true
  if (!L.turn) { const x = L.off + side * net.side, own = L.edge!.street.width / 2 - w + 0.1; return x < own && x > -own }
  const { node } = L.turn; L.path.at(s, p, side); const x = p.x - node.x, z = p.z - node.z; return node.arms.some((a) => { const u = Math.sin(a.a), v = Math.cos(a.a); return x * u + z * v > -0.5 && Math.abs(x * v - z * u) < a.half - w + 0.1 })
}
/** Drives it in thought: aside, and back after so many metres. */
function drive(net: Net, c: Car, aside: number, on: number, all: Thing[], legs: Leg[], start = 0): boolean {
  const { wide, base } = c.frame, w = wide / 2, far = on + Math.abs(aside) / SLOPE + 4; let { side, tail } = c; for (let u = start; u < far; u += STEP) {
    if (!paved(net, legs, u + base / 2, side, w) || !paved(net, legs, u - base / 2, tail, w)) return false; if (u > on && Math.abs(side) < 0.25) return true
    for (const t of all) { const d = t.at - u; if (Math.abs(d) < t.half + c.half + 0.1 && Math.abs(t.side - (d > 0 ? side : tail)) - t.wide - w < Math.min(CLEAR / 2, t.close)) return false }
    side += clamp((u < on ? aside : 0) - side, -SLOPE * STEP, SLOPE * STEP); tail += (side - tail) * Math.min(1, STEP * 1.6 / base)
  } return true
}
/** Does nobody else need what it takes of the other lanes of these roads meanwhile? */
function free(net: Net, c: Car, legs: Leg[], on: number, aside: number): boolean {
  for (const { L, from } of legs) if (L.edge) for (const o of L.edge.lanes) {
    if (o === L) continue; const along = o.arm === L.arm, mid = (along ? o.off - L.off : -o.off - L.off) * net.side, wide = c.frame.wide / 2 + 1.1; if (aside * mid < 0 || Math.abs(aside) < Math.abs(mid) - wide) continue
    const s0 = Math.max(0, -c.half - from), s1 = Math.min(L.len, on + Math.min(Math.abs(aside), Math.abs(aside) - Math.abs(mid) + wide) / SLOPE + c.half + 0.3 - from); if (s1 <= s0) continue // from where to where it is in the way there
    const k = o.len / L.len, a = along ? s0 * k - 5 : o.len - s1 * k - 3, b = along ? s1 * k + 5 : o.len - s0 * k + 2; for (const q of o.cars) if (q !== c && q.s - q.half < b && q.s + q.half > a - q.v * (along ? 2 : 5)) return false; if (!along && a < 5) for (const f of o.from) for (const q of f.cars) if (q !== c) return false
  } return true
}
/** Is there room for it on a lane behind so many metres? */
const room = (c: Car, L: Lane, metres: number) => { const need = metres + c.frame.len + 3, last = L.cars[L.cars.length - 1]; return last ? last.s - last.half + Math.max(0, last.v - 1.5) > need : L.len > need }

/** Does what stands on a road leave no way through it for anybody? */
export function barricaded(net: Net, L: Lane): boolean {
  if (!L.stops.some((s) => Math.abs(s.v) < 0.5 && !(s.who as Partial<Car>)?.lane)) return false; const c = { frame: { len: 4.9, wide: 1.96, base: 2.87 }, half: 2.45, side: 0, tail: 0 } as Car, legs = [{ L, from: 0 }], all = standing(c, legs, net), end = barred(c, all)
  return end > -Infinity && !asides(c, all, end).some((a) => drive(net, c, a, end + c.half + 0.3, all, legs, -8))
}
/** A car on a crossing as if it had meant to turn into another road all along: where on that way it is, seen from both of its axles. */
function onto(c: Car, W: Lane): Pose | undefined {
  const b = c.frame.base / 2, x = Math.sin(c.yaw) * b, z = Math.cos(c.yaw) * b, u = W.path.near(c.x + x, c.z + z), v = W.path.near(c.x - x, c.z - z); if (u.s <= v.s || Math.abs(u.side) > 3 || Math.abs(v.side) > 3) return
  const s = clamp((u.s + v.s) / 2, 0.1, W.len - 0.1); W.path.at(s, p); return p.dx * x + p.dz * z > b * 0.7 ? { s, side: u.side, tail: v.side } : undefined
}
interface Pose { s: number; side: number; tail: number }

/** A way round what bars the lane of a car that has waited long enough, if there is one just now; null if nobody gets through there. first: nobody stands between it and the crossing. */
export function wayRound(flow: Flow, c: Car, first: boolean): Round | undefined | null {
  const { net } = flow, { lane } = c, front = lane.len - c.s; let hope = false
  const find = (c: Car, legs: Leg[], all: Thing[], end: number, straight = false): Round | undefined => {
    const on = end + c.half + 0.3, last = legs[legs.length - 1], fits = legs.length === 1 || room(c, last.L, Math.max(0, end - last.from))
    for (const aside of straight ? [0, ...asides(c, all, end)] : asides(c, all, end)) { if (legs.length === 1 && on + Math.abs(aside) / SLOPE + 1 > front - 1) return; if (!drive(net, c, aside, on, all, legs)) continue; hope = true; if (fits && free(net, c, legs, on, aside)) return { aside, on } }
  }
  if (lane.turn) { // it stands on a crossing already, and may turn into another road than it meant to
    for (const W of [lane, ...lane.turn.from.on]) {
      const at: Pose | undefined = W === lane ? c : onto(c, W); if (!at || !W.turn || W.turn.into.shut > flow.time) continue; const as = W === lane ? c : { ...c, s: at.s, side: at.side, tail: at.tail } as Car, legs = [{ L: W, from: -at.s }, { L: W.turn.into, from: W.len - at.s }], all = standing(as, legs, net), r = find(as, legs, all, Math.max(barred(as, all), 0), true); if (r) return W === lane ? r : { ...r, way: W, at }
      if (c.wait < 4 || c.frame.len > 6) break
    } return hope ? undefined : null
  }
  const own = [{ L: lane, from: -c.s }], all = standing(c, own, net), end = barred(c, all); if (end > -Infinity) { const r = find(c, own, all, end), o = lane.cars[lane.cars.indexOf(c) - 1]; if (r) return o && o.v < 1.5 && o.s - o.half - c.s < r.on + Math.abs(r.aside) / SLOPE + c.half + 2.7 ? undefined : r; if (hope) return }
  // Over the crossing, which has to be its own meanwhile. Whoever stands before a light may only be waiting there.
  if (end > -Infinity && end < front - 11) return null; if (!first || !lane.arm) return; const { node } = lane.arm; if (node.lights && !c.rush && c.fear <= 0) { const g = Net.sign(lane.arm, flow.time); if (g.is !== 'green' || g.left < 1 || end > -Infinity && g.left > node.lights.green - 2.5) return }
  const others = c.frame.len > 6 || c.route && c.wait < 15 ? [] : lane.on.filter((x) => x !== c.next && x.turn?.way !== 2); for (const W of [c.next!, ...others]) {
    if (!W?.turn || W.turn.into.shut > flow.time && !c.rush) continue; const legs = [...own, { L: W, from: front }, { L: W.turn.into, from: front + W.len }], all = standing(c, legs, net), r = find(c, legs, all, Math.max(barred(c, all), front - c.half), true); if (!r) continue
    // There is one. Whoever is on the crossing goes first, and nobody else sets out.
    if (node.asks && node.asks !== c && node.until > flow.time) return; node.asks = c; node.until = flow.time + 0.8; const { stripes } = W.turn; for (const s of stripes) s.walk.hold = flow.time + 1.5; return node.inside.some((o) => o !== c) || stripes.some((s) => s.walk.on.length) ? undefined : { ...r, way: W }
  } return hope ? undefined : null
}
/** Is there room behind it to back away a little? */
export const roomBehind = (c: Car, behind: number) => behind > 1.2 && c.lane.stops.every((s) => s.who === c || s.who === c.led || s.s - s.half > c.s || s.s + s.half < c.s - c.half - 1.2 || Math.abs(s.side - c.tail) > s.wide + c.frame.wide / 2 + 0.1)

/** Metres per second at which it turns round, how tightly, and how many metres it needs for that before its middle. */
const TURNS = 1.7, TIGHT = 3.6; export const REACH = 5.4
/** Turning round where the road is barred, in three moves: across, back, and off on the other side. */
export class About {
  private t = 0; private readonly a: number; private readonly ends: [number, number, number]; private readonly x: number; private readonly z: number; private readonly yaw: number; private readonly m: number; readonly s: number
  constructor(readonly c: Car, readonly into: Lane, side: 1 | -1) {
    const wide = c.lane.off + into.off + c.side * side, a = this.a = Math.acos(clamp((2 - wide / TIGHT) / 4, 0, 1)); this.x = c.x; this.z = c.z; this.yaw = c.yaw; this.m = side; this.s = into.len - c.s * into.len / c.lane.len; const one = TIGHT * a / TURNS, two = TIGHT * (Math.PI - 2 * a) / TURNS; this.ends = [one, one + 0.3 + two, one * 2 + 0.6 + two]
  }
  /** One step of it. true: it is done. */
  step(dt: number): boolean {
    const { c, a, ends: [A, B, C], m } = this, R = TIGHT, t = this.t += dt, one = Math.min(t, A) * TURNS / R, two = clamp(t - A - 0.3, 0, B - A - 0.3) * TURNS / R, three = clamp(t - B - 0.3, 0, C - B - 0.3) * TURNS / R, turned = one + two + three, b = Math.PI - a
    let on = R * Math.sin(one), left = R * (1 - Math.cos(one)); if (two) { on -= R * (Math.sin(a + two) - Math.sin(a)); left -= R * (Math.cos(a) - Math.cos(a + two)) } if (three) { on -= R * (Math.sin(b) - Math.sin(b + three)); left += R * (Math.cos(b) - Math.cos(b + three)) }
    const s = Math.sin(this.yaw), k = Math.cos(this.yaw); c.x0 = c.x; c.z0 = c.z; c.yaw0 = c.yaw; c.x = this.x + s * on + k * left * m; c.z = this.z + k * on - s * left * m; c.yaw = this.yaw + turned * m; c.v = t < A || t > B + 0.3 ? TURNS : t > A + 0.3 && t < B ? -TURNS : 0; c.a = 0; c.gone += c.v * dt; c.steer = c.v < 0 ? 0.55 * m : -0.55 * m; return t >= C
  }
}
/** Is there room to turn round just here, and does nobody come? */
export function about(flow: Flow, c: Car): About | undefined {
  const { lane } = c, B = lane.back, { net } = flow; if (!B || c.frame.len > 6 || c.s < c.half + 1 || lane.len - c.s < REACH || Math.abs(c.side) > 0.6) return; const A = new About(c, B, net.side); if (A.s < c.half + 1 || A.s > B.len - c.half - 1) return
  const o = lane.cars[lane.cars.indexOf(c) - 1]; if (o && o.s - o.half - c.s < REACH) return; for (const q of B.cars) if (q.s - q.half < A.s + c.half + 1.5 && q.s + q.half > A.s - c.half - 6 - q.v * 5) return; if (A.s < 14) for (const f of B.from) if (f.cars.length) return
  const w = lane.off + B.off + 3.5; for (const t of standing(c, [{ L: lane, from: -c.s }], net)) if (t.at - t.half < REACH && t.at + t.half > -c.half && t.side * net.side - t.wide < 1.8 && t.side * net.side + t.wide > -w + 1.65) return; return A
}
