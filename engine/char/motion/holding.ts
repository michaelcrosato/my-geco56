// What all moves share that hold on to something: he goes with it, also when it turns; hands and feet are on it; he goes along it by the
// stick, round the corners that leave him and those that he runs into, and a stick that is held goes on to mean the same round every one.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { angleTo, clamp } from '../../core/math'
import { STEP } from '../../core/time'
import type { Body } from './body'
import { gripOn } from './knobs'
import type { Palm, Rungs, Side, V3 } from './move'

const _a = new Vector3(), _b = new Vector3(), _n = new Vector3(), _p = new Vector3(), UP = { x: 0, y: 1, z: 0 }; let _host: Entity | undefined

/** Where somebody is on the walls that he goes along. Body has the rest: out of the wall (out), what it belongs to (host), and how high its edge is (brim). */
export class Grasp {
  /** The corner that he goes round: its edge, out of the face he comes from and out of the one he goes to, how far round that is, in radians, and how much of it he has done. 0 radians: he is on none. */
  readonly edge = new Vector3(); readonly from = new Vector3(); readonly to = new Vector3(); all = 0; done = 0
  /** Out of the wall where his hands took it: round a tower it turns away from that by and by. */ readonly face = new Vector3()
  /** The side on which that corner is, and which hand goes ahead round it: 0 his left, 1 his right. */ lead: Side = 0
  /** Which way along the wall the stick has meant since he came to a corner (1: to his right), and where it pointed then. */ way = 0; x = 0; z = 0
  /** Seconds until the hand and the foot that were behind come after onto the new face. */ swap = 0
  /** Metres he has gone along this face since his hands took it, to his right above 0; and how far he may go on to either side, as far as he knows. */ s = 0
  /** Metres that he still comes in from the very end of an edge that he has caught there, to his right above 0. */ comes = 0
  /** What his hands and feet are on. Nothing: the move has to find that on the face that is new to him, which begins at edge, or goes on there if the wall is only bent. */ hands?: Rungs; feet?: Rungs; bent = false
  /** The same before the corner. */ hands0?: Rungs; feet0?: Rungs; host0?: Entity; s0 = 0
  /** What the stick goes on to mean as he held it when he came here, 1 up, -1 down, 0 nothing; undefined: he has let it go since, or turned it. And where it pointed. */ meant?: number; px = 0; pz = 0
  /** What the stick asks for now: up or down, along the wall (1: to his right), and into it by its left or right alone: see asks(). */ lift = 0; side = 0; into = 0
  /** The way along the wall that a stick held to the left or right has meant since it was pushed there, and to which side that was. */ goes = 0; goesBy = 0
  /** What he lacked to his place when he took hold, how much faster than that place he was, and how quickly both go. */ readonly off = new Vector3(); readonly speed = new Vector3(); quick = 0; fresh = false
  clear() { this.meant = undefined; this.goes = this.lift = this.side = this.into = 0; this.all = this.done = this.way = this.swap = this.s = this.comes = 0; this.bent = true; this.hands = this.feet = this.hands0 = this.feet0 = this.host0 = undefined }
}

// ---- things that move ----
/** He goes with what he holds on to, also when that turns: his place, the way he looks, the edge he hangs on or goes over (brim). False when it is gone. */
export function rides(b: Body): boolean {
  const h = b.host; if (!h) return true; if (!h.alive) return false; const { grasp: G, hostAt: at } = b, turn = angleTo(b.hostYaw, h.yaw), y = h.pos.y - at.y
  if (!turn && at.equals(h.pos)) return true
  const to = h.pos, { edge: q, from: f, to: t } = G; round(b.pos.sub(at), turn).add(to); round(b.from.sub(at), turn).add(to); round(b.to.sub(at), turn).add(to); round(q.sub(at), turn).add(to); if (turn) { round(b.out, turn); round(b.along, turn); round(f, turn); round(t, turn); round(G.face, turn); round(G.off, turn); b.yaw += turn }
  b.brim += y; at.copy(to); b.hostYaw = h.yaw; return true
}
const round = (v: Vector3, a: number) => { if (!a) return v; const c = Math.cos(a), s = Math.sin(a), x = v.x; v.x = x * c + v.z * s; v.z = v.z * c - x * s; return v }
/** From now on he goes with this. */
export function rideOn(b: Body, host?: Entity) { b.host = host; if (host) { b.hostAt.copy(host.pos); b.hostYaw = host.yaw } }

// ---- along walls and round corners ----
/** Is there something to hold on to at a place that is as far off a face, which looks to n, as he is off his? */
export type Holds = (b: Body, n: Vector3, at: Vector3) => boolean
/** Metres that he looks ahead along a wall: as far as a hand goes at once; and how near the end of it a hand and he himself may be. */
const AHEAD = 0.6, RIM = 0.08, END = 0.28
/** Which way along the wall the stick means: 1 all the way to his right, -1 to his left, 0 neither. */
export function asideOf(b: Body, n: V3 = b.out): number {
  const { x, z } = b.e.wish, { grasp: G } = b, l = Math.sqrt(x * x + z * z), r = x * n.z - z * n.x
  if (G.way) { if (l > 0.3 && (x * G.x + z * G.z) / l > 0.75) return G.way * Math.min(1, l); G.way = 0 } return Math.abs(r) > 0.4 ? r : 0
}
/** The stick goes on to mean what it means now, also when he has another face before him. */
export function keeps(b: Body, way: number) { const { x, z } = b.e.wish, G = b.grasp, l = Math.sqrt(x * x + z * z); if (!l || G.way) return; G.way = way; G.x = x / l; G.z = z / l }
/** Whoever comes down over an edge has the stick out over it, and that would mean up as soon as he has turned to the wall: as long as he holds it there it means this. */
export function means(b: Body, what: number) { const { grasp: G, pad } = b; if (pad.push < 0.3) return; G.meant = what; G.px = pad.way.x; G.pz = pad.way.z }
/** That, while it lasts. */
export function meant(b: Body): number | undefined { const { grasp: G, pad } = b; if (G.meant !== undefined && (pad.push < 0.3 || pad.way.x * G.px + pad.way.z * G.pz < 0.75)) G.meant = undefined; return G.meant }
/** Whoever looks along a wall, within so many radians, sees no way along it to the left or right. */
const EDGEWISE = Math.sin(0.26)
/**
 * What the stick asks for on something that he climbs, as whoever plays sees it. Up is up and down is down from wherever one looks at him; left and right go along the wall to where that lies in the picture, also for whoever sees
 * his face. Who looks along the wall itself sees no such way: there towards it is up and away from it is down. What the stick has meant as he took hold, or came round a corner, it goes on to mean as long as it is held there; so
 * does a stick held to one side while the view turns. n looks out of what he holds. Whoever is moved by a script or the computer knows the world: towards the wall is up and along it is along; what is up in the picture is up for them too.
 */
export function asks(b: Body, n: V3 = b.out): Grasp {
  const { grasp: G, pad, e } = b, { x: X, y: Y } = pad, as = meant(b); G.side = G.into = 0; if (as !== undefined) { G.lift = as * pad.push; return G }
  if (b.plane || pad.blind || !X && !Y) { const w = e.wish; G.into = -(w.x * n.x + w.z * n.z); G.side = b.plane ? 0 : asideOf(b, n); G.lift = Math.abs(Y) > 0.3 ? Y : G.side && G.way ? 0 : Math.abs(G.into) > Math.max(0.4, 0.6 * Math.abs(G.side)) ? G.into : 0; return G }
  if (G.way) { const { x, z } = e.wish, l = Math.sqrt(x * x + z * z); if (l > 0.3 && (x * G.x + z * G.z) / l > 0.75) { G.side = G.way * Math.min(1, l); G.lift = 0; return G } G.way = 0 }
  const { yaw } = e.player!.input, s = Math.sin(yaw), c = Math.cos(yaw), right = -c * n.z - s * n.x, up = Math.abs(Y) >= 0.8 * Math.abs(X); G.into = X * (c * n.x - s * n.z)
  if (!(X * G.goesBy > 0.3) || up) { G.goes = Math.abs(right) > EDGEWISE ? Math.sign(right * X) : 0; G.goesBy = Math.sign(X) } if (Math.abs(X) > 0.4) G.side = G.goes * Math.abs(X)
  G.lift = Math.abs(Y) > 0.3 ? Y : 0; if (!up && !G.side) G.lift = G.into; return G
}
/** Whoever takes hold with the stick pushed at the wall has come that way and means to go on: up, also where the picture would have it otherwise, as long as he holds it there. */
export function leadsOn(b: Body, n: V3 = b.out) { const w = b.e.wish; if (b.flows && w.x * n.x + w.z * n.z < -0.4 && asks(b, n).lift < 0.35) means(b, 1) }
/** What has come of it: he could not, he went, or he has another face before him now, which his hands and feet have to take. */
export const STAYS = 0, GOES = 1, TURNS = 2
/** Goes d metres along the face he is on, to his right above 0, so many metres off it, and round its corners. y: how high he feels for the wall. */
export function goAlong(b: Body, d: number, far: number, y: number, holds: Holds): number {
  const { pos: p, out: n, grasp: G, around: a } = b, side = d > 0 ? 1 : -1, x = n.z * side, z = -n.x * side, step = Math.abs(d); if (G.all) return bends(b, d, far)
  let room = Infinity; const ahead = a.cast(p.x, y, p.z, x, 0, z, far + AHEAD)
  if (ahead && Math.abs(ahead.normal.y) < 0.3) {
    // A wall that he runs into: as far off it as off his own he goes on along that one.
    _n.set(ahead.normal.x, 0, ahead.normal.z).normalize(); const into = -(x * _n.x + z * _n.z), gap = ahead.timeOfImpact * into; if (into > 0.2) {
      if (holds(b, _n, _p.copy(p).addScaledVector(_n, far - gap))) { if (gap <= far + step) {
        keeps(b, side); kept(b, side); n.copy(_n); p.addScaledVector(n, far - gap); const k = far / (1 + n.x * G.from.x + n.z * G.from.z); G.edge.copy(p).addScaledVector(n, -k).addScaledVector(G.from, -k); G.s = (p.x - G.edge.x) * n.z - (p.z - G.edge.z) * n.x; G.bent = false; rideOn(b, a.owner(ahead)); return TURNS
      } } else if (gap < far + END) return STAYS
      room = gap / into - RIM
    }
  } else if (!holds(b, n, _p.set(p.x + x * AHEAD, p.y, p.z + z * AHEAD))) {
    // It ends. Where it turns away he goes round it, if there is something to hold on to behind the corner.
    const s = leaves(b, x, z, far, y), beyond = s < Infinity && holds(b, _n, _p.copy(_b).addScaledVector(_n, far).add(_a.set(_n.z * side * END, p.y - _b.y, -_n.x * side * END)))
    if (beyond) { room = s - RIM; if (s <= step) { keeps(b, side); kept(b, side); G.edge.copy(_b); G.to.copy(_n); G.all = Math.acos(clamp(n.x * _n.x + n.z * _n.z, -1, 1)); G.done = 0; G.bent = false; b.along.set(x, 0, z); rideOn(b, _host); bends(b, d, far); return TURNS } }
    else { room = s < Infinity ? s - RIM : END; if (s < END + step || s === Infinity && !holds(b, n, _p.set(p.x + x * (END + step), p.y, p.z + z * (END + step)))) return STAYS }
  }
  p.x += x * step; p.z += z * step; G.s += d; if (G.hands?.ends) { const e = G.hands.ends; if (d > 0) e[1] = G.s + room; else e[0] = G.s - room }
  // Round a tower the wall turns by and by.
  const face = a.cast(p.x, y, p.z, -n.x, 0, -n.z, far + 0.3); if (!face || Math.abs(face.normal.y) > 0.3) return GOES; const f = _n.set(face.normal.x, 0, face.normal.z).normalize(), off = f.x * n.x + f.z * n.z; if (off > 0.99999 && Math.abs(face.timeOfImpact - far) < 1e-4) return GOES
  p.x -= n.x * (face.timeOfImpact - far); p.z -= n.z * (face.timeOfImpact - far); if (off > 0.99999 || off < 0.5) return GOES; if (G.face.dot(f) > 0.996) { n.copy(f); return GOES } keeps(b, side); kept(b, side); n.copy(f); G.edge.copy(p).addScaledVector(n, -far); G.bent = true; return TURNS
}
/** Remembers what he was on, in case he turns back. */
function kept(b: Body, side: number) { const G = b.grasp; G.hands0 = G.hands; G.feet0 = G.feet; G.host0 = b.host; G.s0 = G.s; G.hands = G.feet = undefined; G.from.copy(b.out); G.s = 0; G.lead = side > 0 ? 1 : 0 }
/** On round a corner that leaves him: his middle goes on a circle about its edge. */
function bends(b: Body, d: number, far: number): number {
  const { pos: p, out: n, grasp: G, along: t } = b, on = G.done + (G.lead ? d : -d) / far, e = clamp(on, 0, G.all), c = Math.cos(e), s = Math.sin(e); G.done = e
  n.set(G.from.x * c + t.x * s, 0, G.from.z * c + t.z * s).normalize(); p.x = G.edge.x + n.x * far; p.z = G.edge.z + n.z * far; if (on > 0 && on < G.all) return GOES
  G.all = 0; if (on <= 0) { n.copy(G.from); G.hands = G.hands0; G.feet = G.feet0; G.s = G.s0; G.lead = G.lead ? 0 : 1; rideOn(b, G.host0); return TURNS } n.copy(G.to); return GOES
}
/** Metres along the wall to where it turns away from him: that place goes to _b, and which way the next face looks to _n. Infinity: it does not do that. */
function leaves(b: Body, x: number, z: number, far: number, y: number): number {
  const { pos: p, out: n } = b, w = AHEAD + 0.2, X = p.x + x * w - n.x * (far + 0.14), Z = p.z + z * w - n.z * (far + 0.14), h = b.around.cast(X, y, Z, -x, 0, -z, w + 0.1); if (!h || h.timeOfImpact < 1e-3 || Math.abs(h.normal.y) > 0.3) return Infinity
  _n.set(h.normal.x, 0, h.normal.z).normalize(); _host = b.around.owner(h); const along = x * _n.x + z * _n.z; if (along < 0.15) return Infinity
  // Where both faces meet.
  const q = h.timeOfImpact, s = ((X - x * q - p.x + n.x * far) * _n.x + (Z - z * q - p.z + n.z * far) * _n.z) / along; _b.set(p.x - n.x * far + x * s, y, p.z - n.z * far + z * s); return Math.max(0, s)
}

// ---- how far it goes ----
/** Metres to either side of his middle that his hands can be. */ const SPAN = 0.7
/** Metres that a wall or an edge goes on from a place to one side of him, 1 is his right; Infinity if that is further than a hand goes; below 0 if it has ended before that place. */
function goesOn(b: Body, at: Vector3, n: Vector3, side: number, holds: Holds): number {
  const x = n.z * side, z = -n.x * side, on = (d: number) => holds(b, n, _p.set(at.x + x * d, at.y, at.z + z * d)); if (on(SPAN)) return Infinity
  let lo = -SPAN, hi = SPAN; for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (on(mid)) lo = mid; else hi = mid } return lo
}
/** Whoever takes hold at a place keeps his hands on what is there, also where it ends. Gives the metres that he has to come in from there himself, to his right above 0. grip: that of his hands, once they have one; it begins at that place. */
export function within(b: Body, at: Vector3, n: Vector3, holds: Holds, grip?: Rungs): number {
  const l = goesOn(b, at, n, -1, holds), r = goesOn(b, at, n, 1, holds), short = l + r < 2 * END; if (grip) grip.ends = [l === Infinity ? -99 : Math.min(r - RIM, RIM - l), r === Infinity ? 99 : Math.max(RIM - l, r - RIM)]
  return short ? (r - l) / 2 : r < END ? r - END : l < END ? END - l : 0
}

// ---- hands and feet ----
/** Out of the face that his hands have to take: the next one while he goes round a corner. */
export const faceOf = (b: Body) => b.grasp.all ? b.grasp.to : b.out
/** Where that begins: behind a corner hands keep a little off it. */
const ends = (G: Grasp): [number, number] => G.bent ? [-99, 99] : G.lead ? [RIM, 99] : [-99, -RIM]
/** The edge of that face for hands, at this height. */
export function edgeAt(b: Body, palm: Palm, y: number): Rungs { const G = b.grasp, n = faceOf(b); G.face.copy(n); const g: Rungs = gripOn(b.host, 'line', palm, _p.set(G.edge.x, y, G.edge.z), n, _a.set(n.z, 0, -n.x)); g.ends = ends(G); return g }
/** That face itself, for feet or for all four limbs, with places only so many metres apart. */
export function wallAt(b: Body, host: Entity | undefined, palm: Palm, at: V3, every = 0.05): Rungs { const G = b.grasp, n = faceOf(b); G.face.copy(n); const g: Rungs = gripOn(host, 'plane', palm, at, n, _a.set(n.z, 0, -n.x)); g.every = every; g.ends = ends(G); return g }
/** Takes what is before him now with both hands and feet; after a corner first with those that go ahead, and the others come after. */
export function takes(b: Body, all: boolean) {
  const G = b.grasp, go = (s: Side, late: number) => { if (G.hands) b.hold(s ? 'handR' : 'handL', G.hands, 0.12 + late); if (G.feet) b.hold(s ? 'footR' : 'footL', G.feet, 0.16 + late); else b.drop(s ? 'footR' : 'footL') }
  if (all) { go(0, 0); go(1, 0.03); G.swap = 0 } else { go(G.lead, 0); G.swap = 0.2 }
}
/** The hand and the foot that were behind come after. */
export function follows(b: Body) { const G = b.grasp; if (!(G.swap > 0) || (G.swap -= STEP) > 0) return; const s = G.lead ? 0 : 1; if (G.hands) b.hold(s ? 'handR' : 'handL', G.hands, 0.14); if (G.feet) b.hold(s ? 'footR' : 'footL', G.feet, 0.16); else b.drop(s ? 'footR' : 'footL') }
