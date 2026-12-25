// One's own hero, ahead of the world. In lockstep a button counts once the host has put it in order, on a poor line half a second after it was pressed. So that what one does shows at
// once, the hero of this device is played on by itself: from where the world has brought it, through all that was pressed since, by its own rules. Only pictures and sounds tell of that, and
// the world never hears of it. Where the world decides otherwise, the hero begins again from there, and the picture is led over softly.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { Character } from '../../char/character'
import { gearOf } from '../../char/skills'
import { unnumbered, type Entity } from '../../core/entity'
import { angleTo } from '../../core/math'
import { STEP } from '../../core/time'
import type { Body } from '../../physics/physics'
import { Habit } from './habit'
import { Memory, type Page } from './memory'

/** A hero as far as it matters here: a character, a creature, a vehicle, or something the game moves by itself. */
type Hero = Entity & {
  _move?(dt: number): void; _after?(dt: number): void; steers?: boolean; _route?: unknown; player?: unknown; mover?: { ignore?: (e: Entity) => boolean; strength: number; ground?: Entity }
  doing?: string; grounded?: boolean; blocking?: boolean; crouching?: boolean; pace?: number; speed?: number; jumpHeight?: number; anim?: { actions: { clip: { name: string }; ending: boolean }[] }; /** Its step is code of the game, which may remember things that nobody can give back. */ _blind?: boolean
}
/** Where somebody is: on something that moves by itself, seen from that. how: what else has to be the same for two of them to be alike. */
interface Place { on?: Entity; pos: Vector3; vel: Vector3; yaw: number; how: string }
/** One input of this device, and where it has brought the hero. */
interface Step { seq: number; f: Uint8Array; there?: Place; /** What was told of it: events that have been seen and heard. */ told?: Set<string> }

/** Metres that are as good as none; up to where it is only moved along; and from where on it was put somewhere else. */
const SAME = 0.004, NUDGE = 0.6, FAR = 3
/** Steps between two new beginnings at the least, and at the most, for what the world has changed without a trace; and how fast a correction fades, by e in so many shares of a second. */
const REST = 4, LONG = 60, FADE = 10
/** So many steps after something was shown the world may still come to it; and in so many seconds a shot gets from where the hero is seen to its own way. */
const LATE = 20, AWAY = 0.35
/** What tells of a hero's step, and what reaches beyond the hero. */
const SHOWS = ['sfx', 'fx', 'trail', 'shake', 'flash', 'rush', 'decal'] as const, REACHES = ['hitstop', 'slowmo', 'explode', 'shockwave', 'telegraph', '_strikes'] as const
const _d = new Vector3(), _v = new Vector3()
/** Takes every call and every question, and nothing comes of it. */
const NOTHING: any = new Proxy(() => NOTHING, { get: (_, k) => k === 'then' || typeof k === 'symbol' ? undefined : NOTHING, set: () => true })
/** Has some functions of the game do nothing until what it gives back is called; with SHOWS neither controller nor camera shake either. */
function mute(g: Game, names: readonly string[]): () => void {
  const list = names.map((k): [any, string] => [g, k]); if (names.includes('sfx')) { const { input, camera } = g.player; list.push([input, 'rumble'], [camera, 'kick'], [camera, 'shake'], [camera, 'punch']) } const was = list.map(([o, k]) => o[k])
  list.forEach(([o, k], i) => { if (was[i]) o[k] = NOTHING }); return () => list.forEach(([o, k], i) => { if (was[i]) o[k] = was[i] })
}
function placeOf(e: Hero): Place {
  const on = e.mover?.ground, moves = on?.alive && (on.body?.kind ?? 'static') !== 'static' ? on : undefined, pos = e.pos.clone(); if (moves) pos.sub(moves.pos)
  return { on: moves, pos, vel: e.vel.clone(), yaw: e.yaw, how: `${e.doing} ${e.grounded} ${e.hp} ${e.speed} ${e.pace} ${e.jumpHeight} ${e.blocking} ${e.crouching} ${e.anim?.actions.map((a) => a.ending ? '' : a.clip.name).join()}` }
}

export class Ahead {
  /** How it goes, for ./geco hub: inputs that are under way, how often it began again or was moved along, and the metres it was off at most. */ readonly stats = { ahead: 0, steps: 0, again: 0, nudged: 0, most: 0 }
  private e?: Hero; private mem?: Memory; private sure?: Page[]; private then?: Page[]; private steps: Step[] = []; private last?: Step; private begun = -99; /** What is left of the last correction. */ private readonly off = new Vector3()
  private habit = new Habit(); private on = false; private drawing = false; private real?: Body; private hollow?: Body; private after?: (dt: number) => void; private away?: () => void; private told: Step[] = []; private used = 0; /** Number of the last thing that was there. */ private newest = 0
  constructor(readonly g: Game) {
    const step = g._step.bind(g), fight = g._fight, arms = g._arms, frame = g._frame.bind(g); g._step = (e, dt) => this.once(e, () => step(e, dt)); g._fight = (e, dt) => this.once(e, () => fight(e, dt)); g._arms = (p, c, dt) => this.once(c, () => arms(p, c, dt)); g._frame = (dt, alpha, draw) => this.show(dt, () => frame(dt, alpha, draw))
  }
  /** The world comes later to what was seen and heard already: there the hero's steps are silent, but for what nobody has foreseen and for what the game itself makes of them. */
  private once(e: Entity, fn: () => void) {
    if (e !== this.e || !this.then) { fn(); return } const { g } = this; let loud = mute(g, SHOWS)
    g._echo = (event, who, shows, run) => { if (shows && who === e && this.told.some((s) => Math.abs(s.seq - this.used) < LATE && s.told!.has(event))) return; loud(); try { run() } finally { loud = mute(g, SHOWS) } }; try { fn() } finally { loud(); g._echo = undefined }
  }

  // ---- from step to step ----
  /** An input of this device, on its way to the host. */
  press(seq: number, f: Uint8Array) { this.steps.push({ seq, f }); if (this.steps.length > 90) this.steps.shift() }
  /** Somebody else is the hero now. */
  private meet(e?: Hero) {
    this.away?.(); this.e = e; this.sure = this.then = this.last = this.mem = this.hollow = this.away = undefined; this.off.set(0, 0, 0); this.habit = new Habit(); this.on = false; if (!e) return
    const { g } = this, place = e._place, after = this.after = e._after, { body } = e; this.told = []; this.mem = new Memory(g, [e, g.player.input, ...(e._blind === false ? [e.data] : []), ...gearOf(g).climb.flatMap((c) => c.swing ? [c.swing] : [])])
    if (body) this.hollow = Object.create(body, Object.fromEntries(([['colliders', []], ['impulse', NOTHING], ['force', NOTHING], ['twist', NOTHING]] as const).map(([k, value]) => [k, { value }])))
    e._place = (alpha) => { place.call(e, alpha); if (this.drawing) e._ob.position.add(this.off) }; if (after) e._after = (dt) => this.once(e, () => after.call(e, dt)); this.away = () => { delete (e as Partial<Hero>)._place; delete e._after }
  }
  /** May it be played on? Not whoever is carried, led by the game, or hangs on something that swings and rolls with them; and of those whom the game itself moves only who goes where the stick points. */
  private fits(e: Hero) {
    const { g, habit: h } = this; if (!e.alive || e.parent || e._route || e.steers === false || g.filming || g.paused || /^(rope|rail|zip)$/.test(e.doing ?? '')) return false
    return e._move && !e._blind ? e.player === g.player : this.on = h.sure > (this.on ? 0.4 : 0.7)
  }
  /** The world has taken a step, and has used our inputs up to that number by now. */
  follow(used: number) {
    const { g, stats } = this, p = g.player, e = (p.local && !p.bot ? p.entity : undefined) as Hero | undefined; if (e !== this.e) this.meet(e); this.used = used
    for (const s of this.steps) if (s.seq === used) this.last = s; this.steps = this.steps.filter((s) => s.seq > used); const M = this.mem; if (!e || !M) return
    if (!e._move || e._blind) this.habit.see(e, p.input.dir); if (!this.fits(e)) { if (this.then) this.leave(e, M); return }
    const sure = this.sure = M.take(), now = placeOf(e), was = this.last?.there; stats.steps++; stats.ahead = this.steps.length
    const by = _d.subVectors(now.pos, was?.pos ?? now.pos), far = was && was.on === now.on ? by.length() : Infinity, age = g.clock.tick - this.begun, alike = far < NUDGE && was!.how === now.how && was!.vel.distanceTo(now.vel) < 0.05 + far * 3 && Math.abs(angleTo(was!.yaw, now.yaw)) < 0.02 + far
    if (this.then && (alike ? age < LONG : far < FAR && age < REST)) {
      M.give(this.then); if (alike && far > SAME) { e.pos.add(by); e._p0.add(by); this.off.sub(by); for (const s of this.steps) s.there?.pos.add(by); was!.pos.copy(now.pos); stats.nudged++ }
    } else {
      const shown = this.then && [...this.steps].reverse().find((s) => s.there), old = shown?.there!.pos.clone(), on = shown?.there!.on; this.begun = g.clock.tick; stats.again++; if (this.last) this.last.there = now; this.habit.begin()
      const again = this.steps.filter((s) => s.there || !this.then); this.aside(false, () => { for (const s of again) this.run(s, s.seq - used) })
      if (old && shown) { this.off.add(old).sub(shown.there!.pos); if (shown.there!.on !== on) this.off.add(on?.pos ?? _v.set(0, 0, 0)).sub(shown.there!.on?.pos ?? _v.set(0, 0, 0)) } if (this.off.length() > FAR) this.off.set(0, 0, 0); stats.most = Math.max(stats.most, this.off.length())
    }
    const fresh = this.steps.filter((s) => !s.there); if (fresh.length) { M.wear(); this.aside(true, () => { for (const s of fresh) this.run(s, s.seq - used) }); M.keep() } this.then = M.take(); M.give(sure); this.sent(e)
  }
  /** What the hero has shot comes into the world where that has the hero. For the eye it starts where the hero is seen, and finds its own way while it flies. */
  private sent(e: Hero) {
    const { entities: all } = this.g, from = this.newest, tip = this.steps[this.steps.length - 1]?.there; this.newest = all[all.length - 1]?.id ?? from; if (!tip) return
    for (let i = all.length - 1; i >= 0 && all[i].id > from; i--) {
      const x = all[i] as Entity & { o?: { from?: unknown } }; if (x.o?.from !== e) continue; const lead = tip.pos.clone().sub(e.pos), place = x._place; if (tip.on) lead.add(tip.on.pos)
      x._place = (alpha) => { place.call(x, alpha); x._ob.position.addScaledVector(lead, Math.max(0, 1 - x.age / AWAY)) }
    }
  }
  /** It cannot be played on just now: the picture goes back to where the world has it. */
  private leave(e: Hero, M: Memory) { const sure = M.take(); _v.copy(e.pos); M.give(this.then!); this.off.add(e.pos).sub(_v); M.give(sure); M.wear(); this.then = undefined; for (const s of this.steps) s.there = undefined; if (this.off.length() > FAR) this.off.set(0, 0, 0) }

  /** One input more, on top of what it is now; n: so many steps after the world. */
  private run(s: Step, n: number) {
    const { g, at } = this, e = this.e!, who: Entity = e, p = g.player; this.now = s; g.clock.time = at.time + n * STEP; g.clock.tick = at.tick + n; e._keep(); e.age += STEP; if (e.safe > 0) e.safe -= STEP; p.input._apply(new DataView(s.f.buffer, s.f.byteOffset))
    if (e._move && !e._blind) { if (who instanceof Character) { g._fight(who, STEP); g._arms(p, who, STEP); for (const x of who.guns ?? []) x.tick(STEP) } e._move(STEP) } else this.habit.go(e, p.input.dir); if (this.real?.kind === 'dynamic') this.carry(e, this.real); if (!e._blind) this.after?.call(e, STEP); s.there = placeOf(e); if (s.told) { this.told.push(s); while (this.told[0].seq < this.used - LATE) this.told.shift() }
  }
  private at = { time: 0, tick: 0 }; private now?: Step
  /** Does it so that nothing but the hero notices: nobody hears of it or is hurt by it, no dice fall, no timer is set, nothing new stays. loud: for the first time, so it is heard and sends up its dust. */
  private aside(loud: boolean, fn: () => void) {
    const { g } = this, e = this.e!, c = g.clock, m = e.mover, dice = g.rng.state, forget = c.mark(), n = g.entities.length, skip = m?.ignore, { time, tick } = this.at = { time: c.time, tick: c.tick }, back = mute(g, loud ? REACHES : [...REACHES, ...SHOWS])
    this.real = e.body; if (this.hollow) e.body = this.hollow; g._alone = true; g._echo = (event, _, shows, run) => { if (loud && shows) { (this.now!.told ??= new Set()).add(event); run() } }; if (m) m.ignore = (o) => skip?.(o) || o.body?.kind === 'dynamic' && o.body.mass < m.strength // what it would shove is not shoved twice
    try { unnumbered(fn) } finally { back(); g._alone = false; g._echo = undefined; e.body = this.real; if (m) m.ignore = skip; c.time = time; c.tick = tick; forget(); g.rng.state = dice; for (const x of g.entities.slice(n)) g._remove(x, true) }
  }
  /** What the physics library does for a loose body in the world is done by hand: it falls, slides along what is in the way, and shoves what is loose: the heavier, the less that gives way. Whoever stands on legs of their own holds their ground, and goes only as fast as they do anyway. */
  private carry(e: Hero, { rb, mass, colliders: [c] }: Body) {
    const P = this.g.physics, { R, world } = P, v = e.vel, met = new Set<number>(); if (!c) return; v.y -= P.gravity * rb.gravityScale() * STEP; v.multiplyScalar(1 / (1 + rb.linearDamping() * STEP))
    let left = STEP; for (let k = 0; k < 4 && left > 1e-5; k++) {
      const from = _v.copy(c.translationWrtParent() as Vector3 ?? _v.set(0, 0, 0)).applyQuaternion(e.quat).add(e.pos), h = world.castShape(from, e.quat, v, c.shape, 0.005, left, false, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb, (o) => !met.has(o.handle)); if (!h) break
      const go = Math.max(0, h.time_of_impact), n = _d.copy(h.normal1 as Vector3), o = P.owners.get(h.collider.handle), loose = o?.body?.kind === 'dynamic', into = v.dot(n) - (loose ? o!.vel.dot(n) : 0); e.pos.addScaledVector(v, go); left -= go; if (into >= 0) break
      if (loose) met.add(h.collider.handle); v.addScaledVector(n, -into * (loose && !o!.actor ? o!.body!.mass / (o!.body!.mass + mass) : 1))
    } e.pos.addScaledVector(v, left)
  }

  // ---- what is seen ----
  /** While a picture is made the hero is where the buttons have brought it. What the picture itself changes stays. */
  private show(dt: number, frame: () => void) {
    const { e, mem: M, off, then, sure } = this; if (!e || !M || !then && off.lengthSq() === 0) { frame(); return } off.multiplyScalar(Math.exp(-FADE * dt)); if (off.lengthSq() < 1e-6) off.set(0, 0, 0)
    this.drawing = true; if (then) { M.give(then); M.wear() } try { frame() } finally { this.drawing = false; if (then) { M.learn(then); M.keep(); M.give(sure!) } }
  }
}
