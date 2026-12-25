// One's own hero, ahead of the world. In lockstep a button counts once the host has put it in order, on a poor line a third of a second after it was pressed. So that what one does shows at
// once, the hero of this device is played on by itself: from where the world has brought it, through all that was pressed since, by its own rules. Only pictures show that, and the world never
// hears of it. Where the world decides otherwise, the hero begins again from there, and the picture is led over softly.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { Character } from '../../char/character'
import { gearOf } from '../../char/skills'
import { Entity, unnumbered } from '../../core/entity'
import { angleTo } from '../../core/math'
import { HZ, STEP } from '../../core/time'
import { Memory, type Page } from './memory'

/** A hero as far as it matters here: a character, a creature, a vehicle, or something the game moves by itself. */
type Hero = Entity & { _move?(dt: number): void; _after?(dt: number): void; steers?: boolean; _route?: unknown; doing?: string; grounded?: boolean; player?: unknown; mover?: { ignore?: (e: Entity) => boolean; strength: number; ground?: Entity } }
/** Where somebody is: on something that moves by itself, seen from that. */
interface Place { on?: Entity; pos: Vector3; vel: Vector3; yaw: number; how: string }
/** One input of this device, and where it has brought the hero. */
interface Step { seq: number; f: Uint8Array; there?: Place }

/** Metres that are as good as none; up to where it is only moved along; and from where on it was put somewhere else. */
const SAME = 0.004, NUDGE = 0.6, FAR = 3
/** Steps between two new beginnings at the least, and how fast a correction fades, by e in so many shares of a second. */
const REST = 4, FADE = 10
/** While it is played on nobody is told, nothing shakes and nothing flashes. */
const HUSH = ['emit', '_emit', 'hitstop', 'slowmo', 'flash', 'explode', 'shockwave', 'rush', 'telegraph', '_strikes'] as const
const _d = new Vector3(), _v = new Vector3(), none = () => undefined
const placeOf = (e: Hero): Place => { const on = e.mover?.ground, moves = on?.alive && (on.body?.kind ?? 'static') !== 'static' ? on : undefined, pos = e.pos.clone(); if (moves) pos.sub(moves.pos); return { on: moves, pos, vel: e.vel.clone(), yaw: e.yaw, how: `${e.doing ?? ''}${e.grounded ?? ''}` } }

export class Ahead {
  /** How it goes, for ./geco hub: inputs that are under way, how often it began again or was moved along, and the metres it was off at most. */ readonly stats = { ahead: 0, steps: 0, again: 0, nudged: 0, most: 0 }
  private e?: Hero; private mem?: Memory; private sure?: Page[]; private then?: Page[]; private steps: Step[] = []; private last?: Step; private begun = -99; /** What is left of the last correction. */ private readonly off = new Vector3()
  /** How a hero that the game itself moves follows the stick: metres a second for a whole push, and how certain that is, 0 to 1. */ private gain = 0; private certain = 0
  constructor(readonly g: Game) {
    // The world comes later to what was heard already: there its steps are silent.
    const step = g._step.bind(g), fight = g._fight, frame = g._frame.bind(g); g._step = (e, dt) => this.once(e, () => step(e, dt)); g._fight = (e, dt) => this.once(e, () => fight(e, dt)); g._frame = (dt, alpha, draw) => this.show(dt, () => frame(dt, alpha, draw))
  }
  private once(e: Entity, fn: () => void) { if (e !== this.e || !this.then) { fn(); return } const back = lend(this.g, { sfx: () => this.silent(), fx: none }); try { fn() } finally { back() } }
  private readonly sfx = (() => { let own: Game['sfx'] | undefined; return () => own ??= this.g.sfx })()
  private silent() { return this.sfx()(false) }

  // ---- from step to step ----
  /** An input of this device, on its way to the host. */
  press(seq: number, f: Uint8Array) { this.steps.push({ seq, f }); if (this.steps.length > 90) this.steps.shift() }
  /** May it be played on? Not whoever is carried, led by the game, or hangs on something that swings and rolls with them. */
  private fits(e: Hero) { const { g } = this; return e.alive && !e.parent && !e._route && e.steers !== false && !g.filming && !g.paused && !/^(rope|rail|zip)$/.test(e.doing ?? '') && (e._move ? e.player === g.player : this.certain > 0.7) }
  /** The world has taken a step, and has used our inputs up to that number by now. */
  follow(used: number) {
    const { g } = this, p = g.player, e = (p.local && !p.bot ? p.entity : undefined) as Hero | undefined
    if (e !== this.e) { this.sure = this.then = this.last = undefined; this.off.set(0, 0, 0); this.e = e; this.gain = this.certain = 0; this.mem = e && new Memory(g, [e, p.input, ...gearOf(g).climb.flatMap((c) => c.swing ? [c.swing] : [])]) }
    for (const s of this.steps) if (s.seq === used) this.last = s; this.steps = this.steps.filter((s) => s.seq > used); if (!e || !this.mem) return; if (!e._move) this.learn(e, p.input.dir)
    const M = this.mem, now = placeOf(e), was = this.last?.there; if (!this.fits(e)) { if (this.then) this.leave(e); return }
    this.sure = M.take(); const { stats } = this; stats.steps++; stats.ahead = this.steps.length
    const by = _d.subVectors(now.pos, was?.pos ?? now.pos), far = was && was.on === now.on ? by.length() : Infinity, alike = far < NUDGE && was!.how === now.how && was!.vel.distanceTo(now.vel) < 0.05 + far * 3 && Math.abs(angleTo(was!.yaw, now.yaw)) < 0.02 + far
    if (this.then && alike) {
      M.give(this.then); if (far > SAME) { e.pos.add(by); e._p0.add(by); this.off.sub(by); for (const s of this.steps) s.there?.pos.add(by); was!.pos.copy(now.pos); stats.nudged++ }
    } else if (this.then && far < FAR && g.clock.tick - this.begun < REST) M.give(this.then)
    else {
      const shown = this.then && [...this.steps].reverse().find((s) => s.there), old = shown?.there!.pos.clone(), on = shown?.there!.on; this.begun = g.clock.tick; stats.again++; if (this.last) this.last.there = now
      const again = this.steps.filter((s) => s.there || !this.then); this.aside(false, () => { for (const s of again) this.run(s, s.seq - used) })
      if (old && shown) { this.off.add(old).sub(shown.there!.pos); if (shown.there!.on !== on) this.off.add(on?.pos ?? _v.set(0, 0, 0)).sub(shown.there!.on?.pos ?? _v.set(0, 0, 0)) } stats.most = Math.max(stats.most, this.off.length()); if (this.off.length() > FAR) this.off.set(0, 0, 0)
    }
    const fresh = this.steps.filter((s) => !s.there); if (fresh.length) this.aside(true, () => { for (const s of fresh) this.run(s, s.seq - used) }); this.then = M.take(); M.give(this.sure)
  }
  /** It cannot be played on just now: the picture goes back to where the world has it. */
  private leave(e: Hero) { _v.copy(e.pos); this.mem!.give(this.then!); this.off.add(e.pos).sub(_v); this.mem!.give(this.sure!); this.then = undefined; for (const s of this.steps) s.there = undefined; if (this.off.length() > FAR) this.off.set(0, 0, 0) }

  /** One input more, on top of what it is now; n: so many steps after the world. */
  private run(s: Step, n: number) {
    const { g } = this, e: Entity & Hero = this.e!, p = g.player, c = g.clock, { time, tick } = this.at; c.time = time + n * STEP; c.tick = tick + n; e._keep(); e.age += STEP; if (e.safe > 0) e.safe -= STEP; p.input._apply(new DataView(s.f.buffer, s.f.byteOffset))
    if (e instanceof Character) g._fight(e, STEP); if (e._move) e._move(STEP); else this.pace(e, p.input.dir); if (e.body?.kind === 'dynamic') { this.carry(e); (e as Hero)._after?.(STEP) } s.there = placeOf(e)
  }
  private at = { time: 0, tick: 0 }
  /** Does it so that nothing but the hero notices: nobody hears of it or is hurt by it, no dice fall, no timer is set, nothing new stays. loud: it is heard and sends up its dust, for the first time. */
  private aside(loud: boolean, fn: () => void) {
    const { g } = this, e = this.e!, c = g.clock, m = e.mover, dice = g.rng.state, forget = c.mark(), n = g.entities.length, skip = m?.ignore, { body } = e; this.at = { time: c.time, tick: c.tick }
    const back = [lend(g, { ...Object.fromEntries(HUSH.map((k) => [k, none])), ...(loud ? {} : { sfx: () => this.silent(), fx: none, trail: none }) }), lend(e, { emit: none, ...(body ? { body: Object.create(body, { colliders: { value: [] }, impulse: { value: none }, force: { value: none }, twist: { value: none } }) } : {}) }), lend(Entity.prototype, { hurt: () => 0, heal: none, die: none, push(this: Entity, v: any) { if (this === e) push.call(this, v) } })], { push } = Entity.prototype
    if (!loud) back.push(lend(g.player.input, { rumble: none })); if (m) m.ignore = (o) => skip?.(o) || o.body?.kind === 'dynamic' && o.body.mass < m.strength // what it would shove is not shoved twice
    try { unnumbered(fn) } finally { for (const f of back.reverse()) f(); if (m) m.ignore = skip; c.time = this.at.time; c.tick = this.at.tick; forget(); g.rng.state = dice; for (const x of g.entities.slice(n)) g._remove(x, true) }
  }
  /** What the physics library does for a loose body in the world is done by hand: it falls, and slides along what is in the way. */
  private carry(e: Hero) {
    const P = this.g.physics, { R, world } = P, real = this.sure!.find((x) => x.o === e)!, body = real.was[real.keys!.indexOf('body')] as Entity['body'], c = body?.colliders[0]; if (!c) return; e.vel.y -= P.gravity * body!.rb.gravityScale() * STEP
    let left = STEP; for (let k = 0; k < 3 && left > 1e-5; k++) {
      const from = _v.copy(c.translationWrtParent() as Vector3 ?? _v.set(0, 0, 0)).applyQuaternion(e.quat).add(e.pos), h = world.castShape(from, e.quat, e.vel, c.shape, 0.005, left, false, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, body!.rb, (o) => { const x = P.owners.get(o.handle); return !x || x.body?.kind !== 'dynamic' })
      if (!h) { e.pos.addScaledVector(e.vel, left); return } const go = Math.max(0, h.time_of_impact), n = _d.copy(h.normal1 as Vector3), into = e.vel.dot(n); e.pos.addScaledVector(e.vel, go); left -= go; if (into < 0) e.vel.addScaledVector(n, -into); else { e.pos.addScaledVector(e.vel, left); return }
    }
  }

  // ---- who is moved by the game itself ----
  /** Does it go where the stick points, and how fast? */
  private learn(e: Hero, dir: Vector3) { const vx = (e.pos.x - e._p0.x) * HZ, vz = (e.pos.z - e._p0.z) * HZ, l = Math.hypot(dir.x, dir.z), s = Math.hypot(vx, vz); if (l < 0.3) return; const with_ = s > 0.3 && (vx * dir.x + vz * dir.z) / (l * s) > 0.97; this.certain += (+with_ - this.certain) * 0.06; if (with_) this.gain = Math.max(this.gain * 0.998, s / l) }
  private pace(e: Hero, dir: Vector3) { const k = 1 - Math.exp(-13 * STEP), loose = e.body?.kind === 'dynamic'; if (this.speed.lengthSq() === 0) this.speed.copy(e.vel); this.speed.x += (dir.x * this.gain - this.speed.x) * k; this.speed.z += (dir.z * this.gain - this.speed.z) * k; if (loose) { e.vel.x = this.speed.x; e.vel.z = this.speed.z } else { e.pos.x += this.speed.x * STEP; e.pos.z += this.speed.z * STEP } }
  private readonly speed = new Vector3()

  // ---- what is seen ----
  /** While a picture is made the hero is where the buttons have brought it. What the picture itself changes stays. */
  private show(dt: number, frame: () => void) {
    const { e, mem: M, off, then, sure } = this; if (!e || !M || !then && off.lengthSq() === 0) { frame(); return } off.multiplyScalar(Math.exp(-FADE * dt)); if (off.lengthSq() < 1e-6) off.set(0, 0, 0)
    const place = e._place, back = lend(e, { _place: (alpha: number) => { place.call(e, alpha); e._ob.position.add(off) } }); if (then) M.give(then); try { frame() } finally { back(); if (then) { M.learn(then); M.give(sure!) } }
  }
}
/** Puts other functions in the place of some, until what it gives back is called. */
function lend(o: object, by: Record<string, unknown>): () => void {
  const was = Object.keys(by).map((k) => [k, Object.getOwnPropertyDescriptor(o, k)] as const); for (const k in by) Object.defineProperty(o, k, { value: by[k], writable: true, configurable: true, enumerable: was.find((x) => x[0] === k)![1]?.enumerable ?? false })
  return () => { for (const [k, d] of was) if (d) Object.defineProperty(o, k, d); else delete (o as Record<string, unknown>)[k] }
}
