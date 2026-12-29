// People on the pavements of a net. They walk alone or in pairs, stop for a shop window or a word, wait at the kerb until they may cross, leap out of the way of whoever drives badly, call after them, and
// run from what frightens them. Only sums, the same on every machine, as in flow.ts: near a player they get a body (near.ts), extras.ts shows them.
import { angleTo, clamp, type Rng } from '../../core/math'
import { along } from './flow'
import { here, Net, type Arm, type Spot, type Walk } from './net'

/** What somebody does. walk, wait, window, phone, chat: an ordinary day. stare: something has happened over there. leap, down, rise, angry, cower, dead: it has happened to them. */
export type Mood = 'walk' | 'wait' | 'window' | 'phone' | 'chat' | 'stare' | 'leap' | 'down' | 'rise' | 'angry' | 'cower' | 'dead'
/** Something that moves fast enough to hurt: its middle, its speed, half its length and width. */
export interface Threat { who: unknown; x: number; y: number; z: number; vx: number; vz: number; speed: number; long: number; wide: number }
/** What somebody should see or hear of. */
export interface Word { what: 'leap' | 'call' | 'scream' | 'struck' | 'gasp'; who: Passer; by?: unknown; speed?: number }
const CALM = new Set<Mood>(['walk', 'wait', 'window', 'phone', 'chat', 'stare'])
/** Metres from the beginning of a crossing to the kerb, and to where one stands and waits: a little behind it. */
const kerbOf = (a: Arm) => a.edge.street.walk / 2, STAND = 0.35
/** Those who wait stand in rows, so many beside each other, the middle first. */
const ROW = [0, -0.62, 0.62, -1.24, 1.24]
/** Somebody on the pavement, as city.traffic.people holds them. Read what you like: only data is yours to change. */
export class Passer {
  /** Its number in this scene, the same on every machine. */ id = 0; /** @internal */ walk!: Walk; /** Metres from the beginning of the walk, and which way along it. */ s = 0; dir: 1 | -1 = 1; /** Metres per second. */ v = 0; /** Metres to the right of the middle of the walk, seen from its beginning, and where it wants to be. */ side = 0; aside = 0
  /** What it does just now. */ mood: Mood = 'walk'; /** Seconds in this mood, and how many of them there will be. */ t = 0; long = Infinity; /** Seconds for which it still runs away, and from where. */ fear = 0; fx = 0; fz = 0
  /** Its place among those who wait at the kerb, and seconds that a car has stood in its way. */ slot = -1; shut = 0; /** What it looks at. */ ex = 0; ez = 0; /** Who walks beside whom. */ lead?: Passer; beside = 0; /** Whom it is angry with. */ by?: unknown
  /** Metres it is away from its walk, and how fast it flies while it leaps or falls. */ ox = 0; oy = 0; oz = 0; vx = 0; vy = 0; vz = 0
  /** Where it is. */ x = 0; y = 0; z = 0; /** Which way it looks. */ yaw = 0; x0 = 0; y0 = 0; z0 = 0; yaw0 = 0; fresh = true; /** Metres it has gone: its feet go by it. */ gone = 0; /** So long nothing else can happen to it. */ safe = 0; /** It is not there any more. */ out = false; /** Nothing touches it: it is getting into a car. */ thin = false; /** Yours to use. */ data: Record<string, unknown> = {}
  constructor(/** Which of the figures. */ readonly kind: number, /** Metres per second when nothing hurries it, and how easily it is frightened: 1 is average. */ readonly pace: number, readonly nerve: number) {}
  get calm() { return CALM.has(this.mood) && this.fear <= 0 }
}
const p = here()
export class Folk {
  readonly people: Passer[] = []; private numbers = 0; time = 0; private tick = 0; readonly news: Word[] = []; private on = new Map<Walk, Passer[]>(); private readonly empty: Passer[] = []
  /** Others who are on these ways and none of ours, in this step: a hero, a guard. */ readonly guests: { walk: Walk; s: number; side: number; v: number; dir: 1 | -1; mood: Mood; lead?: undefined }[] = []
  private readonly lists: (Passer | Folk['guests'][number])[][] = [[], this.guests]
  constructor(readonly net: Net, readonly rng: Rng) {}
  /** Somebody else walks or stands there: people make room for him. */
  pass(x: number, y: number, z: number, vx: number, vz: number) { for (const walk of this.net.paths(x, z, 2)) { const n = walk.path.near(x, z), q = walk.path.at(n.s, p), v = vx * q.dx + vz * q.dz; if (Math.abs(n.side) < walk.half + 0.4 && n.s > 0 && n.s < walk.len && Math.abs(q.y - y) < 1.4) this.guests.push({ walk, s: n.s, side: n.side, v: Math.abs(v), dir: v < 0 ? -1 : 1, mood: Math.abs(v) > 0.3 ? 'walk' : 'wait' }) } }
  /** Who is on a walk. */ private there(w: Walk) { return this.on.get(w) ?? this.empty }
  private enter(who: Passer, w: Walk) { let l = this.on.get(w); if (!l) this.on.set(w, l = []); l.push(who); who.walk = w }
  private leave(who: Passer) { const l = this.on.get(who.walk), i = l ? l.indexOf(who) : -1; if (i >= 0) l!.splice(i, 1) }
  put(who: Passer, w: Walk, s: number, dir: 1 | -1 = 1) { who.id ||= ++this.numbers; this.enter(who, w); who.s = s; who.dir = dir; who.v = who.pace; who.side = who.aside = this.lane(w, this.rng.next()); who.fresh = true; who.ox = who.oy = who.oz = 0; this.people.push(who); this.stand(who, 1); return who }
  drop(who: Passer) { const i = this.people.indexOf(who); if (i < 0) return; who.out = true; this.people.splice(i, 1); this.leave(who); for (const o of this.people) if (o.lead === who) o.lead = undefined }
  /** Where one walks: k 0 near the kerb, but clear of what stands there, 1 along the houses. */
  private lane(w: Walk, k: number) { return w.over ? (k * 2 - 1) * (w.half - 0.3) : w.wall ? w.wall * (-0.2 + k * Math.max(0.1, w.half - 0.2)) : 0 }

  /** Whoever is on the road where no car expects him: beside a crossing, thrown there, on his way back from there. Cars have to be told, Flow.block. */
  astray(tell: (who: Passer, x: number, y: number, z: number, r: number, vx: number, vz: number) => void) { for (const w of this.people) { const down = w.mood === 'down' || w.mood === 'dead'; if (w.walk.over ? Math.abs(w.side) > w.walk.half + 0.1 || down : down || Math.abs(w.ox) + Math.abs(w.oz) > 0.8) tell(w, w.x, w.y, w.z, down ? 0.8 : 0.35, w.vx, w.vz) } }

  step(dt: number, threats: readonly Threat[], near: (who: Passer) => boolean) {
    this.time += dt; this.tick++; for (const w of this.net.walks) if (w.on.length) w.on.length = 0
    for (const who of this.people) { who.t += dt; if (who.safe > 0) who.safe -= dt; if (threats.length && !who.thin && near(who)) for (const h of threats) if (this.dodge(who, h)) break; this.live(who, dt) }
    for (const who of this.people) { const w = who.walk; if (!w.over || who.mood === 'dead' || who.mood === 'wait') continue; const k = kerbOf(w.over), inn = who.dir > 0 ? who.s : w.len - who.s; if (inn > k - STAND + 0.03 && inn < w.len - k + 0.1) w.on.push(who) } // from the moment he sets out
  }
  /** Another mood, for so many seconds. */
  turn(who: Passer, mood: Mood, long = Infinity) { who.mood = mood; who.t = 0; who.long = long }
  private live(who: Passer, dt: number) {
    const L = who.lead; if (L) { if (L.calm && who.calm && !L.out) { this.follow(who, L); this.stand(who, dt); return } who.lead = undefined }
    switch (who.mood) {
      case 'walk': case 'wait': this.go(who, dt); break
      case 'leap': if (who.t < 0.5) { who.ox += who.vx * dt; who.oz += who.vz * dt } else if (who.t > who.long) { this.turn(who, 'angry', 1.6 + (who.id % 5) * 0.3); if (who.fear > 0) this.turn(who, 'walk'); else this.news.push({ what: 'call', who, by: who.by }) } break
      case 'down': { // thrown, then sliding, then still
        who.ox += who.vx * dt; who.oz += who.vz * dt; if (who.oy > 0 || who.vy > 0) { who.vy -= 18 * dt; who.oy = Math.max(0, who.oy + who.vy * dt) } else { const k = Math.exp(-3.4 * dt); who.vx *= k; who.vz *= k; who.vy = 0 } if (who.t > who.long) this.turn(who, 'rise', 1.3); break }
      case 'rise': if (who.t > who.long) { if (who.nerve < 0.95 && who.by && who.fear <= 0) { this.turn(who, 'angry', 3); this.news.push({ what: 'call', who, by: who.by }) } else { this.turn(who, 'walk'); who.fear = Math.max(who.fear, 5) } } break // the brave ones say what they think, the others run
      case 'dead': who.vx *= 0.94; who.vz *= 0.94; who.ox += who.vx * dt; who.oz += who.vz * dt; who.oy = Math.max(0, who.oy - 4 * dt); break
      case 'cower': if (who.t > who.long) { this.turn(who, 'walk'); who.fear = Math.max(who.fear, 4) } break
      default: who.v = 0; if (who.t > who.long || who.fear > 0) { this.turn(who, 'walk'); who.aside = this.lane(who.walk, this.rng.next()) }
    }
    if (who.fear > 0) who.fear -= dt; this.stand(who, dt)
  }
  /** Beside somebody, step by step. */
  private follow(who: Passer, L: Passer) {
    const w = L.walk, other = who.walk !== w; if (other) { this.leave(who); this.enter(who, w) } who.dir = L.dir; who.s = clamp(L.s - L.dir * 0.12, 0, w.len); who.v = L.v; who.side = clamp(L.side + who.beside * (w.wall || 1), -w.half + 0.25, w.half - 0.2); if (other) this.shift(who)
    if (who.mood !== L.mood) this.turn(who, L.mood); who.ex = L.ex; who.ez = L.ez
  }
  /** Two who go together: from now on the first keeps beside the second. */
  pair(who: Passer, L: Passer, beside = 0.72) { this.leave(who); this.enter(who, L.walk); who.lead = L; who.beside = beside; who.ox = who.oy = who.oz = 0; who.fresh = true; this.follow(who, L); this.stand(who, 1) }
  /** Its walk has become another one, but it stands where it stood. */
  private shift(who: Passer) { const y = who.oy, { x, z } = who; who.walk.path.at(who.s, p, who.side); who.ox = x - p.x; who.oz = z - p.z; who.oy = y }

  // ---- an ordinary day ----
  private go(who: Passer, dt: number) {
    const w = who.walk, runs = who.fear > 0, arm = w.over, inn = who.dir > 0 ? who.s : w.len - who.s; let want = runs ? who.pace * 1.6 + 2.6 : who.pace, slide = 0.6
    if (arm) {
      const stand = kerbOf(arm) - STAND; if ((inn < stand + 0.02 || who.mood === 'wait') && !runs && !this.may(who, w, arm)) {
        if (who.mood !== 'wait') { this.turn(who, 'wait'); this.queue(who, w) } const left = stand - Math.floor(who.slot / ROW.length) * 0.6 - inn; want = left <= 0 ? 0 : Math.min(want, 0.25 + left * 2); if (left < -0.05) who.v = 0
      } else { if (who.mood === 'wait') this.turn(who, 'walk'); if (arm.node.lights && !runs) { const g = Net.sign(arm, this.time); if (g.is === 'red' && g.left < (w.len - stand - inn) / who.pace) want = who.pace * 1.5 } if (inn > stand && inn < w.len - kerbOf(arm)) { const to = this.past(who, arm, want, dt); if (to < want) slide = 1.2; want = to } }
    } else if (who.mood === 'wait') this.turn(who, 'walk')
    if ((this.tick + who.id) % 6 === 0 && !runs && !who.shut) want = Math.min(want, this.part(who, w)); else if (!runs && who.v < want * 0.7 && !arm) want = Math.min(want, who.v + 0.4) // whoever has slowed down for somebody does not rush ahead at once
    who.v += clamp(want - who.v, -5 * dt, (runs ? 9 : 2.6) * dt); const d = who.v * dt; who.s += who.dir * d; who.side += clamp(who.aside - who.side, -slide * dt, slide * dt) * (who.v > 0.2 || arm ? 1 : 0)
    if (who.s >= w.len || who.s <= 0) this.on1(who, who.s <= 0 ? w.a : w.b)
    // Now and then somebody stops.
    if (!runs && !arm && who.mood === 'walk' && (this.tick + who.id * 7) % 120 === 0 && inn > 2 && w.len - inn > 2) { const r = this.rng.next(); if (r < 0.05) this.pause(who, 'window'); else if (r < 0.085) this.pause(who, 'phone'); else if (r < 0.2) this.meet(who) }
  }
  /** A place among those who wait at this end: the first ones at the kerb, the others behind them. */
  private queue(who: Passer, w: Walk) { let had = 0; for (const o of this.there(w)) if (o !== who && o.mood === 'wait' && o.dir === who.dir) had |= 1 << o.slot; let k = 0; while (had >> k & 1 && k < 14) k++; who.slot = k; who.aside = ROW[k % ROW.length] + (who.id % 5 - 2) * 0.05 }
  /** Past a car that stands on the crossing, round its nearer end; one that moves is let go. How fast one gets on. */
  private past(who: Passer, arm: Arm, want: number, dt: number): number {
    const w = who.walk; w.path.at(who.s, p, who.side); let shut = false, beside = false, hurry = false; for (const c of arm.node.inside) {
      const rx = c.x - who.x, rz = c.z - who.z; if (rx * rx + rz * rz > 80) continue; const ahead = (rx * p.dx + rz * p.dz) * who.dir, off = rz * p.dx - rx * p.dz, k = Math.abs(Math.sin(c.yaw) * p.dx + Math.cos(c.yaw) * p.dz), n = Math.sqrt(Math.max(0, 1 - k * k)), deep = k * c.half + n * c.frame.wide / 2, long = n * c.half + k * c.frame.wide / 2
      if (ahead + deep < -0.2 || ahead - deep > 1.1 || Math.abs(off) > long + 1.4) continue; if (Math.abs(off) > long + 0.3) { beside = true; continue } if (c.v >= 0.4 && ahead < 0) { hurry = true; continue } /* it lies behind him: quickly out of its way */ shut = true; if (c.v < 0.4 && (who.shut += dt) > 0.8) { const a = off - long - 0.5, b = off + long + 0.5, out = Math.sin(arm.a) * -p.dz + Math.cos(arm.a) * p.dx > 0 ? 1 : -1; who.aside = who.side + (Math.abs(a) + (out < 0 ? 0 : 3) < Math.abs(b) + (out > 0 ? 0 : 3) ? a : b) } /* rather away from the crossing than into it */ want = ahead - deep > 0.5 && c.v < 0.4 ? Math.min(want, 0.6) : 0
    } if (!shut && beside && who.shut > 0) who.aside = who.side; else if (!shut && who.shut > 0) { who.shut = 0; who.aside = clamp(who.side, -w.half, w.half) } return hurry && !shut ? who.pace * 1.4 : want
  }
  private pause(who: Passer, mood: Mood) { const w = who.walk; who.aside = who.side; this.turn(who, mood, 5 + this.rng.next() * 9); w.path.at(who.s, p, w.wall * 9); if (mood === 'window') { who.ex = p.x; who.ez = p.z } else { who.ex = who.x + Math.sin(who.yaw) * 5; who.ez = who.z + Math.cos(who.yaw) * 5 } }
  /** Two who meet have something to tell each other. */
  private meet(who: Passer) { for (const o of this.there(who.walk)) if (o !== who && !o.lead && !who.lead && o.mood === 'walk' && o.fear <= 0 && Math.abs(o.s - who.s) < 2.2 && Math.abs(o.s - who.s) > 0.7 && !this.people.some((q) => q.lead === o || q.lead === who)) { const long = 9 + this.rng.next() * 16; for (const [a, b] of [[who, o], [o, who]]) { this.turn(a, 'chat', long); a.ex = b.x; a.ez = b.z } return } }
  /** Makes room for whoever comes the other way, and does not walk into whoever is slower. */
  private part(who: Passer, w: Walk): number {
    let want = who.pace; this.lists[0] = this.there(w); for (const l of this.lists) for (const o of l) { if (o === who || o.walk !== w || o.lead === who || who.lead === o) continue; const ahead = (o.s - who.s) * who.dir; if (ahead < 0 || ahead > 2.6 || Math.abs(o.side - who.side) > 0.62 || o.mood === 'dead') continue
      const meets = o.dir !== who.dir && o.mood === 'walk', lo = w.over ? -w.half : Math.min(w.wall * -0.35, w.wall * (w.half - 0.3)), hi = w.over ? w.half : Math.max(w.wall * -0.35, w.wall * (w.half - 0.3)), to = meets ? who.side + who.dir * 0.65 : who.side + (o.side > who.side ? -0.75 : 0.75), other = who.side - (to - who.side); who.aside = to >= lo && to <= hi ? to : clamp(other, lo, hi); if (!meets && ahead < 1.3) want = Math.min(want, Math.max(0.35, o.v * 0.9)) } return want
  }
  /** At the end of a walk: which one next? */
  private on1(who: Passer, at: Spot) {
    const from = who.walk, all = at.walks; let next = from, best = -Infinity; const runs = who.fear > 0, fdx = at.x - who.fx, fdz = at.z - who.fz
    if (all.length > 1) for (const w of all) { if (w === from) continue; const o = w.a === at ? w.b : w.a; let k: number; if (runs) { const dx = o.x - at.x, dz = o.z - at.z, l = Math.sqrt(dx * dx + dz * dz) || 1, f = Math.sqrt(fdx * fdx + fdz * fdz) || 1; k = (dx * fdx + dz * fdz) / l / f + this.rng.next() * 0.5 } else k = this.rng.next() * (w.over ? from.over ? 0.45 : 1.15 : 1); if (k > best) { best = k; next = w } }
    this.leave(who); this.enter(who, next); const back = next === from; who.dir = back ? (who.dir > 0 ? -1 : 1) : next.a === at ? 1 : -1; who.s = who.dir > 0 ? 0.01 : next.len - 0.01; who.side = who.aside = this.lane(next, next.over ? this.rng.next() : (who.id * 0.37 + this.rng.next() * 0.3) % 1); this.shift(who)
  }
  /** May somebody set out across the road? Not before a car that is on its way over the crossing and could not stop any more. */
  private may(who: Passer, w: Walk, arm: Arm): boolean {
    const { node } = arm, long = (w.len - 2 * kerbOf(arm)) / who.pace, late = (who.id % 7) * 0.12 + Math.floor(Math.max(0, who.slot) / ROW.length) * 0.4; if (w.hold > this.time) return false
    for (const c of node.inside) { const x = c.way!.turn!.stripes.find((q) => q.walk === w); if (!x) continue; const s = along(c), to = x.s0 - s - c.half; if (s - c.half < x.s1 && to < 0.9 + c.v * c.v / 5) return false }
    if (node.lights) { const g = Net.sign(arm, this.time); return g.is === 'red' && g.left > long * 0.8 + 0.5 && (who.mood !== 'wait' || who.t > late) }
    for (const l of arm.ins) { const c = l.cars[0]; if (c && c.v > 0.6 && !c.goes && l.len - c.s - c.half < 2.5 + c.v * 0.6 + c.v * c.v / 5.2) return false } return who.mood !== 'wait' || who.t > late
  }

  // ---- when something happens ----
  /** Does it have to leap out of the way of something? */
  private dodge(who: Passer, h: Threat): boolean {
    const rx = who.x - h.x, rz = who.z - h.z, far = rx * rx + rz * rz; if (far > 900 || who.mood === 'dead' || who.mood === 'down' || h.speed < 2.2 || Math.abs(who.y - h.y) > 2.2) return false
    const ux = h.vx / h.speed, uz = h.vz / h.speed, ahead = rx * ux + rz * uz, off = rx * -uz + rz * ux /* to the right of where it goes */, gap = Math.abs(off) - h.wide
    if (ahead > -h.long && ahead < h.long + 0.25 && gap < 0.22) { if (who.safe > 0) return false; this.strike(who, h); return true }
    if (who.mood === 'leap' || who.mood === 'rise' || who.safe > 0) return false; const soon = (ahead - h.long) / h.speed; if (soon < 0 || soon > 0.65 + 0.55 * who.nerve || gap > 0.45) return false
    // Away from where it comes, unless a wall is there.
    const w = who.walk; w.path.at(who.s, p, who.side); let m = off > 0 ? 1 : -1; const room = (k: number) => { if (w.over) return 9; const rightX = -p.dz, rightZ = p.dx, to = (-uz * rightX + ux * rightZ) * k * w.wall /* > 0: towards the houses */, free = w.half + 0.15 - (who.side + who.ox * rightX + who.oz * rightZ) * w.wall; return to > 0.2 ? free / to : 9 }, need = h.wide + 0.75 - Math.abs(off)
    if (room(m) < need - 0.45 /* pressed to the wall will do */) m = -m; const go = Math.min(room(m), m > 0 === off > 0 ? need + 0.5 : h.wide + 0.9 + Math.abs(off)), fast = clamp(go / 0.5, 1.5, 6.5); who.lead = undefined; who.vx = -uz * m * fast; who.vz = ux * m * fast; who.yaw = Math.atan2(who.vx, who.vz); who.v = 0; who.by = h.who; who.ex = h.x; who.ez = h.z; this.turn(who, 'leap', 1.15 + (who.id % 4) * 0.1); who.safe = 0; this.news.push({ what: 'leap', who, by: h.who, speed: h.speed }); return true
  }
  /** It was run into. */
  strike(who: Passer, h: Threat) { who.lead = undefined; const k = Math.min(9, h.speed * 0.62); who.vx = h.vx / h.speed * k; who.vz = h.vz / h.speed * k; who.vy = Math.min(5, 1 + h.speed * 0.16); who.oy = Math.max(who.oy, 0.02); who.v = 0; who.yaw = Math.atan2(-h.vx, -h.vz); who.by = h.who; who.fx = h.x; who.fz = h.z; who.safe = 1.2; this.turn(who, 'down', 2.6 + Math.min(3, h.speed * 0.12)); this.news.push({ what: 'struck', who, by: h.who, speed: h.speed }) }
  /** It is thrown down, so fast. */
  throws(who: Passer, vx: number, vz: number) { who.lead = undefined; who.vx = vx; who.vz = vz; who.vy = 1.6; who.oy = Math.max(who.oy, 0.25); who.v = 0; who.safe = 1; this.turn(who, 'down', 2.1 + (who.id % 3) * 0.3) }
  /** It does not get up again. */
  fell(who: Passer, vx: number, vz: number) { who.lead = undefined; who.vx = vx; who.vz = vz; who.v = 0; this.turn(who, 'dead') }
  /** The nearest place on a pavement along a road, and the way along it. */
  kerb(x: number, z: number, r = 60): { x: number; y: number; z: number; yaw: number } | undefined {
    let best = Infinity, w: Walk | undefined, s = 0; for (const o of this.net.paths(x, z, r)) { if (o.over || !o.wall || o.len < 4) continue; const n = clamp(o.path.near(x, z).s, 1.5, o.len - 1.5), q = o.path.at(n, p), d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; w = o; s = n } }
    if (!w) return; const q = w.path.at(s, p, w.wall * 0.2); return { x: q.x, y: q.y, z: q.z, yaw: Math.atan2(q.dx, q.dz) }
  }
  /** Leads somebody by the hand, step by step, off the ways and wherever he is wanted. */
  place(who: Passer, x: number, y: number, z: number, yaw: number, v: number) { who.walk.path.at(who.s, p, who.side); who.ox = x - p.x; who.oy = y - p.y; who.oz = z - p.z; who.x = x; who.y = y; who.z = z; who.yaw = yaw; who.v = v }
  /** Puts somebody at a place beside the ways: from there it goes to the nearest one. Nothing where nobody walks. */
  land(who: Passer, x: number, y: number, z: number, yaw: number): Passer | undefined {
    let w: Walk | undefined, best = Infinity, s = 0; for (const o of this.net.paths(x, z, 14)) { if (o.over) continue; const n = o.path.near(x, z), q = o.path.at(n.s, p), d = Math.hypot(q.x - x, q.z - z); if (d < best) { best = d; w = o; s = n.s } } if (!w) return
    this.put(who, w, clamp(s, 0.1, w.len - 0.1), this.rng.chance(0.5) ? 1 : -1); w.path.at(who.s, p, who.side); who.ox = x - p.x; who.oz = z - p.z; who.oy = 0; who.v = 0; who.x = who.x0 = x; who.y = who.y0 = y; who.z = who.z0 = z; who.yaw = who.yaw0 = yaw; return who
  }
  /** Something frightening at a place: whoever is within r runs, whoever is a little further away looks. */
  scare(x: number, z: number, r: number, by?: unknown) {
    for (const who of this.people) { const dx = who.x - x, dz = who.z - z, d = Math.sqrt(dx * dx + dz * dz); if (d > r * 2 || who.mood === 'dead' || who.mood === 'down' || who.mood === 'leap') continue
      if (d > r * who.nerve) { if (who.calm && d < r * 1.6) { who.ex = x; who.ez = z; this.turn(who, 'stare', 2 + this.rng.next() * 3) } continue } const was = who.fear; who.fear = 5 + this.rng.next() * 5; who.fx = x; who.fz = z; who.by = by; who.lead = undefined; if (who.mood !== 'walk') this.turn(who, 'walk'); const w = who.walk; w.path.at(who.s, p); if ((dx * p.dx + dz * p.dz) * who.dir < 0) who.dir = who.dir > 0 ? -1 : 1; if (was <= 0) this.news.push({ what: d < r * 0.6 ? 'scream' : 'gasp', who, by }) }
  }
  /** Where it is in the world, and which way it looks. */
  private stand(who: Passer, dt: number) {
    who.x0 = who.x; who.y0 = who.y; who.z0 = who.z; who.yaw0 = who.yaw; const w = who.walk; w.path.at(who.s, p, who.side)
    if (who.mood === 'walk' && (who.ox || who.oz)) { const l = Math.sqrt(who.ox * who.ox + who.oz * who.oz), k = Math.max(0, 1 - Math.max(0.9, who.v * 0.8) * dt / Math.max(1e-6, l)); who.ox *= k; who.oz *= k }
    who.x = p.x + who.ox; who.y = p.y + who.oy; who.z = p.z + who.oz; if (w.over) who.y -= clamp(Math.min(who.s, w.len - who.s) - w.over.edge.street.walk / 2 + 0.2, 0, 0.35) / 0.35 * w.over.edge.street.kerb // down from the kerb
    if (who.fresh) { who.fresh = false; who.x0 = who.x; who.y0 = who.y; who.z0 = who.z; who.yaw0 = who.yaw = Math.atan2(p.dx * who.dir, p.dz * who.dir); return }
    const mx = who.x - who.x0, mz = who.z - who.z0, moved = Math.sqrt(mx * mx + mz * mz); let to = who.yaw, rate = 7
    if (who.mood === 'walk' && moved > 0.35 * dt) { to = Math.atan2(mx, mz); who.gone += moved } else if (who.mood === 'wait') to = Math.atan2(p.dx * who.dir, p.dz * who.dir); else if (who.mood === 'window' || who.mood === 'chat' || who.mood === 'stare' || who.mood === 'angry') { to = Math.atan2(who.ex - who.x, who.ez - who.z); rate = 5 } else return
    who.yaw += angleTo(who.yaw, to) * (1 - Math.exp(-rate * dt))
  }
}
