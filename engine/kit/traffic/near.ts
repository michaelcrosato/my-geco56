// What of the traffic is there in earnest: only what is near a player has a body. A car on its lane is a hull that moves by the sums; as soon as something runs into it, or somebody takes it, it wakes and is a
// vehicle like any other (kit/vehicle.ts), with weight, dents and a driver who has something to say. People near a player can be bumped into, struck and hurt. All of it in steps, for all players at once.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity, type HurtOptions } from '../../core/entity'
import { clamp, wrapAngle } from '../../core/math'
import { Body } from '../../physics/physics'
import { t } from '../../ui/lines'
import type { Traffic } from '../traffic'
import { shapeOf } from '../garage/motor'
import { doorOf } from '../garage/board'
import { seatOf } from '../person'
import { Vehicle } from '../vehicle'
import type { Dress } from './crowd'
import type { Coat, Kind } from './fleet'
import { Chauffeur } from './chauffeur'
import { Car, type Frame } from './flow'
import type { Passer, Threat } from './folk'
import type { Lane } from './net'

/** A car that stands at the kerb. */
export interface Parked { coat: Coat; x: number; y: number; z: number; yaw: number; frame: Frame; /** @internal The one it stands beside. */ lane: Lane }
/** Metres from a player within which cars and people have bodies; a body goes again a little farther away. */
const CARS = 48, PEOPLE = 26, MORE = 8
const rows = (g: Game, model: string) => shapeOf(g.assets.model(model, 'g.traffic')).meta.boxes

/** The hull of a car that somebody is near to. */
export class Auto extends Entity {
  constructor(g: Game, readonly of: Car | Parked, kind: Kind) {
    const moves = of instanceof Car; super(g, { pos: [of.x, of.y, of.z], rot: of.yaw, tag: moves ? ['car', 'traffic'] : ['car', 'parked'], name: t`Car` /* a car in the street, max 14 */ }); const { ColliderDesc } = g.physics.R
    this.body = new Body(g.physics, this, { body: moves ? 'kinematic' : 'static' }, rows(g, kind.model).map(([x, y, z, w, h, d]) => ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)))
  }
  get car() { return this.of instanceof Car ? this.of : undefined }
  /** Metres per second. */ get speed() { return this.car?.v ?? 0 }
  /** @internal */ override get _soft() { return this.speed > 1 }
  goesOn() { const c = this.car; if (!c) return; this.pos.set(c.x, c.y, c.z); this.yaw = c.yaw; this.vel.set(Math.sin(c.yaw) * c.v, 0, Math.cos(c.yaw) * c.v) }
}
/** Somebody on the pavement whom one can touch. */
export class Walker extends Entity {
  /** @internal */ override get _soft() { return true }
  constructor(readonly T: Traffic, readonly of: Passer) { super(T.g, { pos: [of.x, of.y, of.z], rot: of.yaw, tag: 'pedestrian', name: t`Passer-by` /* somebody in the street, max 14 */, hp: T.o.mortal ? 40 : undefined }); this.body = new Body(T.g.physics, this, { body: 'kinematic' }, [T.g.physics.R.ColliderDesc.capsule(0.55, 0.27).setTranslation(0, 0.84, 0)]) }
  goesOn() { const { of: p } = this; this.pos.set(p.x, p.y, p.z); this.yaw = p.yaw }
  override hurt(amount: number, o: HurtOptions = {}) {
    const { T, of: p } = this, from = o.from as Entity | undefined, at = from?.place ?? this.pos, dx = this.pos.x - at.x, dz = this.pos.z - at.z, d = Math.hypot(dx, dz) || 1, hard = Math.max(o.push ?? 0, amount * 0.25), done = this.maxHp ? super.hurt(amount, o) : 0
    if (this.maxHp && this.hp <= 0) T.folk.fell(p, dx / d * hard, dz / d * hard); else if (hard > 1.5) T.folk.strike(p, { who: from, x: at.x, y: at.y, z: at.z, vx: dx / d * hard * 1.6, vz: dz / d * hard * 1.6, speed: hard * 1.6, long: 0.4, wide: 0.4 }); T.scare(this.pos, 11, from); return done
  }
  /** @internal */ _afterDeath() { /* it lies there until nobody looks (Traffic) */ }
}
/** Do two hulls touch, seen from above? Half lengths and half widths, and so many metres more. */
export function touch(ax: number, az: number, ay: number, al: number, aw: number, bx: number, bz: number, by: number, bl: number, bw: number, more = 0): boolean {
  const dx = bx - ax, dz = bz - az, r = al + aw + bl + bw + more; if (dx * dx + dz * dz > r * r) return false; const s = Math.sin(ay), c = Math.cos(ay), t = Math.sin(by), k = Math.cos(by), f = Math.abs(s * t + c * k), n = Math.abs(s * k - c * t)
  return Math.abs(dx * s + dz * c) < al + bl * f + bw * n + more && Math.abs(dx * c - dz * s) < aw + bl * n + bw * f + more && Math.abs(dx * t + dz * k) < bl + al * f + aw * n + more && Math.abs(dx * k - dz * t) < bw + al * n + aw * f + more
}
/** A car that has left its lane: struck, taken or abandoned. */
export interface Loose { v: Vehicle; coat: Coat; frame: Frame; /** Who sits at the wheel and is none of the players. */ dress?: Dress; /** He has got out and stands beside it, and what he looks like. */ out?: { who: Passer; dress: Dress; /** How far he is in again, 0 to 1. */ in: number }; t: number; /** Seconds it has not got on. */ still: number; state: 'hit' | 'back' | 'left' | 'ours'; by?: Entity; hard: number; /** When its last crash was told, and how hard that was. */ told: number; worst: number; pilot?: Chauffeur }

const _p = new Vector3(), _q = new Quaternion()
export class Near {
  readonly autos = new Map<Car | Parked, Auto>(); readonly walkers = new Map<Passer, Walker>(); readonly loose: Loose[] = []; readonly threats: Threat[] = []; /** Where the players are, and those of them on foot. */ readonly eyes: Vector3[] = []; private spares: Vector3[] = []; private struck = new Map<Entity, number>(); private seen: Entity[] = []
  constructor(readonly T: Traffic) {}
  private far(x: number, z: number) { let d = Infinity; for (const e of this.eyes) d = Math.min(d, (e.x - x) ** 2 + (e.z - z) ** 2); return d }
  /** Metres to the nearest player. */ dist(x: number, z: number) { return Math.sqrt(this.far(x, z)) }

  end() { for (const a of [...this.autos.values(), ...this.walkers.values(), ...this.loose.map((l) => l.v)]) if (a.alive) a.remove(); this.autos.clear(); this.walkers.clear() }

  /** Before the sums: who stands or drives where they go. */
  before() {
    const { T, eyes } = this, { g, flow } = T; eyes.length = 0; for (const p of g.players) if (p.entity && g.entities.includes(p.entity)) { const v = this.spares[eyes.length] ??= new Vector3(); eyes.push(v.copy(p.entity.parent ? p.entity.place : p.entity.pos)) }
    this.threats.length = 0; const { led } = this; led.clear(); for (const c of flow.cars) if (c.led) led.add(c.led); for (const v of g.vehicles) { if (!v.alive || v.flies && v.pos.y > g.groundAt(v.pos.x, v.pos.z) + 3) continue; const s = Math.hypot(v.vel.x, v.vel.z); if (!led.has(v)) flow.block(v, v.pos.x, v.pos.y, v.pos.z, v.half.x, v.vel.x, v.vel.z, v.half.z, v.yaw); if (s > 2.2) this.threats.push({ who: v, x: v.pos.x, y: v.pos.y, z: v.pos.z, vx: v.vel.x, vz: v.vel.z, speed: s, long: v.half.z, wide: v.half.x }) }
    if (g.clock.tick % 6 === 0) this.seen = g.entities.filter((e) => e.alive && (e.actor || e.body?.kind === 'dynamic' && !(e instanceof Vehicle) && e.body.mass > 25) && !e.parent && this.far(e.pos.x, e.pos.z) < 80 * 80)
    for (const e of this.seen) if (e.alive && !e.parent) flow.block(e, e.pos.x, e.pos.y, e.pos.z, (e as any).radius ?? 0.4, e.vel.x, e.vel.z)
    T.folk.astray(this.block)
    T.folk.guests.length = 0; for (const e of this.seen) if (e.actor && e.alive) T.folk.pass(e.pos.x, e.pos.y, e.pos.z, e.vel.x, e.vel.z)
  }
  /** After them: bodies go where the sums say, and whatever has touched something wakes. */
  after(dt: number) {
    const { T } = this, { g, flow, folk } = T, add = CARS * CARS, off = (CARS + MORE) ** 2, tick = g.clock.tick % 5 === 0
    if (tick) { for (const c of flow.cars) if (!c.led && !this.autos.has(c) && this.far(c.x, c.z) < add) this.hull(c); for (const c of T.parked) if (!this.autos.has(c) && this.far(c.x, c.z) < add) this.hull(c); for (const p of folk.people) if (!p.thin && !this.walkers.has(p) && this.far(p.x, p.z) < PEOPLE * PEOPLE) this.walkers.set(p, new Walker(T, p)) }
    for (const [c, a] of this.autos) { if (tick && this.far(c.x, c.z) > off || c instanceof Car && !T.has(c)) this.drop(c); else a.goesOn() }
    for (const [p, w] of this.walkers) { if (p.out || p.thin || tick && this.far(p.x, p.z) > (PEOPLE + MORE) ** 2) { w.remove(); this.walkers.delete(p) } else w.goesOn() }
    // Whatever drives into a hull wakes it: from the next step on it has weight.
    for (const v of g.vehicles) { if (!v.alive || v._boards) continue; for (const [c, a] of this.autos) { const f = c.frame, dx = a.vel.x - v.vel.x, dz = a.vel.z - v.vel.z, rel = Math.sqrt(dx * dx + dz * dz); if (rel > 0.25 && Math.abs(a.pos.y - v.pos.y) < 2 && touch(v.pos.x, v.pos.z, v.yaw, v.half.z, v.half.x, c.x, c.z, c.yaw, f.len / 2, f.wide / 2, 0.06 + rel * dt * 1.6)) { const l = this.wake(a); l.by = v.player?.entity === v ? v.rider ?? v : v } } }
    this.graze(); this.run(); for (let i = this.loose.length - 1; i >= 0; i--) this.mind(this.loose[i], dt)
  }
  private hull(c: Car | Parked) { const { T } = this, kind = T.kinds[c instanceof Car ? c.kind : c.coat.kind], a = new Auto(T.g, c, kind); this.autos.set(c, a); T.offers(a); return a }
  drop(c: Car | Parked) { this.autos.get(c)?.remove(); this.autos.delete(c) }
  /** Past another car within a hand's breadth, and fast: v.on('nearmiss', ({ other, speed, side }) => …). */
  private graze() {
    for (const v of this.T.g.vehicles) { if (!v.player || !v.alive) continue; for (const [c, a] of this.autos) {
      const k = this.close.get(a), f = c.frame, rel = Math.hypot(a.vel.x - v.vel.x, a.vel.z - v.vel.z), on = Math.abs(a.pos.y - v.pos.y) < 2 && touch(v.pos.x, v.pos.z, v.yaw, v.half.z, v.half.x, c.x, c.z, c.yaw, f.len / 2, f.wide / 2, k ? 1.2 : 0.75); if (on && !k && rel > 9 && Math.abs(v.speed) > 8) this.close.set(a, { v, rel }); else if (on && k) k.rel = Math.max(k.rel, rel); else if (!on && k && k.v === v) { this.close.delete(a); const r = (a.pos.x - v.pos.x) * -Math.cos(v.yaw) + (a.pos.z - v.pos.z) * Math.sin(v.yaw); v.emit('nearmiss', { other: a, speed: k.rel, side: r > 0 ? 1 : -1 }) }
    } } for (const a of this.close.keys()) if (!a.alive) this.close.delete(a) // it was no miss
  }
  private close = new Map<Auto, { v: Vehicle; rel: number }>(); /** Vehicles that are cars of the sums themselves. */ private led = new Set<object>(); private block = (p: object, x: number, y: number, z: number, r: number, vx: number, vz: number) => { this.T.flow.block(p, x, y, z, r, vx, vz) }
  /** Whoever is on foot and is run over: by a car on its lane that could not stop, or by somebody who drives. */
  private run() {
    const { g } = this.T; for (const e of this.seen) {
      if (!e.actor || !e.alive || e.parent || e.safe > 0 || (this.struck.get(e) ?? -9) > g.time - 1.2) continue; let hit = false
      for (const a of this.autos.values()) if (hit = this.strikes(a, e, a.of.frame.len / 2, a.of.frame.wide / 2)) { const c = a.car!; c.v *= 0.4; this.T.flow.news.push({ what: 'honk', car: c }); break }
      if (!hit) for (const v of g.vehicles) if ((v as Entity) !== e && v.rider !== e && v._boards?.who !== e && this.strikes(v, e, v.half.z, v.half.x)) break
    }
  }
  private strikes(a: Auto | Vehicle, e: Entity, long: number, wide: number): boolean {
    const s = Math.hypot(a.vel.x, a.vel.z), r = (e as any).radius ?? 0.4; if (s < 3.4 || !a.alive || Math.abs(a.pos.y - e.pos.y) > 1.6 || !touch(a.pos.x, a.pos.z, a.yaw, long, wide, e.pos.x, e.pos.z, 0, r, r, s / 60) || (e.pos.x - a.pos.x) * a.vel.x + (e.pos.z - a.pos.z) * a.vel.z < 0) return false
    this.struck.set(e, this.T.g.time); e.hurt(Math.min(70, Math.round((s - 2) * 4.5)), { from: a instanceof Vehicle ? a.rider ?? a : a, push: Math.min(11, s * 0.8), lift: Math.min(4, 1.2 + s * 0.15), kind: 'crash', weight: clamp(s / 7) }); this.T.g.sfx?.('hit_blunt', { at: e, volume: 0.9 }); return true
  }
  /** Is a vehicle so far away, or so well hidden, that nobody sees it go? */
  gone(v: Vehicle) { const d = this.dist(v.pos.x, v.pos.z); return d > 95 || d > 42 && this.T.hidden(v.pos.x, v.pos.y, v.pos.z) }
  /** A car of some kind comes from where nobody can see it, not far from a place. Nothing if there is no such place just now. */
  born(role: Kind['role'], at: Vector3): Loose | undefined {
    const { T } = this, i = T.kinds.findIndex((k) => k.role === role), q = T.spot(at, 45, 130); if (i < 0 || !q) return; const c = T.make(i); if (!T.flow.put(c.car, q.lane, q.s, 0)) return; T.take(c.car, c.coat, c.dress); const l = this.wake(this.hull(c.car)); l.v.vel.set(0, 0, 0); return l
  }
  /** Makes a vehicle of a car, just as it is: where it stands, how fast it goes, in its paint. */
  wake(a: Auto): Loose {
    const { T } = this, { g } = T, c = a.of, coat = c instanceof Car ? T.coat(c)! : c.coat, dress = c instanceof Car ? T.driver(c) : undefined, kind = T.kinds[coat.kind], v = c instanceof Car ? c.v : 0
    this.drop(c); T.forget(c); const e = g.vehicle('car', { body: kind.model, color: coat.color || undefined, wear: coat.wear, pos: [c.x, c.y, c.z], rot: c.yaw, breaks: true, tag: ['car', 'loose'], auto: false, name: t`Car` /* a car in the street, max 14 */ }); e.vel.set(Math.sin(c.yaw) * v, 0, Math.cos(c.yaw) * v); if (c instanceof Car && c.pitch) { e.quat.multiply(_q.setFromAxisAngle(_p.set(1, 0, 0), c.pitch)); e._snap() } T.dressUp(e, coat)
    e.on('remove', () => l.pilot?.leave()); const l: Loose = { v: e, coat, frame: c.frame, dress, t: 0, still: 0, state: dress ? 'hit' : 'left', hard: 0, told: -9, worst: 0 }; e.on('dent', (i: { speed: number }) => { l.hard = Math.max(l.hard, i.speed); T.crashed(l, i.speed) }); e.on('enter', (who: Entity) => { l.state = 'ours'; l.dress = l.out = undefined; this.keep(e, who); e.lights(T.dark ? true : {}) }); e.on('exit', () => { if (l.state === 'ours') { l.t = 0; l.state = 'left' } })
    e.on('remove', () => { const i = this.loose.indexOf(l); if (i >= 0) this.loose.splice(i, 1) }); this.loose.push(l); T.offers(e); if (dress) T.wheel.set(e, dress); if (!dress && c instanceof Car === false) T.alarm(e); return l
  }
  /** What becomes of a car that has left its lane. */
  private mind(l: Loose, dt: number) {
    const { v } = l; l.t += dt; if (l.state === 'ours' || v._boards) return; if (l.dress && l.state !== 'back') v.halt()
    if (l.state === 'hit') { if (Math.abs(v.speed) > 0.6 || l.t < 1 + (v.id % 5) * 0.25) return; if (l.hard > 4.5) { this.leaves(l); return } if (l.hard) this.T.flow.news.push({ what: 'honk', car: { id: v.id, x: v.pos.x, y: v.pos.y, z: v.pos.z, frame: l.frame } }); this.sets(l) }
    if (l.state === 'back') { // whoever has dents stays what he is, and drives on with them
      l.still = Math.abs(v.speed) < 0.4 ? l.still + dt : 0; if (v.damage < 0.01) { if (this.joins(l, dt)) return } else { l.pilot!.step(dt); if (l.t > 15 && this.gone(v)) { v.remove(); return } } if (l.hard > 4.5 || l.still > 25) this.leaves(l)
    }
    if (l.out) this.calms(l, dt)
    // Forgotten when nobody is there any more; the one somebody drove last waits for him.
    if (l.state === 'left' && l.t > 20 && (v.data.$kept ? this.dist(v.pos.x, v.pos.z) > 260 : this.gone(v))) v.remove()
  }
  /** Off again, into the lane beside it. */
  private sets(l: Loose) { l.state = 'back'; l.t = l.still = l.hard = 0; l.pilot ??= new Chauffeur(this.T.g, l.v); l.v.lights(this.T.dark) }
  /** Only the last car that somebody drove waits for him. */
  private keep(v: Vehicle, who: Entity) { const was = this.last.get(who); if (was && was !== v) was.data.$kept = false; v.data.$kept = true; this.last.set(who, v) } private last = new Map<Entity, Vehicle>()
  /** When a driver has said what he had to say, and his car still goes, he gets in again and drives on. */
  private calms(l: Loose, dt: number) {
    const { T } = this, { v } = l, o = l.out!, { who } = o, s = v.rig.seat.position, side = s.x < 0 ? -1 : 1, door = v.local(side * (v.half.x + 0.55), 0, s.z - 0.1), seat = v.local(s.x, 0, s.z)
    if (who.out || who.fear > 0 || who.mood !== 'angry' && who.mood !== 'walk' || v.rider || v.damage > 0.7 || !o.in && Math.hypot(who.x - door.x, who.z - door.z) > 1.4) { l.out = undefined; return } if (who.mood === 'angry' && who.t < who.long - 0.1) return
    const k = o.in = Math.min(1, o.in + dt / 0.6); who.thin = true; T.folk.turn(who, 'walk'); T.folk.place(who, door.x + (seat.x - door.x) * k, v.pos.y + 0.1 * k, door.z + (seat.z - door.z) * k, v.yaw - side * Math.PI / 2 * (1 - k), 1.2); if (k < 1) return
    T.lose(who); l.out = undefined; l.dress = o.dress; T.wheel.set(v, o.dress); const n = doorOf(v); if (n) void v.open(n, false); this.sets(l)
  }
  /** Its driver gets out: thrown about if it was hard, else with a word for whoever did it. */
  leaves(l: Loose, pulled = false) {
    const { T } = this, { v } = l, d = l.dress, hard = l.hard; l.pilot?.leave(); l.pilot = undefined; if (l.state !== 'ours') l.state = 'left'; v.halt(); l.t = l.hard = 0; if (!d) return; l.dress = undefined; T.wheel.delete(v); const s = v.rig.seat.position, side = s.x < 0 ? -1 : 1, at = v.local(side * (v.half.x + 0.55), 0, s.z - (pulled ? 0.5 : 0.1))
    const who = T.enter(d, at.x, at.y, at.z, v.yaw + side * Math.PI / 2), by = l.by ?? v; who.by = by; who.data.robbed = true; who.ex = by.place.x; who.ez = by.place.z; if (pulled) { _p.set(Math.cos(v.yaw) * side, 0, -Math.sin(v.yaw) * side); T.folk.throws(who, _p.x * 3.2 - Math.sin(v.yaw) * 1.4, _p.z * 3.2 - Math.cos(v.yaw) * 1.4) } else if (hard > 11) T.folk.throws(who, 0, 0); else { T.folk.turn(who, 'angry', 5 + (v.id % 4)); T.folk.news.push({ what: 'call', who, by }); l.out = { who, dress: d, in: 0 } }
    if (!pulled) { const door = doorOf(v); if (door) void v.open(door); v.lights({ hazard: true }) }
  }
  /** Back into its lane, when it was only nudged: he drives there like anybody at a wheel, and the sums take him over where he is. */
  private joins(l: Loose, dt: number): boolean {
    const { T } = this, { v } = l, p = l.pilot ??= new Chauffeur(T.g, v); p.step(dt); const q = p.car; if (!q || q.lane.turn || q.goes || l.t < 0.8 || Math.hypot(q.x - v.pos.x, q.z - v.pos.z) > 0.5 || Math.abs(wrapAngle(q.yaw - v.yaw)) > 0.1) return false
    p.leave(); const c = new Car(l.coat.kind, l.frame); if (!T.flow.put(c, q.lane, q.s, q.v)) return false; c.side = c.tail = q.side; c.data.here = true; T.take(c, l.coat, l.dress!); T.wheel.delete(v); v.remove(); return true
  }
  /** Whoever gets into a car: a parked one, one that waits at a light, or one that is left standing. Its driver is pulled out. */
  async take(e: Auto | Vehicle, who: Entity): Promise<boolean> {
    const { T } = this, l = e instanceof Auto ? this.wake(e) : this.loose.find((x) => x.v === e), v = l?.v ?? (e as Vehicle); if (v.rider || v._boards || seatOf(who)) return false; if (l) { l.by = who; v.vel.set(0, 0, 0) } v.data.$kept = true
    const theft = !!l?.dress; if (theft || e instanceof Auto) T.g.emit('theft', { who, car: v, driven: theft }); return v.board(who, l?.dress ? () => { this.leaves(l, true); T.scare(v.pos, 9, who) } : undefined)
  }
}
