// Players played by the computer. The autopilot presses a player's own buttons to walk somewhere, fight or use things,
// so that tests can play a game through and empty places can be filled.
import { walled } from '../kit/combat'
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { GecoError, check, fail, guard, suggest } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import type { Ai } from './ai'
import type { Trip } from './legs'
import type { Telegraph } from '../fx/decals'
import { heft, jumpOf, radiusOf, runOf } from './body'
import { Creep } from './sneak'

export interface AutopilotOptions {
  /** Close enough, in metres. Default 0.7. */
  near?: number
  /** Gives up after this many seconds of game time. Default 60. */
  timeout?: number
  /** goTo: beats whoever attacks on the way before it goes on. */
  fight?: boolean
  /** goTo: creeps there past guards. It takes a dark way, crouches, and waits while somebody looks. */
  sneak?: boolean
}
/** Who was last picked by which computer player in a brawl. */
const hunted = new WeakMap<Entity, { by: Entity; t: number }>()
/** Metres added to somebody's distance: the less sharp they are, the more computer players leave people alone at first, and the less they gang up. */
const manners = (x: Entity, me: Entity, k: number, age: number, now: number) => { const h = hunted.get(x), p = (x as any).player as { bot: boolean } | undefined; return (p && !p.bot ? (1 - k) * (age < 6 ? 9 : 2.5) : 0) + (h && h.by !== me && h.by.alive && now - h.t < 1.5 ? 5 * (1 - 0.6 * k) : 0) }
export type BotKind = 'fighter' | 'shooter' | 'collector' | 'runner' | 'brawler' | 'follower' | 'racer'
export interface BotOptions {
  /** 0 clumsy to 1 sharp. Default from the player's difficulty option, else 0.5. */
  skill?: number
  /** Whom it goes for: a tag. Default everybody it can hurt. */
  foe?: string
  /** What a collector picks up: a tag. Default 'pickup'. */
  collect?: string
  /** Which way a runner runs: [x, z]. Default ahead, [0, 1]. */
  dir?: [number, number]
  /** For a brawler: the middle of the arena, which it stays close to. Default the middle of the players. */
  middle?: Place
}
type Task = { done: (ok: boolean, why?: string) => void; tick: (dt: number) => void; until: number }
const _v = new Vector3(), _w = new Vector3()

/** Plays for one player through that player's own controls. */
export class Autopilot {
  private dodged = false; private facing?: Entity; private task: Task | null = null; private hands: string[] = []; private aimErr = { x: 0, y: 0, t: 0 }; private guard = 0; private strafe = 1; private turnT = 0
  skill = 1
  constructor(readonly ai: Ai, readonly player: Player) {}
  get g(): Game { return this.ai.g }
  /** The entity this player steers. */
  get e(): any { const e = this.player.entity; if (!e) fail(`The autopilot has nothing to steer: ${this.player.name} has no character.`, 'Use g.character(…, { control: true }), or set player.entity = yourEntity.'); return e }
  /** Its legs, set up to press buttons. */
  get legs() {
    const e = this.e, l = this.ai.legs(e)
    if (l.pilot !== this.player) { l.pilot = this.player; const H = this.has('jump') ? jumpOf(e) ?? 1.2 : 0, G = this.g.physics.gravity, [up, down] = heft(e), run = runOf(e) ?? l.speed, time = Math.sqrt(2 * H / (up * G)) + Math.sqrt(2 * H / (down * G)), more = (e.jumps ?? 1) > 1 ? 1.75 : 1; l.can = { jump: H ? run * time * 0.86 * more : 0, up: H * 0.88 * (more > 1 ? 1.6 : 1), drop: 7, swim: true } }
    return l
  }
  private has(a: string) { return this.g.inputs.index.has(a) }
  private first(...names: string[]) { return names.find((n) => this.has(n)) }
  /** Is it doing something? */ get busy() { return !!this.task }
  private begin(tick: (dt: number) => void, seconds: number, what: () => string): Promise<void> {
    this.stop(); return new Promise((yes, no) => { this.task = { tick, until: this.g.time + seconds, done: (ok, why) => { this.task = null; this.release(); this.g.clock.woke = true; ok ? yes() : no(new GecoError(`${what()}: ${why ?? `it took longer than ${seconds} seconds`}.`, 'Look at the way with g.nav.show(), or give it more time: { timeout: 120 }.')) } } })
  }
  private release() { const l = this.player.entity?._legs; if (l?.pilot) l.stop(); this.hands = []; this.player.input.set({ hold: [], dir: { x: 0, z: 0 } }) }
  /** Lets go of everything. */
  stop() { const t = this.task; this.task = null; if (t || this.player.entity?._legs?.pilot) this.release() }
  /** Gives the controls back to the person. */
  free() { this.stop(); const e = this.player.entity; if (e?._legs) e._legs.pilot = undefined; this.player.input.free() }
  /** The nearest of those with a tag (or in a list) that it can get to, or nothing. */
  reach(what: string | Entity[]): Entity | undefined {
    const e = this.e, l = (typeof what === 'string' ? this.g.all(what) : what).filter((x) => x.alive && x !== e).map((x) => [x, e.dist(x) + Math.abs(x.pos.y - e.pos.y) * 2] as const).sort((a, b) => a[1] - b[1])
    for (const [x] of l.slice(0, 24)) if (this.can(x)) return x
  }
  /** Can it get to somebody or something, or hit it from afar? */
  can(x: Entity) { return !this.e.flies && !(x as any).flies && !x._legs?.floating ? this.ai.nav.reachable(this.e, x, { as: this.e }) || (!!this.legs.can.jump && this.ai.nav.reachable(this.e, x, { as: this.e, jump: this.legs.can.jump, drop: 3 })) || this.near(x) : true }
  /** Does a way end where a hand reaches it: in a safe, on a table, on a wall? */
  private near(x: Entity) { const u = (this.g as any)._usable?.find((q: any) => q.e === x), p = u && this.ai.nav.path(this.e, x, { as: this.e, partial: true })?.at(-1); return !!p && Math.hypot(p.x - x.pos.x, p.z - x.pos.z) < (u.o.r ?? 2.2) - 0.15 }
  /** Why there is no way: the locked door in between, if that is it. */
  why(x: Place): string {
    const nav = this.ai.nav, e = this.e, o = { as: e }; for (const d of nav.doors) if (d.locked()) { const q: any = d.e, b = d.box, m = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2], long = b[3] - b[0] > b[5] - b[2], s = [-1, 1].map((k) => [m[0] + (long ? 0 : k * 1.3), m[1], m[2] + (long ? k * 1.3 : 0)] as [number, number, number]); for (const [a, c] of [[0, 1], [1, 0]]) if (nav.reachable(e, s[a], o) && nav.reachable(s[c], x, o)) return `the locked door ${q.key ? `"${q.key}"` : `at (${m.map((n) => +n.toFixed(1)).join(', ')})`} is in the way` }
    const p = nav.path(e, x, { ...o, partial: true })?.at(-1); return `there is no way to it from ${this.at()}${p ? `; the nearest place it can reach is (${p.toArray().map((n) => +n.toFixed(1)).join(', ')})` : ''}`
  }
  // ---- marks on the ground ----
  private minds = new Map<Telegraph, number>(); private out: { x: number; z: number; until: number; at: number } | null = null
  /** Marks of others that will land where it stands, or where it is about to step. */
  private marks(x: number, z: number, more: number) { const e = this.e, now = this.g.time; let n = 0; for (const t of this.ai.dangers) if (t._on !== e && t.from !== e && !(t.from?.team && t.from.team === e.team) && t.until - now < 2.2 && (this.minds.get(t) ?? 0) <= now && t.has([x, e.pos.y, z], more)) n++; return n }
  /** Steps out of what is about to land. True while it does. */
  dodge(): boolean {
    const D = this.ai.dangers; if (!D.length) { if (this.minds.size) this.minds.clear(); this.out = null; return false } const e = this.e, g = this.g, now = g.time, k = this.skill, size = radiusOf(e)
    // The clumsy see it late, or not at all.
    for (const t of D) if (!this.minds.has(t)) this.minds.set(t, g.rng.next() < (1 - k) * 0.45 ? Infinity : now + (1 - k) * 0.45 * g.rng.next()); if (e._ice || e.rooted > 0.3) return false
    if (!this.marks(e.pos.x, e.pos.z, size + 0.12)) { this.out = null; return false } const i = this.player.input
    if (!this.out || now - this.out.at > 0.15) {
      let best: { x: number; z: number; s: number } | null = null; const foe = g.near(e, 5, 'enemy')[0]
      for (const r of [0.6, 1.1, 1.6, 2.2, 3, 4, 5.2, 6.5]) { for (let j = 0; j < 16; j++) { const a = j / 16 * Math.PI * 2 + 0.1, dx = Math.sin(a), dz = Math.cos(a), x = e.pos.x + dx * r, z = e.pos.z + dz * r; if (this.marks(x, z, size + 0.2)) continue; const s = (this.out ? this.out.x * dx + this.out.z * dz : 0) * 0.5 - (foe ? (foe.pos.x - e.pos.x) * dx * 0.08 + (foe.pos.z - e.pos.z) * dz * 0.08 : 0); if ((!best || s > best.s) && this.ai.nav.straight(e, [x, e.pos.y, z], { as: e })) best = { x: dx, z: dz, s } } if (best) { this.out = { x: best.x, z: best.z, until: r, at: now }; break } }
      if (!best) { if (this.has('block')) { this.hold(['block']); this.guard = 0.3 } this.out = null; return false }
    }
    let left = Infinity; for (const t of D) if (t.has(e, size)) left = Math.min(left, Math.max(0.05, t.until - now)); const late = this.out!.until / Math.max(2, runOf(e) ?? 5) + 0.12 > left, roll = this.first('roll', 'dash', 'dodge', 'evade')
    if (this.hands.length) this.hold([]); this.legs.stop(); i.set({ dir: { x: this.out!.x, z: this.out!.z }, press: late && roll && g.clock.tick % 12 === 0 ? [roll] : [] }); return true
  }
  /** Somebody close by who is after it and can be reached. */
  private nuisance(): Entity | undefined {
    const m = this.annoy; if (m.foe?.alive && this.g.time < m.until && this.e.dist(m.foe) < 13) return m.foe; if (this.g.clock.tick % 15) return; m.foe = this.reach(foes(this, {}).filter((x) => this.e.dist(x) < 9 && (m.skip.get(x) ?? 0) < this.g.time && (!x.brain || x.brain.level === 'alert' || this.e.dist(x) < 4))); m.until = this.g.time + 25; if (m.foe) m.skip.set(m.foe, m.until + 12); return m.foe
  }
  private annoy: { foe?: Entity; until: number; skip: Map<Entity, number> } = { until: 0, skip: new Map() }
  private at() { const p = this.e.pos; return `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})` }

  // ---- what a test asks for ----
  /** Walks to a place or a thing, around obstacles, up stairs, jumping where it must. Fails with the reason when it cannot. */
  goTo(to: Place, o: AutopilotOptions = {}): Promise<void> {
    check(o, 'AutopilotOptions', 'autopilot.goTo'); const use = to instanceof Entity ? (this.g as any)._usable?.find((u: any) => u.e === to) : undefined, near = o.near ?? (use ? Math.min(1.5, (use.o.r ?? 2.2) * 0.7) /* near enough to use it: it may lie on a table */ : 0.7), name = to instanceof Entity ? to.label : `(${toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z)).toArray().map((n) => +n.toFixed(1)).join(', ')})`; let trip: Trip | null = null, tries = 0, wait = 0, best = Infinity
    const creep = o.sneak ? new Creep(this, to, near) : null
    return this.begin((dt) => {
      const e = this.e, t = this.task!; if (!e.alive) return t.done(false, 'the character died on the way')
      if (creep) { const r = creep.tick(dt); if (r) { t.done(r === 'there', 'there is no way to it'); if (r === 'there' && this.has('crouch')) this.hold(['crouch']); /* it stays low */ return } this.see(dt); return }
      if (this.dodge()) { this.dodged = true; return } if (o.fight) { const foe = this.nuisance(); if (foe) { this.fight(foe, dt); this.dodged = true; return } } if (this.dodged) { this.dodged = false; this.hold([]); this.player.input.set({ dir: { x: 0, z: 0 } }); trip = null }
      if (this.driving(e, to)) { if (e.dist(to, !!e.flies) <= Math.max(near, e.flies ? 14 : 2.5) + (to instanceof Entity ? (to as any).half?.length?.() ?? 0 : 0)) t.done(true); return }
      const d = Math.hypot(toVec(to, _v, (x, z) => this.g.groundAt(x, z)).x - e.pos.x, _v.z - e.pos.z); if (d <= near && Math.abs(_v.y - e.pos.y) < 2.2 && !(use && walled(this.g, e, to as Entity))) return t.done(true)
      if (wait > 0) { wait -= dt; return }
      if (!trip || trip.done) {
        if (trip) { if (trip.ok || (this.legs.short && d < near + 1.6)) { const up = _v.y - e.pos.y; return to instanceof Entity || Math.abs(up) < 3 ? t.done(true) : t.done(false, `it stands ${up > 0 ? 'under' : 'over'} it, ${Math.abs(up).toFixed(1)} m too ${up > 0 ? 'low' : 'high'}, and there is no way ${up > 0 ? 'up' : 'down'}`) } if (d < best - 1) { best = d; tries = 0 } if (tries === 0 && !this.ai.nav.reachable(e, to, { as: e, jump: this.legs.can.jump, drop: 7 }) && this.ai.nav.doors.some((q) => q.locked())) { const why = this.why(to); if (/locked/.test(why)) return t.done(false, why) } if (++tries > 4) return use && d < (use.o.r ?? 2.2) && !walled(this.g, e, to as Entity) ? t.done(true) /* it stands or lies where a hand reaches it */ : t.done(false, `there is no way on. It got as far as ${this.at()}, ${d.toFixed(1)} m short`); wait = 0.5 }
        trip = this.legs.goTo(to, { near })
      }
      this.see(dt)
    }, o.timeout ?? 60, () => `The autopilot could not reach ${name}`)
  }
  /** Fights something until it is gone: an entity, or the nearest one with a tag that can be reached. Fails at once with the reason when there is no way to it. */
  attack(who: Entity | string, o: AutopilotOptions = {}): Promise<void> {
    check(o, 'AutopilotOptions', 'autopilot.attack'); const target = typeof who === 'string' ? this.reach(who) ?? this.g.nearest(this.e.pos, who) : who; if (!(target instanceof Entity)) fail(typeof who === 'string' ? `autopilot.attack('${who}'): nothing has that tag.` : 'autopilot.attack() needs an entity or a tag.', "Example: await g.autopilot().attack('enemy').")
    const far = () => !this.first('fire', 'shoot', 'throw') || !this.g.physics.clear([this.e.pos.x, this.e.pos.y + (this.e.eye ?? 1.5), this.e.pos.z], [target.pos.x, target.pos.y + ((target as any).height ?? 1) * 0.6, target.pos.z]); let cut = 0
    return this.begin((dt) => {
      const t = this.task!; if (!target.alive) return t.done(true); if (!this.e.alive) return t.done(false, 'the player died first')
      if (this.g.clock.tick % 30 === 0) { cut = this.can(target) || !far() ? 0 : cut + 1; if (cut > 2) return t.done(false, this.why(target)) } this.fight(target, dt)
    }, o.timeout ?? 60, () => `The autopilot could not beat ${target.label}`)
  }
  /** Goes up to a thing, looks at it and presses the use button. */
  async use(e: Entity, o: AutopilotOptions = {}): Promise<void> {
    await this.goTo(e, { near: 1.5, ...o }); this.turnTo(e); const a = this.first('interact', 'grab', 'confirm') ?? fail('autopilot.use(): the game has no interact action.', 'Add it: game({ controls: { interact: true } }).')
    await this.g.wait(0.1); this.player.input.set({ press: [a] }); await this.g.wait(0.25)
  }

  // ---- hands, one step at a time ----
  /** Looks where it goes, or at something. */
  turnTo(at: Place | undefined, rate = 1, dt = 1 / 60) {
    const e = this.e, i = this.player.input; let yaw = i.yaw, pitch = i.pitch
    if (at !== undefined) { toVec(at, _v); const t: any = at, eye = e.pos.y + (e.eye ?? 1.5); _v.y += t.height ? t.height * 0.55 : t.pos ? 0.4 : 0.3; const dx = _v.x - e.pos.x, dz = _v.z - e.pos.z; yaw = Math.atan2(dx, dz); pitch = -Math.atan2(_v.y - eye, Math.hypot(dx, dz)) }
    else { const v = Math.hypot(e.vel.x, e.vel.z); if (v > 1) yaw = Math.atan2(e.vel.x, e.vel.z); pitch = 0.1 }
    if (rate < 1) { const d = Math.atan2(Math.sin(yaw - i.yaw), Math.cos(yaw - i.yaw)); yaw = i.yaw + d * (1 - Math.exp(-rate * 60 * dt)); pitch = i.pitch + (pitch - i.pitch) * (1 - Math.exp(-rate * 60 * dt)) }
    i.set({ yaw, pitch }); const c = this.player.camera; if (this.player.local && !this.player.bot && (c.mode === 'third' || c.mode === 'first')) { c.yaw = yaw; c.pitch = c.mode === 'third' ? clamp(pitch + 0.12, 0.05, 0.42) : pitch }
  }
  /** Turns the view along the way, as a person would. */
  private see(dt: number) { this.turnT -= dt; if (this.g.inputs.usesLook) this.turnTo(undefined, 0.06, dt) }
  /** @internal */ hold(list: string[]) { if (list.join() !== this.hands.join()) { this.hands = list; this.player.input.set({ hold: list }) } }
  private tap(a: string) { this.player.input.set({ press: [a] }) }
  /** Cars and boats: steers with the wheel. */
  private driving(e: any, to: Place): boolean {
    if (typeof e.drive !== 'function') return false; if (e.flies && !(e.kind === 'plane' && e.grounded)) { e._buttons(to instanceof Entity ? to : toVec(to, _v, () => e.pos.y), false, this.skill, 1 / 60); return true } const p = toVec(to, _v), i = this.player.input, a = Math.atan2(p.x - e.pos.x, p.z - e.pos.z) - e.yaw, off = Math.atan2(Math.sin(a), Math.cos(a)), d = e.dist(p), back = Math.abs(off) > 2 && d < 14
    const steer = clamp(-off * 2, -1, 1), slow = d < 12 && Math.hypot(e.vel.x, e.vel.z) > Math.max(5, d)
    const go = back ? this.first('brake') : slow ? undefined : this.first('gas'); i.set({ move: [back ? -steer : steer, back ? -1 : slow ? 0 : 1], hold: go ? [go] : [] }); return true
  }
  /** One step of fighting somebody, with whatever the game's controls offer. */
  fight(T: any, dt: number) {
    if (this.e.flies && this.e.arms?.length) { this.e._buttons(T, true, this.skill, dt); return }
    if (this.dodge()) return
    const e = this.e, l = this.legs, k = this.skill, gun = this.first('fire', 'shoot', 'throw'), blade = this.first('attack', 'heavy', 'kick', 'shove', 'push'), size = radiusOf(e) + radiusOf(T), high = Math.abs(T.pos.y - e.pos.y), d = e.dist(T) - size + (high > 1.3 ? high * 2 : 0), sees = this.g.physics.clear([e.pos.x, e.pos.y + (e.eye ?? 1.5), e.pos.z], [T.pos.x, T.pos.y + (T.height ?? 1) * 0.6, T.pos.z])
    this.guard -= dt; const med = e.hp < e.maxHp * 0.4 && this.g.clock.tick % 90 === 0 ? this.first('heal', 'potion', 'drink') : undefined; if (med) this.tap(med); // The blow that lands first, whoever strikes it. A sharp player raises the shield at the last moment, which parries.
    let from: any, soon = 0.8; for (const b of this.ai.brains) if (b.on && b.act && !b.run && b.target === e && b.act.hit - this.g.time < soon && b.act.hit > this.g.time && this.e.dist(b.e) < (b.o.range ?? 2) + 2.6) { soon = b.act.hit - this.g.time; from = b.e } const threat = from && soon < 0.15 + (1 - k) * 0.3, wait = !!from && k > 0.6 && this.has('block')
    if (gun && (!blade || d > 3)) {
      // Aim, with a hand that shakes a little; stay at a distance and keep moving.
      const A = this.aimErr; if ((A.t -= dt) < 0) { A.t = 0.4; A.x = this.g.rng.bell() * (1 - k) * 1.1; A.y = this.g.rng.bell() * (1 - k) * 0.6 }
      if (sees) { const s = d / 30; this.turnTo([T.pos.x + T.vel.x * s + A.x, T.pos.y + (T.height ?? 1.2) * 0.55 + A.y, T.pos.z + T.vel.z * s + A.x * 0.5], 0.3, dt) } else this.see(dt)
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(T.pos.x - e.pos.x, T.pos.z - e.pos.z) - this.player.input.yaw), Math.cos(Math.atan2(T.pos.x - e.pos.x, T.pos.z - e.pos.z) - this.player.input.yaw))), fire = sees && off < 0.22 && d < 45
      this.hold(fire && Math.floor(this.g.time * 7) % 2 ? [gun, ...(this.has('aim') ? ['aim'] : [])] : this.has('aim') && sees && d > 8 ? ['aim'] : []); if (this.has('reload') && !sees && Math.floor(this.g.time) % 6 === 0) this.tap('reload')
      if (!sees || d > 18) l.chase(T, { near: 8 }); else if (d < 5) l.flee(T, { far: 9 }); else { if (this.g.clock.tick % 80 === 0) this.strafe = this.g.pick([-1, 1]); l.circle(T, clamp(d + size, 7, 14), { side: this.strafe, speed: l.speed }) } return
    }
    if (!blade) { l.chase(T, { near: 0.2 }); return }
    // Blades: get close, hit in a rhythm, and get out of the way of what is coming.
    if (threat && this.guard <= 0 && this.g.rng.next() < 0.04 + k * 0.5) { const away = this.first('roll', 'dash', 'dodge', 'evade'); if (this.has('block') && k > 0.3 && (!e.maxStamina || e.stamina > 15)) { this.facing = from; this.hold(['block']); this.guard = 0.3 } else if (away) { const a = Math.atan2(e.pos.x - from.pos.x, e.pos.z - from.pos.z) + this.g.pick([-1.2, 1.2]); this.player.input.set({ dir: { x: Math.sin(a), z: Math.cos(a) }, press: [away] }); this.guard = 0.7 } }
    if (this.guard > 0 && this.hands.includes('block')) { l.stop(); const at = this.facing?.alive ? this.facing : T; this.turnTo(at, 0.5, dt); if (!e.strafe) e.face?.(at, 25, dt); return } if (this.hands.includes('block')) this.hold([])
    if (this.guard > 0.35) return
    // Not into a mark that is about to land: wait at its edge.
    const go = e.dirTo(T); if (d > 0.4 && this.marks(e.pos.x + go.x * 0.9, e.pos.z + go.z * 0.9, 0.3)) { l.stop(); this.player.input.set({ dir: { x: 0, z: 0 } }); this.turnTo(T, 0.2, dt); if (d < 1.5 && this.g.clock.tick % 16 === 0) this.tap(blade); return }
    const near = 1.15; if (this.has('sprint')) this.hold(d > 6 ? ['sprint'] : []); if (d > near) l.chase(T, { near: near * 0.7 + size }); else { l.stop(); this.player.input.set({ dir: { x: (T.pos.x - e.pos.x) / (d + size) * 0.3, z: (T.pos.z - e.pos.z) / (d + size) * 0.3 } }) }
    if (this.g.inputs.usesLook) this.turnTo(T, 0.12, dt); if (!wait && d < near + 0.35 && (this.g.clock.tick % Math.round(14 + (1 - k) * 26)) === 0) this.tap(this.has('heavy') && this.g.rng.next() < 0.15 ? 'heavy' : blade)
  }
  /** @internal */ tick(dt: number) {
    const t = this.task; if (!t) return; if (this.g.time > t.until) return t.done(false); guard('autopilot', () => t.tick(dt))
  }
}

// ---- computer players for common kinds of game ----
type Think = (a: Autopilot, o: BotOptions, dt: number, mem: Record<string, any>) => void
const foes = (a: Autopilot, o: BotOptions): Entity[] => { const g = a.g, e = a.e; if (o.foe) return g.all(o.foe).filter((x) => x !== e); const rivals = g.players.map((p) => p.entity).filter((x): x is Entity => !!x && x !== e && x.alive && !(e.team && x.team === e.team)); const other = g.entities.filter((x) => x.alive && x !== e && x.maxHp > 0 && ((x.team && x.team !== e.team) || x.is('enemy')) && !rivals.includes(x)); return other.length ? other.concat(e.team ? rivals : []) : rivals }
const nearest = (a: Autopilot, list: Entity[]) => { let best: Entity | undefined, d = Infinity; for (const x of list) { const q = a.e.dist(x) + Math.abs(x.pos.y - a.e.pos.y); if (q < d) { d = q; best = x } } return best }
const BOTS: Partial<Record<BotKind, Think>> & Pick<Record<BotKind, Think>, 'fighter' | 'collector'> = {
  fighter(a, o, dt, m) { if (a.g.clock.tick % 30 === 0 || !m.foe?.alive) { const l = foes(a, o); m.foe = l.length > 1 ? a.reach(l) ?? nearest(a, l) : l[0] } if (m.foe) a.fight(m.foe, dt); else BOTS.collector(a, o, dt, m) },
  shooter(a, o, dt, m) { BOTS.fighter(a, o, dt, m) },
  collector(a, o, dt, m) {
    const g = a.g, tag = o.collect ?? 'pickup'; if (!m.item?.alive || m.item.visible === false || a.legs.short) { const skip = a.legs.short ? m.item : undefined; m.item = nearest(a, g.all(tag).filter((x) => x !== skip && x.visible !== false)) }
    if (m.item) a.legs.goTo(m.item, { near: 0.25 }); else a.legs.wander(12, { walk: false, rest: [0.2, 1] }); if (g.inputs.usesLook) a.turnTo(undefined, 0.06, dt)
  },
  follower(a, _o, dt) { const p = a.g.players.find((q) => q !== a.player && !q.bot && q.entity?.alive); if (p) a.legs.chase(p.entity!, { near: 2.6 }); else a.legs.wander(8); if (a.g.inputs.usesLook) a.turnTo(undefined, 0.06, dt) },
  // Runs ahead, jumps over what is low and what is missing, steps round the rest.
  runner(a, o, _dt, m) {
    const g = a.g, e = a.e, [x, z] = o.dir ?? [0, 1], l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l, v = Math.max(3, Math.hypot(e.vel.x, e.vel.z)), P = g.physics, solid = { ignore: e, tag: '\u0000none' }, y = e.pos.y, far = 0.6 + v * (0.16 + 0.12 * a.skill)
    const wall = (sx: number, h: number, d = far + 1.2) => P.ray([e.pos.x + dz * sx, y + h, e.pos.z - dx * sx], { x: dx, y: 0, z: dz }, { max: d, ...solid }), hole = (d: number) => { const h = P.ground(e.pos.x + dx * d, e.pos.z + dz * d, y + 1, e); return !h || h.y < y - 1.6 }
    let side = m.side ?? 0; const low = wall(0, 0.35), high = wall(0, (jumpOf(e) ?? 1.2) + 0.25, far + 2.4)
    if (high || (low && !g.inputs.index.has('jump'))) { if (!m.side) { const left = wall(1.4, 0.5, far + 3), right = wall(-1.4, 0.5, far + 3); side = m.side = left && !right ? -1 : right && !left ? 1 : (left?.dist ?? 99) > (right?.dist ?? 99) ? 1 : -1 } } else if (!wall(-(m.side ?? 0) * 0.6, 0.4, far + 1)) side = m.side = 0
    const jump = g.inputs.index.has('jump') && e.grounded !== false && !high && ((low && low.dist < far) || hole(far * 0.75)); a.player.input.set({ dir: { x: dx * (side ? 0.6 : 1) + dz * side * 0.8, z: dz * (side ? 0.6 : 1) - dx * side * 0.8 }, press: jump ? ['jump'] : [], hold: jump || (m.air = e.grounded === false && e.vel.y > 0) ? ['jump'] : [] })
  },
  // On a platform: come from the middle, push outwards, and never stand near the edge.
  brawler(a, o, dt, m) {
    const g = a.g, e = a.e, k = a.skill, i = a.player.input, all = foes(a, o).filter((x) => x.pos.y > e.pos.y - 3), P = g.physics; m.next = (m.next ?? 0) - dt; m.age = (m.age ?? 0) + dt
    const mid = o.middle ? toVec(o.middle, _w) : _w.set(0, 0, 0); if (!o.middle) { const who = g.players.map((p) => p.entity).filter((x) => x?.alive) as Entity[]; for (const x of who) mid.addScaledVector(x.pos, 1 / who.length) }
    const ground = (x: number, z: number) => { const h = P.ground(x, z, e.pos.y + 1, e); return !!h && h.y > e.pos.y - 2.5 }, out = _v.set(e.pos.x - mid.x, 0, e.pos.z - mid.z), v = Math.hypot(e.vel.x, e.vel.z), look = 0.9 + v * 0.3, sx = e.vel.x / (v || 1), sz = e.vel.z / (v || 1)
    if (!ground(e.pos.x, e.pos.z)) { i.set({ dir: { x: -out.x, z: -out.z }, press: g.time - (m.jump ?? -9) > 0.3 && e.vel.y < 0 && g.inputs.index.has('jump') ? (m.jump = g.time, ['jump']) : [], hold: ['jump'].filter((n) => g.inputs.index.has(n)) }); return } // off the edge: back, and jump again if it can
    if (v > 1 && !ground(e.pos.x + sx * look, e.pos.z + sz * look)) { i.set({ dir: { x: -out.x, z: -out.z }, hold: [] }); return }
    if (m.next <= 0 || !m.foe?.alive) { m.next = 0.8 + (1 - k); const best = all.map((x) => [a.e.dist(x) - Math.hypot(x.pos.x - mid.x, x.pos.z - mid.z) * 0.6 * k + g.range(0, 2) + manners(x, e, k, m.age, g.time), x] as const).sort((p, q) => p[0] - q[0])[0]; m.foe = best?.[1]; if (m.foe) hunted.set(m.foe, { by: e, t: g.time }); const item = nearest(a, g.all(o.collect ?? 'pickup').filter((x) => x.visible !== false)); m.item = item && e.dist(item) < 7 && g.chance(0.5 + 0.3 * k) ? item : undefined }
    if (m.item?.alive) { i.set({ dir: e.dirTo(m.item), hold: [] }); return } const T = m.foe as Entity | undefined; if (!T) { i.set({ dir: { x: -out.x * 0.3, z: -out.z * 0.3 }, hold: [] }); return }
    // With the edge at one's back and somebody coming, the first thing is to get round them and away from it.
    const ol = Math.hypot(out.x, out.z) || 1, ox = out.x / ol, oz = out.z / ol; if (m.next > 0.75 + (1 - k)) m.wary = g.chance(0.45 + 0.5 * k); if (m.wary && ol > 2 && !ground(e.pos.x + ox * 2.6, e.pos.z + oz * 2.6)) { let near: Entity | undefined; for (const x of all) if (e.dist(x) < 4.2 && (x.pos.x - mid.x) * ox + (x.pos.z - mid.z) * oz < ol && (!near || e.dist(x) < e.dist(near))) near = x; if (near) { const side = (near.pos.x - e.pos.x) * -oz + (near.pos.z - e.pos.z) * ox > 0 ? -1 : 1; i.set({ dir: _v.set(-ox - oz * side * 1.1, 0, -oz + ox * side * 1.1).normalize(), hold: [] }); m.charge = 0; return } }
    // Line up so that a push sends them over the edge, not across the arena.
    const tx = T.pos.x - mid.x, tz = T.pos.z - mid.z, tl = Math.hypot(tx, tz) || 1, gx = T.pos.x - tx / tl * 1.5, gz = T.pos.z - tz / tl * 1.5, d = e.dist(T), inside = Math.hypot(e.pos.x - mid.x, e.pos.z - mid.z) < tl - 0.3 || tl < 1.5, shove = ['attack', 'shove', 'push', 'heavy', 'dash', 'kick'].find((n) => g.inputs.index.has(n))
    const dir = inside || g.rng.next() > k ? e.dirTo(T) : _v.set(gx - e.pos.x, 0, gz - e.pos.z).normalize(); i.set({ dir })
    // A dash carries as far as it goes: only where there is floor left behind the other one, or when somebody clumsy forgets to look.
    const to = shove === 'dash' ? e.dirTo(T) : null, room = !to || ground(e.pos.x + to.x * 3.6, e.pos.z + to.z * 3.6) || d < 1.5 && ground(e.pos.x + to.x * 2.2, e.pos.z + to.z * 2.2) || k < 0.3 && g.chance(0.02); m.rest = (m.rest ?? 1) - dt; if (shove === 'dash') { if (room && m.rest <= 0 && d < 2.6 && (inside || k < 0.4)) { m.rest = 2.6 - k + g.range(0, 0.8); i.set({ press: ['dash'] }) } } else if (shove && d < 2.6 && (inside || k < 0.4)) { m.charge = (m.charge ?? 0) + dt; if (m.charge < 0.25 + 0.35 * k) i.set({ hold: [shove], press: m.charge <= dt ? [shove] : [] }); else { i.set({ hold: [] }); if (m.charge > 0.9 + (1 - k)) m.charge = 0 } } else if (m.charge) { m.charge = 0; i.set({ hold: [] }) }
    if (g.inputs.index.has('jump') && T.pos.y > e.pos.y + 0.6 && d < 3 && e.grounded !== false && g.chance(0.05)) i.set({ press: ['jump'] })
  },
}
/** @internal A kit brings a kind of its own. */
export const teach = (kind: BotKind, think: Think) => { BOTS[kind] = think }
declare module '../game' {
  interface Game {
    /** Lets the computer play a player: g.bot(g.players[1], 'fighter'). Kinds: fighter, shooter, collector, runner, brawler, follower, racer; or your own function, which calls p.input.set({ … }). */
    bot(player: Player, how: BotKind | ((p: Player, pilot: Autopilot, dt: number) => void), o?: BotOptions): Autopilot
    /** Plays for a person, for tests: await g.autopilot().goTo(door); .attack(enemy); .use(chest). It presses the player's own buttons. */
    autopilot(player?: Player): Autopilot
  }
}
export function installBots(g: Game, ai: Ai) {
  const pilots = new Map<Player, Autopilot>(), of = (p: Player) => { let a = pilots.get(p); if (!a) pilots.set(p, a = new Autopilot(ai, p)); return a }
  g.autopilot = (p = g.player) => of(p)
  g.bot = (p, how, o = {}) => {
    if (!p?.input) fail('g.bot() needs a player first.', "Example: g.bot(g.players[1], 'fighter'). Ask for more players with game({ players: { max: 4, bots: true } }).")
    check(o, 'BotOptions', 'g.bot'); const a = of(p); if (typeof how === 'string' && !BOTS[how]) fail(`g.bot(): there is no kind "${how}".`, `${suggest(how, Object.keys(BOTS))} Or pass a function (player, pilot, dt) => { … }.`)
    a.skill = o.skill ?? ai.skill; const mem = {}; p.bot = true; p.device = 'bot'
    p.think = (_p, dt) => { if (!p.entity?.alive) return; guard(`bot of ${p.name}`, () => typeof how === 'function' ? how(p, a, dt) : BOTS[how]!(a, o, dt, mem)) }; return a
  }
  return { tick(dt: number) { for (const a of pilots.values()) a.tick(dt) }, reset() { for (const a of pilots.values()) (a as any).task = null; pilots.clear() } }
}
