// One's own hero, ahead of the world. In lockstep a button counts once the host has put it in order, on a poor line half a second after it was pressed. So that what one does shows at
// once, the hero of this device is played on by itself: from where the world has brought it, through all that was pressed since, by its own rules. Only pictures and sounds tell of that, and
// the world never hears of it. Where the world decides otherwise, the hero begins again from there, and the picture is led over softly.
import type { Collider, Ray, RayColliderIntersection, Vector } from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { footingOf } from '../../ai/footing'
import { Character } from '../../char/character'
import { gearOf, type Nimble } from '../../char/skills'
import { casterOf, type Caster } from '../../kit/ability'
import { unnumbered, type Entity } from '../../core/entity'
import { angleTo } from '../../core/math'
import { STEP } from '../../core/time'
import { Body } from '../../physics/physics'
import { Habit } from './habit'
import { carry } from './loose'
import { Memory, type Page } from './memory'

/** A hero as far as it matters here: a character, a creature, a vehicle, or something the game moves by itself. */
type Hero = Entity & {
  _move?(dt: number): void; _after?(dt: number): void; steers?: boolean; _route?: unknown; player?: unknown; mover?: { ignore?: (e: Entity) => boolean; strength: number; ground?: Entity; blown?: Vector3 }
  doing?: string; grounded?: boolean; blocking?: boolean; crouching?: boolean; pace?: number; speed?: number; jumpHeight?: number; anim?: { actions: { clip: { name: string }; ending: boolean }[] }; /** Its step is code of the game, which may remember things that nobody can give back. */ _blind?: boolean
}
/** Where somebody is: on something that moves by itself, seen from that. how: what else has to be the same for two of them to be alike. */
interface Place { on?: Entity; pos: Vector3; vel: Vector3; yaw: number; how: string }
/** One input of this device, and where it has brought the hero. */
interface Step { seq: number; f: Uint8Array; there?: Place; /** What was told of it: events that have been seen and heard. */ told?: Set<string> }

/** Metres that are as good as none; up to where it is only moved along; and from where on it was put somewhere else. */
const SAME = 0.004, NUDGE = 0.6, FAR = 3
/** Steps between two new beginnings at the least, and at the most, for what the world has changed without a trace; how many inputs are played over on one step, so that no picture has to wait for all of them; and how fast a correction fades, by e in so many shares of a second. */
const REST = 4, LONG = 60, SLICE = 10, FADE = 10
/** So many steps after something was shown the world may still come to it; and in so many seconds a shot gets from where the hero is seen to its own way. */
const LATE = 20, AWAY = 0.35
/** What tells of a hero's step, and what reaches beyond the hero. */
const SHOWS = ['sfx', 'fx', 'trail', 'shake', 'flash', 'rush', 'decal'] as const, REACHES = ['hitstop', 'slowmo', 'explode', 'shockwave', 'telegraph', 'shove', '_strikes', '_lag'] as const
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
  return { on: moves, pos, vel: e.vel.clone(), yaw: e.yaw, how: `${e.doing} ${e.grounded} ${e.hp} ${e.mover && e.speed /* of those who walk: how fast they could */} ${e.pace} ${e.jumpHeight} ${e.blocking} ${e.crouching} ${e.anim?.actions.map((a) => a.ending ? '' : a.clip.name).join()}` }
}

export class Ahead {
  /** How it goes, for ./geco hub: inputs that are under way, how often it began again or was moved along, and the metres it was off at most. */ readonly stats = { ahead: 0, steps: 0, again: 0, nudged: 0, most: 0 }
  private e?: Hero; private mem?: Memory; /** The hero in the world, as far as the buttons have brought it, and a new beginning on its way there. */ private sure?: Page[]; private then?: Page[]; private anew?: { from: Page[]; seq: number; way: [Step, Place][] }; private steps: Step[] = []; private last?: Step; private begun = -99; /** What is left of the last correction. */ private readonly off = new Vector3()
  private habit = new Habit(); private on = false; private drawing = false; private real?: Body; private hollow?: Body; /** How a loose hero turns. */ private readonly turn = new Vector3(); private after?: (dt: number) => void; private away?: () => void; private told: Step[] = []; private used = 0; /** Characters near by: two of them do not stand inside each other. */ private others: Character[] = []; /** What the buttons of its abilities do. */ private caster?: Caster; /** Number of the last thing that was there. */ private newest = 0
  constructor(readonly g: Game) {
    const step = g._step.bind(g), casts = g._casts, fight = g._fight, arms = g._arms, frame = g._frame.bind(g); g._casts = (c, dt) => this.once(c.who, () => casts(c, dt)); g._step = (e, dt) => this.once(e, () => step(e, dt)); g._fight = (e, dt) => this.once(e, () => fight(e, dt)); g._arms = (p, c, dt) => this.once(c, () => arms(p, c, dt)); g._frame = (dt, alpha, draw) => this.show(dt, () => frame(dt, alpha, draw))
  }
  /** The world comes later to what was seen and heard already: there the hero's steps are silent, but for what nobody has foreseen and for what the game itself makes of them. */
  private once(e: Entity | undefined, fn: () => void) {
    const { g } = this; if (e !== this.e || !this.then || g._alone) { fn(); return } let loud = mute(g, SHOWS)
    g._echo = (event, who, shows, run) => { if (shows && who === e && this.told.some((s) => Math.abs(s.seq - this.used) < LATE && s.told!.has(event))) return; loud(); try { run() } finally { loud = mute(g, SHOWS) } }; const c = e as unknown as Character; c._dark = true; try { fn() } finally { loud(); g._echo = undefined; c._dark = false }
  }

  // ---- from step to step ----
  /** An input of this device, on its way to the host. */
  press(seq: number, f: Uint8Array) { this.steps.push({ seq, f }); if (this.steps.length > 90) this.steps.shift() }
  /** Somebody else is the hero now. */
  private meet(e?: Hero) {
    this.away?.(); this.e = e; this.sure = this.then = this.anew = this.last = this.mem = this.hollow = this.away = undefined; this.off.set(0, 0, 0); this.habit = new Habit(); this.on = false; if (!e) return
    const { g } = this, place = e._place, after = this.after = e._after, { body } = e; this.told = []; this.caster = casterOf(g.player); this.mem = new Memory(g, [e, g.player.input, this.turn, this.habit.then, ...(this.caster ? [this.caster] : []), ...(e._blind === false ? [e.data] : []), ...gearOf(g).climb.flatMap((c) => c.swing ? [c.swing] : [])])
    if (body) this.hollow = Object.create(body, Object.fromEntries(Object.entries({ colliders: [], spin: this.turn, impulse: (v: Vector3) => { e.vel.addScaledVector(v, 1 / body.mass) }, force: (v: Vector3) => { e.vel.addScaledVector(v, STEP / body.mass) } }).map(([k, value]) => [k, { value }])))
    e._place = (alpha) => { place.call(e, alpha); if (this.drawing) e._ob.position.add(this.off) }; if (after) e._after = (dt) => this.once(e, () => after.call(e, dt)); if (body) body._flush = () => { this.habit.asked.copy(e.vel); for (const [f] of body._push) this.habit.asked.addScaledVector(f, STEP / body.mass); Body.prototype._flush.call(body) }
    this.away = () => { delete (e as Partial<Hero>)._place; delete e._after; delete (body as Partial<Body> | undefined)?._flush }
  }
  /** May it be played on? Not whoever is carried, or does something together with somebody, led by the game, or hangs on something that swings and rolls with them; and of those whom the game itself moves only who goes where the stick points. */
  private fits(e: Hero) {
    const { g, habit: h } = this; if (!e.alive || e.parent || e._route || e.steers === false || g.filming || g.paused || (e as unknown as Partial<Nimble>).skills?.by?.bound || /^(rope|rail|zip)$/.test(e.doing ?? '')) return false
    return e._move && !e._blind ? e.player === g.player : this.on = h.sure > (this.on ? 0.4 : 0.7)
  }
  /** The world has taken a step, and has used our inputs up to that number by now. */
  follow(used: number) {
    const { g, stats } = this, p = g.player, e = (p.local && !p.bot ? p.entity : undefined) as Hero | undefined; if (e !== this.e || e && casterOf(p) !== this.caster) this.meet(e); this.used = used; this.told = this.told.filter((s) => s.seq > used - LATE)
    for (const s of this.steps) if (s.seq === used) this.last = s; this.steps = this.steps.filter((s) => s.seq > used); const M = this.mem; if (!e || !M) return
    if (!e._move || e._blind) this.habit.see(e, p.input.dir); if (!this.fits(e)) { if (this.then) this.leave(e, M); return }
    if (e.body) this.turn.copy(e.body.spin); this.habit.begin(); const sure = this.sure = M.take(); this.others = (e as Entity) instanceof Character ? g.entities.filter((o): o is Character => o instanceof Character && o !== e as Entity && o.alive && !o.parent && o.pos.distanceToSquared(e.pos) < 40) : []; const now = placeOf(e), was = this.last?.there; stats.steps++; stats.ahead = this.steps.length
    const by = _d.subVectors(now.pos, was?.pos ?? now.pos), far = was && was.on === now.on ? by.length() : Infinity, age = g.clock.tick - this.begun, alike = far < NUDGE && was!.how === now.how && was!.vel.distanceTo(now.vel) < 0.05 + far * 3 && Math.abs(angleTo(was!.yaw, now.yaw)) < 0.02 + far
    const calm = !this.anew && this.then && (alike ? age < LONG : far < FAR && age < REST); if (!calm) { if (!this.anew) { this.begun = g.clock.tick; stats.again++; if (this.last) this.last.there = now; this.anew = { from: sure, seq: used, way: [] } } this.again(M, used, this.anew) }
    M.give(this.then!); if (calm && alike && far > SAME) { e.pos.add(by); e._p0.add(by); this.off.sub(by); for (const s of this.steps) s.there?.pos.add(by); was!.pos.copy(now.pos); stats.nudged++ }
    const fresh = this.steps.filter((s) => !s.there); if (fresh.length) { M.wear(); this.aside(true, () => { for (const s of fresh) this.run(s, s.seq - used); this.caster?.seat() }); M.keep() } this.then = M.take(); M.give(sure); this.sent(e)
  }
  /** Begins again from where the world had the hero, a slice of the inputs on every step, beside what is shown meanwhile. Once it has got as far as that, it takes its place, and the picture is led over. */
  private again(M: Memory, used: number, a: { from: Page[]; seq: number; way: [Step, Place][] }) {
    const { off, stats } = this, shown = this.then && [...this.steps].reverse().find((s) => s.there), todo = this.steps.filter((s) => s.seq > a.seq && (s.there || !this.then)), now = this.then ? todo.slice(0, SLICE) : todo
    M.give(a.from); this.aside(false, () => { for (const s of now) { const was = s.there; this.run(s, s.seq - used); a.way.push([s, s.there!]); s.there = was; a.seq = s.seq } }); a.from = M.take(); if (now.length < todo.length) return
    const old = shown?.there; for (const [s, there] of a.way) s.there = there; this.then = a.from; this.anew = undefined; if (!old) return
    const to = shown!.there!; off.add(old.pos).sub(to.pos); if (to.on !== old.on) off.add(old.on?.pos ?? _v.set(0, 0, 0)).sub(to.on?.pos ?? _v.set(0, 0, 0)); if (off.length() > FAR) off.set(0, 0, 0); stats.most = Math.max(stats.most, off.length())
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
  private leave(e: Hero, M: Memory) { const sure = M.take(); _v.copy(e.pos); M.give(this.then!); this.off.add(e.pos).sub(_v); M.give(sure); M.wear(); this.then = this.anew = undefined; for (const s of this.steps) s.there = undefined; if (this.off.length() > FAR) this.off.set(0, 0, 0) }

  /** One input more, on top of what it is now; n: so many steps after the world. */
  private run(s: Step, n: number) {
    const { g, at } = this, e = this.e!, who: Entity = e, p = g.player, clock = (n: number) => { g.clock.time = at.time + n * STEP; g.clock.tick = at.tick + n }; this.now = s; e._keep(); clock(n - 1) /* a step takes in the buttons before its time begins */; p.input._apply(new DataView(s.f.buffer, s.f.byteOffset))
    const c = this.caster; if (c?.aim) { for (const n of c.list.keys()) if (p.input.pressed(n)) p.input.pressed(n, 1) /* the mark in the world takes them */ } else if (c) g._casts(c, STEP); g._rein(p)
    if (e.mover?.blown) for (const x of footingOf(g).perils) { const w = x.carries?.(e.pos.x, e.pos.y, e.pos.z); if (w) { e.mover.blown.x += w.x; e.mover.blown.z += w.z } }
    if (who instanceof Character && !e._blind) { g._fight(who, STEP); g._arms(p, who, STEP); for (const x of who.guns ?? []) x.tick(STEP) } clock(n); e._v0.copy(e.vel); e._jump = false; e.age += STEP; if (e.safe > 0) e.safe -= STEP
    if (e._move && !e._blind) e._move(STEP); else this.habit.go(e, p.input.dir); if (this.real?.kind === 'dynamic') { for (const { o, hard } of carry(g.physics, e, this.real.rb, this.real.colliders, this.turn)) if (hard > 1.5) e._met?.({ other: g.physics.owners.get(o.handle), speed: hard }); e._yaw = null }
    if (who instanceof Character) for (const o of this.others) { const { x, z } = o.pos; who._apart(o); o.pos.x = x; o.pos.z = z } if (!e._blind) this.after?.call(e, STEP); if (who instanceof Character) who._tell(); s.there = placeOf(e)
  }
  private at = { time: 0, tick: 0 }; private now?: Step
  /** Whatever asks the physics library where the ground is hears how it is going to be: a piece of a floor that will have fallen by then holds nobody up any more. */
  private later(): () => void {
    const { floors } = footingOf(this.g), { R, world, owners } = this.g.physics, W = world as any, { castRayAndGetNormal: ray, projectPoint: point, intersectionsWithShape: shape } = W; if (!floors.length) return () => {}
    const gone = (o: Collider, { x, y, z }: Vector) => !!floors.find((f) => f === owners.get(o.handle))?.goes(x, y, z, this.g.clock.time - this.at.time)
    W.castRayAndGetNormal = (r: Ray, most: number, ...o: unknown[]) => { for (let from = 0; ;) { const h = ray.call(W, r, most - from, ...o) as RayColliderIntersection | null; if (!h) return h; const t = h.timeOfImpact; h.timeOfImpact += from; if (!gone(h.collider, r.pointAt(t))) return h; from += t + 0.01; r = new R.Ray(r.pointAt(t + 0.01), r.dir) } }
    W.projectPoint = (at: Vector, solid: boolean, flags: unknown, groups: unknown, own: unknown, body: unknown, fits?: (o: Collider) => boolean) => point.call(W, at, solid, flags, groups, own, body, (o: Collider) => (!fits || fits(o)) && !gone(o, at))
    W.intersectionsWithShape = (at: Vector, turn: unknown, s: unknown, fn: (o: Collider) => boolean, ...o: unknown[]) => shape.call(W, at, turn, s, (c: Collider) => gone(c, at) || fn(c), ...o)
    return () => { delete W.castRayAndGetNormal; delete W.projectPoint; delete W.intersectionsWithShape }
  }
  /** Does it so that nothing but the hero notices: nobody hears of it or is hurt by it, no dice fall, no timer is set, nothing new stays. loud: for the first time, so it is heard and sends up its dust. */
  private aside(loud: boolean, fn: () => void) {
    const { g } = this, e = this.e!, c = g.clock, m = e.mover, dice = g.rng.state, forget = c.mark(), n = g.entities.length, skip = m?.ignore, { time, tick } = this.at = { time: c.time, tick: c.tick }, back = mute(g, loud ? REACHES : [...REACHES, ...SHOWS]), now = this.later()
    this.real = e.body; if (this.hollow) e.body = this.hollow; g._alone = true; g._echo = (event, _, shows, run) => { if (!loud || !shows) return; const s = this.now!; if (!s.told) { s.told = new Set(); this.told.push(s) } s.told.add(event); run() }; if (m) m.ignore = (o) => skip?.(o) || o.body?.kind === 'dynamic' && o.body.mass < m.strength // what it would shove is not shoved twice
    const who = e as unknown as Character; who._dark = !loud; try { unnumbered(fn) } finally { who._dark = false; now(); back(); g._alone = false; g._echo = undefined; e.body = this.real; if (m) m.ignore = skip; c.time = time; c.tick = tick; forget(); g.rng.state = dice; for (const x of g.entities.slice(n)) g._remove(x, true) }
  }

  // ---- what is seen ----
  /** While a picture is made the hero is where the buttons have brought it. What the picture itself changes stays. */
  private show(dt: number, frame: () => void) {
    const { e, mem: M, off, then, sure } = this; if (!e || !M || !then && off.lengthSq() === 0) { frame(); return } off.multiplyScalar(Math.exp(-FADE * dt)); if (off.lengthSq() < 1e-6) off.set(0, 0, 0)
    this.drawing = true; if (then) { M.give(then); M.wear() } try { frame() } finally { this.drawing = false; if (then) { M.learn(then); M.keep(); M.give(sure!) } }
  }
}
