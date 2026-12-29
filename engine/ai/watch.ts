// Guards for games of sneaking: they walk their round, stop and look about, go and see what is wrong, call the others, open the locker they saw somebody step into,
// close doors that should be shut and wake who was put to sleep. Their eyes and ears are those of every mind (sense.ts), their fight is that of the kind 'guard'.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { angleTo, damp, dampAngle, toVec, yawOf, type Place } from '../core/math'
import type { RecipeOptions } from '../audio/dsp'
import type { Ai } from './ai'
import type { Brain, BrainState } from './brain'
import { act, gaze, walkOf } from './body'
import { byLight, type Notice } from './sense'

export interface StopOptions {
  /** Where it stops. */
  at: Place
  /** Seconds it stays there and looks about. Default 2 to 4. */
  wait?: number
  /** Where it looks meanwhile: a place, or a direction in radians. Default the way it came, and to both sides. */
  look?: Place | number
}
/** A place of a round. */
export interface Stop { at: Vector3; wait?: number; yaw?: number }
/** Reads the places of a round, plain or with a wait. */
export function stopsOf(g: Game, list: (Place | StopOptions)[]): Stop[] {
  const on = (p: Place, where: string) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), where)
  return list.map((s) => { const o = s && typeof s === 'object' && !Array.isArray(s) && 'at' in s ? s as StopOptions : { at: s as Place }, at = on(o.at, 'patrol'), l = o.look; let yaw: number | undefined; if (typeof l === 'number') yaw = l; else if (l !== undefined) { const v = on(l, 'patrol look'); yaw = yawOf(v.x - at.x, v.z - at.z) } return { at, wait: o.wait, yaw } })
}

const _a = new Vector3(), _b = new Vector3(), NOBODY: Entity[] = []
const pace = (b: Brain) => (walkOf(b.e) || b.e.legs.walkSpeed) * (b.alarm && b.alarm.level !== 'calm' ? 1.4 : 1)
/** Turns the head, and with it where it looks. */
function turns(b: Brain, want: number, dt: number) { const s = b.senses; s.turned = damp(s.turned, want, 5, dt); if ((b.g.clock.tick + b.e.id) % 6) return; if (Math.abs(s.turned) < 0.06) { gaze(b.e); return } const a = b.e.yaw + s.turned; gaze(b.e, [b.e.pos.x + Math.sin(a) * 6, b.e.pos.y + 1.5, b.e.pos.z + Math.cos(a) * 6]) }
/** Stands and looks to one side and to the other, with body and head. */
function about(b: Brain, dt: number, mid: number, t: number) { const k = Math.sin(Math.max(0, t - 0.4) * 1.7) * Math.min(1, t); b.e.yaw = dampAngle(b.e.yaw, mid + k * 0.7, 6, dt); turns(b, k * 0.75, dt) }
/** The same at a post, where there is all the time in the world: left, ahead, right. */
function guards(b: Brain, dt: number, mid: number) { const k = Math.sin(b.t * 0.55 + b.e.id) ** 3; b.e.legs.stop(); b.e.yaw = dampAngle(b.e.yaw, mid + k * 0.55, 4, dt); turns(b, k * 0.8, dt) }
/** What it knows decides first. */
const next = (b: Brain) => b.level === 'alert' ? b.mem.nook && !b.sees ? 'open' : 'fight' : b.mem.mate ? 'wake' : b.mem.nook ? 'open' : b.level === 'lost' ? 'search' : b.level === 'suspicious' ? 'look' : undefined
const ahead = (b: Brain) => { b.senses.turned = 0; gaze(b.e) }

/** The states of a guard who is there to be crept past. */
export const WATCH: Record<string, BrainState> = {
  // ---- its round, or its post ----
  idle: {
    enter(b) { b.done(); b.mem.wait = 0; b.mem.to = undefined; b.mem.glance = b.g.range(2, 5) },
    tick(b, dt) {
      const to = next(b); if (to) return to; const e = b.e, S = b.stops, M = b.mem; if (!e._legs) return
      if (M.wait > 0) { M.wait -= dt; M.stood += dt; e.legs.stop(); if (M.wait > 9) guards(b, dt, M.mid); else about(b, dt, M.mid, M.stood); if (M.wait <= 0) { ahead(b); if (S.length) M.at = (M.at + 1) % S.length } return }
      if (S.length) {
        // Whoever comes back from somewhere goes on at the nearest place of the round.
        if (M.to === undefined) { M.to = 0; let near = Infinity; S.forEach((s, i) => { const d = e.dist(s.at) + (i === M.at ? -2 : 0); if (d < near) { near = d; M.at = i } }) }
        const s = S[M.at]; if (e.dist(s.at) < 0.75 || e.legs.short && b.t > 1) { M.stood = 0; M.mid = s.yaw ?? e.yaw; M.wait = s.wait ?? (S.length > 1 || s.yaw !== undefined ? b.g.range(2, 4) : 1e9); if (M.wait <= 0) M.at = (M.at + 1) % S.length; e.stop(); return }
        e.goTo(s.at, { near: 0.5, speed: pace(b) })
      } else if (b.o.roam) { e.wander(b.o.roam, { at: b.home, rest: [2, 6], speed: pace(b) }) } else if (e.dist(b.home) > 0.9) { e.goTo(b.home, { near: 0.5, speed: pace(b) }) } else { guards(b, dt, b.homeYaw); return }
      // A glance to the side while it walks.
      M.glance -= dt; turns(b, M.glance < 0 ? (Math.floor(b.t) + e.id) % 2 ? 0.8 : -0.8 : 0, dt); if (M.glance < -1.1) M.glance = b.g.range(3, 6)
    },
    exit: ahead,
  },
  // ---- something is wrong: a moment to get out of its sight, then it goes there ----
  look: {
    enter(b) { b.e._legs?.stop(); b.mem.there = 0; (b.mem.goal ??= new Vector3()).copy(b.last) },
    tick(b, dt) {
      const to = b.level === 'calm' ? 'idle' : next(b); if (to && to !== 'look') return to; const e = b.e, s = b.senses, M = b.mem; if (b.t < 20) s.since = b.g.time
      if (M.goal.distanceTo(b.last) > 1.5) { M.goal.copy(b.last); if (M.there) { M.there = 0; b.t = 0 } }
      // One who thinks to have seen something watches first; a noise, a door or a dead lamp make it go.
      if (b.t < (s.why === 'sight' ? 1.7 : 0.9) || b.sees || !e._legs) { e._legs?.stop(); b.face(b.last, 5); return }
      if (!M.there) { if (e.dist(b.last) > 1.5 && b.t < 17) { e.goTo(b.last, { near: 1.3, speed: pace(b) * 1.25 }); if (!e.legs.short || b.t < 1.5) return } M.there = 0.01; M.mid = e.yaw; e.legs.stop(); mends(b) }
      M.there += dt; about(b, dt, M.mid, M.there); if (M.there > 3.2) { s.set('calm'); return 'idle' }
    },
    exit: ahead,
  },
  // ---- it knew where somebody was, and looks for them, away from where the others look ----
  search: {
    enter(b) { b.mem.spots = 0; b.mem.goal = undefined; b.mem.pause = 0 },
    tick(b, dt) {
      const to = b.level === 'calm' ? 'idle' : next(b); if (to && to !== 'search') return to; const e = b.e, M = b.mem
      if (M.pause > 0) { M.pause -= dt; M.stood += dt; about(b, dt, M.mid, M.stood); return }
      M.goal ??= M.spots ? corner(b) : b.last.clone().addScaledVector(b.senses.heading, 0.5)
      if (!M.goal || e.dist(M.goal) < 1.3 || e.legs.short && b.t > 1) { M.goal = undefined; M.spots++; M.pause = b.g.range(1, 1.9); M.stood = 0; M.mid = e.yaw; e.stop(); if (M.spots > 4 && b.alarm?.level !== 'search' && b.alarm?.level !== 'alert') b.senses.set('calm'); return }
      ahead(b); e.goTo(M.goal, { near: 1.2, speed: M.spots ? pace(b) * 1.3 : undefined })
    },
    exit: ahead,
  },
  /** The fight of its kind, unless whoever it is after has just stepped into a locker before its eyes. */
  fight(b, dt) { if (b.mem.nook && !b.sees) return 'open'; const f = b.def.states.fight; return (typeof f === 'function' ? f : f?.tick)?.(b, dt) },
  // ---- it saw somebody step in there ----
  open: {
    enter(b) { b.mem.hand = 0 },
    tick(b, dt) {
      const n = b.mem.nook as Entity | undefined, H = n?.data.$hideout; if (!n?.alive || !H || b.sees) { b.mem.nook = undefined; return b.level === 'alert' ? 'fight' : 'search' }
      b.senses.seenAt = b.g.time - 1; b.last.copy(n.pos); const e = b.e, d = e.dist(n); if (d > 2.4 && b.t < 12 || !b.mem.hand && d > 1.7 && !e.legs.short) { e.goTo(n, { near: 1.5 }); return }
      if (!b.mem.hand) { e.legs.stop(); act(e, 'interact', { seconds: 0.8 }) } b.mem.hand += dt; b.face(n, 8); if (b.mem.hand < 0.7) return
      const who = H.who as Entity | undefined; b.mem.nook = undefined; if (!who) { b.senses.set('lost'); return 'search' } H._find(e); b.senses.tell(who, true, 'sight'); return 'fight'
    },
  },
  // ---- one of its own lies there ----
  wake: {
    enter(b) { b.mem.knee = 0 },
    tick(b, dt) {
      const m = b.mem.mate as Entity | undefined, asleep = (m?.brain?.asleep ?? 0) > 0; if (b.level === 'alert') return 'fight'; if (!m || !asleep && !m.is('corpse')) { b.mem.mate = undefined; return b.level === 'calm' ? 'idle' : 'look' }
      const e = b.e; b.senses.since = b.g.time; if (!b.mem.knee && e.dist(m) > 1.4) { if (b.t < 14 && !(e.legs.short && b.t > 1)) { e.goTo(m, { near: 1.1 }); return } if (e.dist(m) > 2.4) { b.mem.mate = undefined; b.alarm?.warn(m.pos); return 'look' } }
      if (!b.mem.knee) { e.legs.stop(); act(e, 'kneel', { seconds: 1.7 }) } b.mem.knee += dt; b.face(m, 6); if (b.mem.knee < 1.6) return
      b.mem.mate = undefined; if (asleep) m.brain!.wake(e); b.last.copy(m.pos); b.alarm?.warn(m.pos, asleep ? 'caution' : 'search'); if (asleep) return 'look'; b.senses.set('lost'); return 'search'
    },
  },
}
/** Where to look next: somewhere near, far from where it has just been and from where the others look. */
function corner(b: Brain): Vector3 | undefined {
  const r = 5 + Math.min(4, b.mem.spots) * 2, busy = b.ai.brains.filter((x) => x !== b && x.state === 'search' && x.mem.goal).map((x) => x.mem.goal as Vector3); let best: Vector3 | undefined, most = -Infinity
  for (let i = 0; i < 5; i++) { const p = b.g.nav.random(b.last, r, { as: b.e }); if (!p) break; const s = Math.min(6, p.distanceTo(b.e.pos)) + Math.min(6, ...busy.map((q) => q.distanceTo(p))); if (s > most) { most = s; best = p } } return best
}
/** It puts right what it came for: shuts the door, switches the lamp on again if that is still there. */
function mends(b: Brain) {
  const o = b.mem.odd as Odd | undefined, x = o?.of as any; b.mem.odd = undefined; if (!o || Math.hypot(o.at.x - b.e.pos.x, o.at.z - b.e.pos.z) > 3.2) return
  if (o.what === 'door') { if (x.alive === false || !x.isOpen) return; x.close() } else if ('enabled' in x) { if (!x.alive) return; x.enabled = true } else { if (x.on || !(x.power > 0)) return /* broken */; x.on = true }
  b.ai.watch.fixed(x); act(b.e, 'interact', { upper: 0.9, seconds: 0.8 }); b.e.emit('fix', x)
}

// ---- taking somebody down from behind ----
/** Can somebody take it down now? Only from behind, and while it does not know that they are there. */
export function open(b: Brain, who: Entity): boolean {
  if (!b.on || !b.e.alive || b.asleep > 0 || !b.o.takedown || b.level === 'alert' && b.senses.unseen < 3 || b.sees) return false
  return Math.abs(angleTo(b.e.yaw + b.senses.turned * 0.5, yawOf(who.pos.x - b.e.pos.x, who.pos.z - b.e.pos.z))) > 1.75
}
/** Does it, or fails: then it knows. */
export function takes(b: Brain, who: Entity): boolean {
  const e = b.e, w = who as any; if (!open(b, who) || e.dist(who) > 2.2) { if (b.on && !(b.asleep > 0) && e.dist(who) < 3) b.senses.tell(who, true, 'touch'); return false }
  who.face(e); if ('rooted' in w) w.rooted = Math.max(w.rooted, 0.7); const near = w._bodied && (e as any)._bodied && w._rules.makes?.(e, 'takes_down', 'taken_down'); b.grasped = b.g.time + 0.3; if (!near) act(who, w.holding?.('right') ? 'stab' : 'punch', { seconds: 0.65 }); b.daze(0.6); e._legs?.stop(); if ('rooted' in e) (e as any).rooted = 0.6; b.g.sfx?.('whoosh', { at: e, volume: 0.35 })
  b.g.after(0.22, () => { if (!e.alive) return; b.g.sfx?.('hit', { at: e, volume: 0.5, pitch: 0.8 }); if (b.o.takedown === 'kill') e.die({ amount: e.hp, from: who, kind: 'takedown' }); else b.sleep(b.o.sleeps ?? 45, near ? 0.68 : 0); b.g.ai.noise(e, 3, who); who.emit('takedown', e); e.emit('taken', who) }); return true
}

// ---- what is not as it was ----
interface Odd { what: Notice; of: object; at: Vector3; /** Who looks after it. */ known?: Brain; /** How often somebody went there. */ tries: number }
interface Glim { burns: boolean; at: number }
/** What one hears when one of them wonders, and when it is sure. */
const HUH: RecipeOptions = { volume: 0.2, room: 0.25, layers: [{ body: 'piano', freq: 196, seconds: 0.5, ring: 0.45, hit: 0.0035 }, { body: 'piano', freq: 233, delay: 0.12, seconds: 0.7, ring: 0.6, hit: 0.0035 }] }
const SEEN: RecipeOptions = { volume: 0.3, room: 0.3, layers: [{ wave: 'saw', freq: 587, seconds: 0.8, attack: 0.008, hold: 0.1, fade: 2, unison: [3, 0.22], filter: 'low', cutoff: 4200, cutoffTo: 700, volume: 0.5 }, { wave: 'saw', freq: 415, seconds: 0.8, attack: 0.008, hold: 0.1, fade: 2, unison: [3, 0.22], filter: 'low', cutoff: 3600, cutoffTo: 600, volume: 0.45 }, { body: 'skin', freq: 74, seconds: 0.5, hit: 0.003, volume: 0.9 }] }
/** Keeps what guards may stumble on: who lies on the ground, which doors stand open, which lamps have gone out. */
export class Watch {
  readonly odd: Odd[] = []; private lamps = new Map<object, Glim>(); private looked = false; private cried = -9
  constructor(readonly ai: Ai) {}
  reset() { this.odd.length = 0; this.lamps.clear(); this.looked = false; this.cried = -9 }
  private get g() { return this.ai.g }
  private keen() { return this.ai.brains.filter((b) => b.keen && b.on && b.e.alive && !(b.asleep > 0)) }
  add(what: Notice, of: object, at: Vector3) { if (!this.odd.some((o) => o.of === of)) this.odd.push({ what, of, at: at.clone(), tries: 0 }) }
  /** Whoever puts a lamp out again is noticed again. */ fixed(of: object) { const l = this.lamps.get(of); if (l) { l.burns = true; l.at = -99 } }
  drop(of: object) { const i = this.odd.findIndex((o) => o.of === of); if (i >= 0) this.odd.splice(i, 1) }
  /** @internal */ listen() {
    const { g } = this, ai = this.ai, any = () => ai.brains.some((b) => b.keen), foe = (by: unknown) => by instanceof Entity && ai.brains.some((b) => b.keen && b.hostile(by))
    g.on('death', (e: Entity) => { if (any() && e.team && ai.brains.some((b) => b.keen && b.e.team === e.team)) this.add('body', e, e.pos) })
    g.on('alert', (e: Entity, level: string) => { const b = e.brain; if (!b?.keen || !b.o.signs || level !== 'suspicious' && level !== 'alert') return; if (level === 'alert') { if (g.time - this.cried < 1.5) return; this.cried = g.time } g.sfx?.(level === 'alert' ? SEEN : HUH, { at: e }) })
    // A door that opens is heard, and one that is left open is seen.
    g.on('open', (d: Entity, by: unknown) => { if (!d.is?.('door') || !any() || !foe(by)) return; ai.noise(d.pos, 6, by as Entity, 'door', (b) => b.keen); if ((d as any).auto === false) this.add('door', d, d.pos) }); g.on('close', (d: Entity) => this.drop(d))
    g.on('hide', (c: Entity, i: any) => { if (i?.inside) for (const b of this.keen()) if (b.target === c && b.hostile(c) && b.senses.unseen < 1.2 && b.e.dist(c) < 22) b.mem.nook = i.place })
  }
  tick() {
    const { g, odd } = this, now = g.clock.tick; if (now % 6) return; const keen = this.keen().filter((b) => b.o.minds); if (!keen.length) return; if (now % 12 === 0) this.lights(keen)
    for (let i = odd.length - 1; i >= 0; i--) { const o = odd[i], e = o.of as Entity; if (o.what === 'body' && !(g.entities.includes(e) && ((e.brain?.asleep ?? 0) > 0 || !e.alive))) odd.splice(i, 1); else if (o.known && !(o.known.on && o.known.e.alive && !(o.known.asleep > 0)) || o.what === 'door' && o.known && o.known.mem.odd !== o) { o.known = undefined; if (o.tries > 2) odd.splice(i, 1) } }
    if (odd.length) for (const b of keen) { if (Math.floor(now / 6 + b.e.id) % 4 || b.level === 'alert' || b.mem.mate) continue; const o = odd.find((o) => !o.known && this.sees(b, o)); if (!o) continue; o.known = b; o.tries++; if (o.what === 'body') b.mem.mate = o.of; else b.mem.odd = o; b.senses.wonder(o.what, o.at, o.of instanceof Entity ? o.of : undefined) }
  }
  private sees(b: Brain, o: Odd): boolean {
    const e = b.e, body = o.what === 'body', at = body ? (o.of as Entity).pos : o.at, dx = at.x - e.pos.x, dz = at.z - e.pos.z, d = Math.hypot(dx, dz); if (o.of === e || body && (o.of as Entity).team !== e.team || d > b.o.sight || Math.abs(angleTo(e.yaw + b.senses.turned, yawOf(dx, dz))) > b.o.fov / 2) return false
    if (d > (body ? b.o.sight * byLight(this.g.lit(at)) * 0.9 : Math.min(12, b.o.sight * 0.75))) return false; _a.set(e.pos.x, e.pos.y + ((e as any).eye ?? 1.5), e.pos.z)
    const m = Math.max(0, d - (body ? 0.3 : 0.6)) / Math.max(d, 1e-3); return this.g.physics.clear(_a, _b.set(e.pos.x + dx * m, at.y + (body ? 0.35 : 1.2), e.pos.z + dz * m), NOBODY)
  }
  /** A lamp that goes out is noticed by whoever is near it; when all go out at once, everybody looks round. */
  private lights(keen: Brain[]) {
    const { g } = this, out: { at: Vector3; range: number; of: object }[] = [], see = (of: object, burns: boolean, at: Vector3, range: number) => { const l = this.lamps.get(of); if (!l) { this.lamps.set(of, { burns, at: -99 }); return } if (l.burns === burns) return; if (!burns && g.time - l.at > 20 /* not one that blinks */) out.push({ at, range, of }); l.burns = burns; l.at = g.time }
    for (const l of g.render.lamps) if (!l.on && !l._looks) see(l, l.alive && l.enabled && l.power > 0.05, l.pos, l.range); for (const [of, l] of this.lamps) if (l.burns && 'enabled' in of && !(of as any).alive) see(of, false, (of as any).pos, (of as any).range)
    for (const L of (g as any)._levels?.() ?? []) for (const l of L.lamps) see(l, l.on && l.power > 0.05 && (l.always || (l.backup ? L.power < 0.45 : L.power > 0.12)), l.pos, l.range)
    if (!this.looked) { this.looked = true; return } if (!out.length) return
    if (out.length > 3) { for (const b of keen) if (b.level === 'calm' && out.some((o) => o.at.distanceTo(b.e.pos) < o.range * 1.3)) b.senses.wonder('lamp', _a.copy(b.e.pos).addScaledVector(b.e.forward, 3)); return }
    for (const o of out) {
      let best: Brain | undefined, d = Math.min(16, o.range * 1.4); for (const b of keen) { const q = Math.hypot(o.at.x - b.e.pos.x, o.at.z - b.e.pos.z); if (q < d && b.level !== 'alert' && g.physics.clear(_a.set(b.e.pos.x, b.e.pos.y + 1.6, b.e.pos.z), _b.copy(o.at).lerp(_a, 0.45 / Math.max(0.5, o.at.distanceTo(_a))), NOBODY)) { d = q; best = b } }
      if (best) { best.mem.odd = { what: 'lamp', of: o.of, at: o.at, tries: 0 }; best.senses.wonder('lamp', _a.set(o.at.x, best.e.pos.y, o.at.z)) }
    }
  }
}
