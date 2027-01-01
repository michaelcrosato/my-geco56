// Players played by the computer. The autopilot presses a player's own buttons to walk somewhere, fight or use things,
// so that tests can play a game through and empty places can be filled.
import { gapTo, walled } from '../kit/combat'
import { reaches } from '../play/bot'
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { Crossing } from '../kit/hook/way'
import type { Player } from '../input/input'
import { GecoError, check, fail, guard, suggest } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import type { Ai } from './ai'
import type { Trip } from './legs'
import type { Telegraph } from '../fx/decals'
import { LEAST } from '../world/mist'
import { heft, jumpOf, radiusOf, runOf } from './body'
import { brawl } from './brawler'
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
export type BotKind = 'fighter' | 'shooter' | 'collector' | 'runner' | 'brawler' | 'follower' | 'racer' | 'driver' | 'gardener'
export interface BotOptions {
  /** 0 clumsy to 1 sharp. Default from the player's difficulty option, else 0.5. */
  skill?: number
  /** Whom it goes for: a tag. Default everybody it can hurt. */
  foe?: string
  /** What a collector or a brawler picks up: a tag. Default 'pickup'. For brawlers also a function that says what a thing is worth to them: 1 is worth a few steps, 0 nothing, 3 a long way. */
  collect?: string | ((thing: Entity) => number)
  /** Where a driver drives: a place, somebody, or a function that says so. Default where g.guide leads, else anywhere. */
  to?: Place | (() => Place | undefined)
  /** Which way a runner runs: [x, z]. Default ahead, [0, 1]. */
  dir?: [number, number]
  /** For a brawler: the middle of the arena, which it stays close to. Default the middle of the floor or of the players. */
  middle?: Place
  /** Brawlers know g.floor, g.hazard, rings and marks on the ground by themselves. For rules of your own: does the ground hold at x, z, and will it in so many seconds? */
  safe?: (x: number, z: number, soon: number) => boolean
  /** Places of your own that a brawler keeps out of. */
  avoid?: (x: number, z: number) => boolean
  /** Seconds until something of your own comes through x, z over which a brawler has to jump. Infinity: nothing does. */
  sweep?: (x: number, z: number) => number
  /** The action with which a brawler strikes, if it is one of your own. Default the first of attack, shove, push, bump, slap, heavy, punch, kick, dash that the game has. It is held and let go. */
  strike?: string
  /** Seconds after which that blow is wound up fully. Default 0.55. 0: it strikes at once, when pressed. */
  charge?: number
  /** Rules of your own, such as tag or hot potato: what a brawler is after just now. (p) => it === p ? { to: others, dash: true } : { from: it.entity }, or null for what it does by itself. It keeps its feet on the floor, jumps over arms and steps out of marks all the same. */
  wants?: (p: Player) => BotWishOptions | null | undefined
}
export interface BotWishOptions {
  /** Where to: a place, or somebody, who is met on their way. Of a list it chooses one by itself, and stays with them for a while. */
  to?: Place | Entity[]
  /** Away from somebody, or from several: the nearest counts most. */
  from?: Entity | Entity[]
  /** In a hurry: it dashes as often as it may, where there is floor enough. */
  dash?: boolean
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
    this.stop(); this.over = null; this.lost = 0; return new Promise((yes, no) => { this.task = { tick, until: this.g.time + seconds, done: (ok, why) => { this.task = null; this.release(); this.g.clock.woke = true; ok ? yes() : no(new GecoError(`${what()}: ${why ?? `it took longer than ${seconds} seconds`}.`, 'Look at the way with g.nav.show(), or give it more time: { timeout: 120 }.')) } } })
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
  can(x: Entity): boolean { return this.walks(x) || this.ropes(x) }
  /** By hook, where there is no way on foot. It is asked anew when it has got somewhere else. */
  private ropes(x: Entity) { const { e, g } = this, h = g.hook.of(e); if (!h?.on) return false; const k = this.tried.get(x); if (k && k.at.distanceTo(e.pos) < 3 && g.time - k.t < 6) return k.ok; const ok = !!g.hook.way(e, x); this.tried.set(x, { ok, at: e.pos.clone(), t: g.time }); return ok }
  private tried = new Map<Entity, { ok: boolean; at: Vector3; t: number }>()
  /** Over what nobody can walk, on an errand and in a fight: with the hook of g.hook. True while it is on its way. now: looks for one at once. */
  rope(to: Place, dt: number, now = this.g.clock.tick % 20 === 0): boolean {
    const { e, g } = this; if (this.over) { const r = this.over.tick(dt); if (!r) return true; this.over = null; this.lost = r === 'there' ? 0 : this.lost + 1; this.player.input.set({ dir: { x: 0, z: 0 } }); return false }
    const h = now && e.grounded && this.lost < 3 ? g.hook.of(e) : undefined; if (!h?.on || this.ai.nav.reachable(e, to, { as: e, jump: this.legs.can.jump, drop: 7 })) return false
    const way = g.hook.way(e, to); if (!way) return false; this.legs.stop(); this.over = new Crossing(h, this.player, way, (at) => this.legs.goTo(at, { near: 0.45 }) as Trip, () => this.legs.stop()); return true
  }
  private over: Crossing | null = null; private lost = 0
  private walks(x: Entity) { return !this.e.flies && !(x as any).flies && !x._legs?.floating ? this.ai.nav.reachable(this.e, x, { as: this.e }) || (!!this.legs.can.jump && this.ai.nav.reachable(this.e, x, { as: this.e, jump: this.legs.can.jump, drop: 3 })) || this.near(x) : true }
  /** Does a way end where a hand reaches it: in a safe, on a table, on a wall? */
  private near(x: Entity) { const u = (this.g as any)._usable?.find((q: any) => q.e === x), p = u && this.ai.nav.path(this.e, x, { as: this.e, partial: true })?.at(-1); return !!p && Math.hypot(p.x - x.pos.x, p.z - x.pos.z) < (u.o.r ?? 2.2) - 0.15 }
  /** Why there is no way: the locked door in between, if that is it. */
  why(x: Place): string {
    const nav = this.ai.nav, e = this.e, o = { as: e }; if (this.apart(x)) return 'it is there at another time of this level, where only level.cross() takes somebody'; for (const d of nav.doors) if (d.locked()) { const q: any = d.e, b = d.box, m = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2], long = b[3] - b[0] > b[5] - b[2], s = [-1, 1].map((k) => [m[0] + (long ? 0 : k * 1.3), m[1], m[2] + (long ? k * 1.3 : 0)] as [number, number, number]); for (const [a, c] of [[0, 1], [1, 0]]) if (nav.reachable(e, s[a], o) && nav.reachable(s[c], x, o)) return `the locked door ${q.key ? `"${q.key}"` : `at (${m.map((n) => +n.toFixed(1)).join(', ')})`} is in the way` }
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

  /** Does a place lie at another time of a level than the one it is in? */
  private apart(x: Place) { const at = toVec(x, new Vector3(), (a, b) => this.g.groundAt(a, b)); return !!((this.g as any)._levels?.() ?? []).some((l: any) => l.apart?.(at, this.e.pos)) }
  // ---- what a test asks for ----
  /** Walks to a place or a thing, around obstacles, up stairs, jumping where it must. Fails with the reason when it cannot. */
  goTo(to: Place, o: AutopilotOptions = {}): Promise<void> {
    check(o, 'AutopilotOptions', 'autopilot.goTo'); const use = to instanceof Entity ? (this.g as any)._usable?.find((u: any) => u.e === to) : undefined, near = o.near ?? (use ? Math.min(1.5, (use.o.r ?? 2.2) * 0.7) /* near enough to use it: it may lie on a table */ : 0.7), name = to instanceof Entity ? to.label : `(${toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z)).toArray().map((n) => +n.toFixed(1)).join(', ')})`; let trip: Trip | null = null, tries = 0, wait = 0, best = Infinity
    const creep = o.sneak ? new Creep(this, to, near) : null, reaches = (d: number) => use && d < (use.o.r ?? 2.2) && !walled(this.g, this.e, use)
    return this.begin((dt) => {
      const e = this.e, t = this.task!; if (!e.alive) return t.done(false, 'the character died on the way')
      if (creep) { const r = creep.tick(dt); if (r) { t.done(r === 'there', 'there is no way to it'); if (r === 'there' && this.has('crouch')) this.hold(['crouch']); /* it stays low */ return } this.see(dt); return }
      if (this.dodge()) { this.dodged = true; return } if (o.fight) { const foe = this.nuisance(); if (foe) { this.fight(foe, dt); this.dodged = true; return } } if (this.dodged) { this.dodged = false; this.hold([]); this.player.input.set({ dir: { x: 0, z: 0 } }); trip = null }
      const drives = this.driving(e, to); if (drives) { if (drives === 'there' || e.dist(to, !!e.flies) <= Math.max(near, e.flies ? 14 : 2.5) + (to instanceof Entity ? (to as any).half?.length?.() ?? 0 : 0)) t.done(true); return }
      const d = Math.hypot(toVec(to, _v, (x, z) => this.g.groundAt(x, z)).x - e.pos.x, _v.z - e.pos.z); if ((use ? Math.min(d, gapTo(e, to as Entity)) /* a car is used from its side */ : d) <= near && Math.abs(_v.y - e.pos.y) < 2.2 && !(use && walled(this.g, e, use))) return t.done(true)
      if (wait > 0) { wait -= dt; return }
      if (this.rope(to, dt, !trip || trip.done)) { trip = null; return }
      if (!trip || trip.done) {
        if (trip) { if (trip.ok || (this.legs.short && d < near + 1.6)) { const up = _v.y - e.pos.y; return to instanceof Entity || Math.abs(up) < 3 ? t.done(true) : t.done(false, `it stands ${up > 0 ? 'under' : 'over'} it, ${Math.abs(up).toFixed(1)} m too ${up > 0 ? 'low' : 'high'}, and there is no way ${up > 0 ? 'up' : 'down'}`) } if (d < best - 1) { best = d; tries = 0 } if (tries === 0 && !this.ai.nav.reachable(e, to, { as: e, jump: this.legs.can.jump, drop: 7 }) && this.ai.nav.doors.some((q) => q.locked())) { if (reaches(d)) return t.done(true) /* as somebody behind bars, to talk to */; const why = this.why(to); if (/locked/.test(why)) return t.done(false, why) } if (++tries > 4) return reaches(d) ? t.done(true) /* it stands or lies where a hand reaches it */ : t.done(false, this.apart(to) ? this.why(to) : `there is no way on. It got as far as ${this.at()}, ${d.toFixed(1)} m short`); wait = 0.5 }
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
    }, o.timeout ?? 60, () => `The autopilot could not beat ${target.label}${target._ward?.on ? `, whose shell is whole: ${target._ward.breaks.length ? `only ${target._ward.breaks.join(' or ')} breaks it` : `it takes ${target._ward.most} harm`}` : ''}`)
  }
  /** Goes up to a thing, looks at it and presses the use button. */
  async use(e: Entity, o: AutopilotOptions = {}): Promise<void> {
    await this.goTo(e, { near: 1.5, ...o }); this.turnTo(e); const a = this.first('interact', 'grab', 'confirm') ?? fail('autopilot.use(): the game has no interact action.', 'Add it: game({ controls: { interact: true } }).')
    await this.g.wait(0.1); this.player.input.set({ press: [a] }); await this.g.wait(0.25); for (let i = 0; i < 24 && reaches(this.e, e); i++) await this.g.wait(0.05)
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
  /** The way along the roads that it drives, for where it was found and when; how long the car has stood although it should go, and how long it still backs out of there. */ private wheel: { way?: Vector3[]; to: Vector3; at: number; still: number; back: number; /** Past which side of what is in the way the next time. */ side: number } = { to: new Vector3(Infinity), at: -1e9, still: 0, back: 0, side: 1 }
  /** Where to steer on the way to p, along the roads if there are any, and how fast one may be there before the next bend. */
  private ahead(e: any, p: Vector3): { at: Vector3; most: number } {
    const g = this.g, W = this.wheel, v = Math.hypot(e.vel.x, e.vel.z); if (e.kind === 'boat' || !g.roads.any(3)) return { at: p, most: Infinity }
    if (W.to.distanceToSquared(p) > 36 || g.time - W.at > 3 || g.time < W.at) { W.to.copy(p); W.at = g.time; W.way = g.roads.route(e.pos, p, { wide: 3, yaw: e.yaw }) } const way = W.way; if (!way) return { at: p, most: Infinity }
    let near = 0, u = 0, least = Infinity; for (let i = 0; i + 1 < way.length; i++) { const a = way[i], b = way[i + 1], x = b.x - a.x, z = b.z - a.z, k = clamp(((e.pos.x - a.x) * x + (e.pos.z - a.z) * z) / Math.max(1e-6, x * x + z * z)), d = Math.hypot(a.x + x * k - e.pos.x, a.z + z * k - e.pos.z); if (d < least) { least = d; near = i; u = k } }
    if (least > 14) W.at = -1e9 // it has left the way: another one
    const at = way[near].clone().lerp(way[near + 1], u), out = new Vector3(); let left = 7 + v * 0.5, gone = 0, most = Infinity, set = false, i = near + 1, from = at.clone()
    for (; i < way.length && (!set || gone < 6 + v * v / 26); i++) {
      const d = Math.hypot(way[i].x - from.x, way[i].z - from.z); if (!set && d >= left) { out.copy(from).lerp(way[i], left / Math.max(d, 1e-6)); set = true } left -= d; gone += d
      // The sharper the road bends within some metres, the slower.
      const b = way[Math.min(way.length - 1, i + 2)], a = way[Math.max(0, i - 2)], c = way[i], x0 = c.x - a.x, z0 = c.z - a.z, x1 = b.x - c.x, z1 = b.z - c.z, l = Math.hypot(x0, z0) * Math.hypot(x1, z1); if (l > 1) { const turn = Math.acos(clamp((x0 * x1 + z0 * z1) / l, -1, 1)); if (turn > 0.25) most = Math.min(most, Math.max(5.5, 15 - turn * 7) + gone * 0.45) } from = way[i]
    } return { at: set ? out : p, most }
  }
  /** Cars and boats: steers with the wheel. */
  private driving(e: any, to: Place): boolean | 'there' {
    if (typeof e.drive !== 'function') return false; const road = this.g._drives?.(this, e, toVec(to, new Vector3(), () => e.pos.y)); if (road) return road; if (e._press) {
      const at = toVec(to, new Vector3(), () => e.pos.y), d = e.dist(at, !!e.flies), v = Math.hypot(e.vel.x, e.vel.z), W = this.wheel; let gas = d < 12 && v > Math.max(4, d) ? 0 : 1
      // Nobody knows its rules, so nobody knows how it turns: back a little where it can, then past what is in the way, the next time on the other side.
      W.still = v < 0.7 && W.back <= 0 && !e.flies && !e.held ? W.still + 1 / 60 : 0; if (W.still > 1) { W.still = 0; W.back = 2.4; W.side = -W.side } else W.back -= 1 / 60
      if (W.back > 0) { const a = Math.atan2(at.x - e.pos.x, at.z - e.pos.z) + W.side * 1.25; at.set(e.pos.x + Math.sin(a) * 12, at.y, e.pos.z + Math.cos(a) * 12); gas = W.back > 1.5 ? -1 : 1 }
      this.player.input.set(e._press(at, gas)); return true
    } if (e.flies && !(e.kind === 'plane' && e.grounded)) { e._buttons(to instanceof Entity ? to : toVec(to, _v, () => e.pos.y), false, this.skill, 1 / 60); return true } const p = toVec(to, _v), i = this.player.input, W = this.wheel, { at, most: bend } = this.ahead(e, p), v = Math.hypot(e.vel.x, e.vel.z), a = Math.atan2(at.x - e.pos.x, at.z - e.pos.z) - e.yaw, off = Math.atan2(Math.sin(a), Math.cos(a)), d = e.dist(p)
    // At full speed whoever turns in late goes round and round the place: only so fast that the circle it drives still leads there.
    const side = Math.min(Math.abs(off), Math.PI / 2), most = side > 0.35 ? Math.min(bend, Math.max(4, 0.35 * (e.tune?.turn ?? 1) * Math.hypot(at.x - e.pos.x, at.z - e.pos.z) / Math.sin(side))) : bend
    // Whoever stands although he should go has run into something: back, and round it. Backwards the nose turns towards where it wants to go, and once it does so, on.
    W.still = v < 0.7 && W.back <= 0 ? W.still + 1 / 60 : 0; if (W.still > 1.2) { W.still = 0; W.back = side > 1 ? 2.8 : 1.1 } else if (W.back > 1.1 && W.back < 2.1 && side < 0.9) W.back = 0; else W.back -= 1 / 60; const back = Math.abs(off) > 2 && d < 14 || W.back > 0, steer = clamp(-off * 2, -1, 1), slow = d < 6 + v * v / 13 && v > Math.max(4.5, d * 0.6) || v > most, hard = v > most + 3
    const go = back || hard ? this.first('brake') : slow ? undefined : this.first('gas'); i.set({ move: [back ? -steer : steer, back || hard ? -1 : slow ? 0 : 1], hold: go ? [go] : [] }); return true
  }
  /** One step of fighting somebody, with whatever the game's controls offer. */
  fight(T: any, dt: number) {
    this.player.data.$fights = this.g.time; this.player.data.$hands = HANDS
    if (this.e.flies && this.e.arms?.length) { this.e._buttons(T, true, this.skill, dt); return }
    if (this.dodge() || this.rope(T, dt)) return
    const e = this.e, l = this.legs, k = this.skill, gun = this.first('fire', 'shoot', 'throw'), blade = this.first('attack', 'heavy', 'kick', 'shove', 'push'), size = radiusOf(e) + radiusOf(T), high = Math.abs(T.pos.y - e.pos.y), d = e.dist(T) - size + (high > 1.3 ? high * 2 : 0), sees = this.g.physics.clear([e.pos.x, e.pos.y + (e.eye ?? 1.5), e.pos.z], [T.pos.x, T.pos.y + (T.height ?? 1) * 0.6, T.pos.z]) && this.g.mist.clear(e, T) > LEAST
    // A shell that one kind of blow breaks: that one, if there is a button for it.
    const shell = (T as Entity)._ward?.on ? (T as Entity)._ward : undefined, rope = shell?.breaks.includes('hook') ? this.g.hook.of(e) : undefined; if (rope?.ready && rope.target === T && this.g.clock.tick % 30 === 0) { this.tap(rope.action); return }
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
    if (this.g.inputs.usesLook) this.turnTo(T, 0.12, dt); if (!wait && d < near + 0.35 && (this.g.clock.tick % Math.round(14 + (1 - k) * 26)) === 0) this.tap(this.has('heavy') && this.g.rng.next() < (shell?.takes('heavy') && !shell.takes('strike') ? 1 : 0.15) ? 'heavy' : blade)
  }
  /** @internal */ tick(dt: number) {
    const t = this.task; if (!t) return; if (this.g.time > t.until) return t.done(false); guard('autopilot', () => t.tick(dt))
  }
}

/** Buttons that a fight presses by itself. Whatever else g.abilities gives, kit/ability/bot.ts uses. */
const HANDS = ['fire', 'shoot', 'throw', 'attack', 'heavy', 'kick', 'shove', 'push', 'block', 'aim', 'reload', 'sprint', 'jump', 'roll', 'dash', 'dodge', 'evade']

// ---- computer players for common kinds of game ----
type Think = (a: Autopilot, o: BotOptions, dt: number, mem: Record<string, any>) => void
const foes = (a: Autopilot, o: BotOptions): Entity[] => { const g = a.g, e = a.e; if (o.foe) return g.all(o.foe).filter((x) => x !== e); const rivals = g.players.map((p) => p.entity).filter((x): x is Entity => !!x && x !== e && x.alive && !(e.team && x.team === e.team)); const other = g.entities.filter((x) => x.alive && x !== e && x.maxHp > 0 && ((x.team && x.team !== e.team) || x.is('enemy')) && !rivals.includes(x)); return other.length ? other.concat(e.team ? rivals : []) : rivals }
const nearest = (a: Autopilot, list: Entity[]) => { let best: Entity | undefined, d = Infinity; for (const x of list) { const q = a.e.dist(x) + Math.abs(x.pos.y - a.e.pos.y); if (q < d) { d = q; best = x } } return best }
const BOTS: Partial<Record<BotKind, Think>> & Pick<Record<BotKind, Think>, 'fighter' | 'collector'> = {
  fighter(a, o, dt, m) { if (a.g.clock.tick % 30 === 0 || !m.foe?.alive) { const l = foes(a, o); m.foe = l.length > 1 ? a.reach(l) ?? nearest(a, l) : l[0] } if (m.foe) a.fight(m.foe, dt); else BOTS.collector(a, o, dt, m) },
  shooter(a, o, dt, m) { BOTS.fighter(a, o, dt, m) },
  collector(a, o, dt, m) {
    const g = a.g, tag = typeof o.collect === 'string' ? o.collect : 'pickup'; if (!m.item?.alive || m.item.visible === false || a.legs.short) { const skip = a.legs.short ? m.item : undefined; m.item = nearest(a, g.all(tag).filter((x) => x !== skip && x.visible !== false)) }
    if (m.item && a.rope(m.item, dt)) return; if (m.item) a.legs.goTo(m.item, { near: 0.25 }); else a.legs.wander(12, { walk: false, rest: [0.2, 1] }); if (g.inputs.usesLook) a.turnTo(undefined, 0.06, dt)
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
  brawler(a, o, dt, m) { brawl(a, o, dt, m, foes(a, o)) },
}
/** @internal A kit brings a kind of its own, or a better one where it is at work: it is given what there was. */
export const teach = (kind: BotKind, think: Think) => { const was = BOTS[kind]; BOTS[kind] = think; return was }
declare module '../game' {
  interface Game { /** @internal where there is traffic, whoever drives by computer takes part in it */ _drives?(a: Autopilot, e: Entity, to?: Vector3): boolean | 'there' }
  interface Game {
    /** Lets the computer play a player: g.bot(g.players[1], 'fighter'). Kinds: fighter, shooter, collector, runner, brawler, follower, racer, driver (through the streets of a city), gardener (works at a g.field); or your own function, which calls p.input.set({ … }). */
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
