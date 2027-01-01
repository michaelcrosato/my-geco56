// The minds of everything that is not a person: finding ways, moving, senses, behaviours, waves, players played by the computer.
import { Taps } from './tap'
import { Vector3, type Camera } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { angleTo, toVec, yawOf, type Place, type Tint } from '../core/math'
import { Nav, type NavPathOptions } from './nav'
import { Crowd, giveLegs, Legs } from './legs'
import { noise, openness, type Notice } from './sense'
import { Alarm } from './alarm'
import { open, stopsOf, WATCH, Watch } from './watch'
import { Brain, type BrainKind, type BrainOptions, type BrainState, type Full, type GuardOptions, type KindDef } from './brain'
import { KINDS as FEET } from './kinds'
import { Ring, shoot, strike } from './fight'
import { Cones, Show, Signs } from './show'
import { setRun, wings } from './body'
import { Pace } from './pace'
import { keepOff } from './space'
import { installWaves } from './waves'
import { installBots } from './bots'

export { Nav } from './nav'
export type { NavPathOptions, NavDoorOptions, NavLinkOptions, NavZoneOptions } from './nav'
export { Legs, Trip } from './legs'
export type { ChaseOptions, CircleOptions, FleeOptions, GoOptions, PatrolOptions, WanderOptions } from './legs'
export { Brain } from './brain'
export type { BossAttack, BossPhaseOptions, BrainKind, BrainOptions, BrainState, GuardOptions } from './brain'
export type { Alert, Notice, Senses } from './sense'
export { Alarm } from './alarm'
export type { AlarmLevel } from './alarm'
export type { StopOptions } from './watch'
export type { AttackKind, AttackOptions } from './attacks'
import type { Telegraph } from '../fx/decals'
import { t } from '../ui/lines'
export type { NavShowOptions } from './show'
export { Spawner, Squad, Waves } from './waves'
export type { SpawnPlaceOptions, SpawnerOptions, SquadOptions, WaveOptions, WavesOptions } from './waves'
export { Autopilot } from './bots'
export type { AutopilotOptions, BotKind, BotOptions, BotWishOptions } from './bots'

/** Everything that thinks in the current scene. */
export class Ai {
  readonly nav: Nav; readonly crowd: Crowd
  readonly brains: Brain[] = []
  /** @internal who comes when */ readonly pace = new Pace(this)
  /** @internal waves and spawners are sending somebody */ sending = false
  private cones: Cones; private signs: Signs; readonly show: Show; private bots: { tick(dt: number): void; reset(): void }
  /** @internal every mark on the ground that has not landed yet */ readonly dangers: Telegraph[] = []; /** @internal waves and spawners at work */ readonly coming: object[] = []
  private rings = new Map<Entity, Ring>(); private lists = new Map<string, { at: number; list: Entity[] }>(); private level?: number
  constructor(readonly g: Game) { this.nav = new Nav(g); this.crowd = new Crowd(g, this.nav); giveLegs((e) => this.legs(e)); this.cones = new Cones(this); this.signs = new Signs(this); this.show = new Show(this); this.nav.show = (v = true) => this.show.set(v); installWaves(g, this); this.bots = installBots(g, this) }
  /** @internal what guards may stumble on */ readonly watch = new Watch(this); /** @internal */ readonly alarms = new Map<string, Alarm>()
  /** @internal */ alarm(name = ''): Alarm { let a = this.alarms.get(name); if (!a) this.alarms.set(name, a = new Alarm(this.g, name)); return a }
  private eyes = new Map<Entity, { now: number; next: number; by?: Entity; then?: Entity }>()
  /** @internal One of them sees somebody that well. Everybody looks once in six steps; the best of them counts. */
  seen(t: Entity, view: number, by: Entity) { let s = this.eyes.get(t); if (!s) this.eyes.set(t, s = { now: 0, next: 0 }); if (view > s.next) { s.next = view; s.then = by } }
  /** @internal */ seenBy(t: Entity) { return this.eyes.get(t) }
  legs(e: Entity): Legs { return e._legs ?? new Legs(this.g, this.nav, this.crowd, e) }

  /** How good computer opponents are, 0..1. From the player's difficulty option, else 0.5. Set it to change them all; new brains use it. */
  get skill(): number {
    if (this.level !== undefined) return this.level; let v: any; try { v = (this.g as any).option?.('difficulty') } catch { /* the game has no such option */ }
    this.chosen = v !== undefined
    return this.level = typeof v === 'number' ? Math.min(1, Math.max(0, v > 1 ? v / 10 : v)) : typeof v !== 'string' ? 0.5 : /nightmare|insane|impossible|extreme|hell|master/i.test(v) ? 1 : /hard|expert|brutal|veteran|tough/i.test(v) ? 0.8 : /easy|relax|story|casual|begin|calm|kid/i.test(v) ? 0.2 : 0.5
  }
  set skill(v: number) { this.level = v }
  /** @internal the player chose the difficulty in the menu */ chosen = false

  // ---- who is against whom ----
  /** Everybody a brain would harm. */
  foesOf(b: Brain): Entity[] {
    const f = b.o.foe, T = this.g.clock.tick; if (f instanceof Entity) { const seat = f.parent as { rider?: Entity } & Entity | undefined; return !f.alive ? [] : [seat?.rider === f ? seat : f] }
    const key = typeof f === 'string' ? '#' + f : typeof f === 'function' ? '=' + b.e.id : '@' + (b.e.team ?? ''), l = this.lists.get(key); if (l && T - l.at < 6 && T >= l.at) return l.list
    let list: Entity[]
    if (typeof f === 'string') list = this.g.all(f)
    else if (typeof f === 'function') list = this.g.entities.filter((e) => e.alive && e !== b.e && f(e))
    else { const team = b.e.team, players = this.g.players.map((p) => p.entity).filter((e): e is Entity => !!e && e.alive && !(team && e.team === team)); list = team ? this.g.entities.filter((e) => e.alive && e.maxHp > 0 && e.team && e.team !== team && !e.is('neutral') && !players.includes(e)) : []; list = players.concat(list) }
    list = list.filter((e) => !e.parent) /* whoever sits in a car is out of reach: the car is there */; this.lists.set(key, { at: T, list }); return list
  }
  ring(t: Entity) { let r = this.rings.get(t); if (!r) this.rings.set(t, r = new Ring(this, t)); return r }
  release(b: Brain) { for (const r of this.rings.values()) r.leave(b) }
  strike(b: Brain, t: Entity, o: Record<string, any>) { return strike(this, b, t, o) }
  shoot(b: Brain, t: Entity, o: Record<string, any>) { return shoot(this, b, t, o) }
  /** Can the player who steers this entity see that one? Worked out from their view angle, not from the picture, so that it is the same on every machine. */
  inView(target: Entity, e: Entity): boolean {
    const p = this.g.players.find((q) => q.entity === target); if (!p) return true
    const m = p.input.view, d = target.dist(e); if (m !== 'third' && m !== 'first') return d < 17
    const back = m === 'third' ? 4.5 : 0, y = p.input.yaw, x = e.pos.x - target.pos.x + Math.sin(y) * back, z = e.pos.z - target.pos.z + Math.cos(y) * back; return Math.abs(angleTo(y, yawOf(x, z))) < 0.82
  }
  /** Brings others of the same team within earshot. */
  shout(b: Brain, t: Entity, far: number) {
    for (const x of this.brains) if (x !== b && x.on && x.level !== 'alert' && !(b.alarm && x.alarm === b.alarm) /* the alarm calls those */ && x.e.team && x.e.team === b.e.team && !x.def.peaceful && x.e.dist(b.e) < far * (this.g.physics.clear(b.e.pos.clone().setY(b.e.pos.y + 1.4), x.e.pos.clone().setY(x.e.pos.y + 1.4)) ? 1 : 0.5)) x.after(this.g.range(0.25, 0.8), () => { if (t.alive && x.level !== 'alert') { x.senses.tell(t, true, 'call'); x.senses.sees = false } })
    b.e.emit('call', t)
  }
  /** A warning on the ground: a circle that fills up until something lands there. */
  mark(at: Place, r: number, seconds: number, color?: Tint): Telegraph { return this.g.telegraph({ at, size: r, seconds, ...(color === undefined ? {} : { color }) }) }
  /** How many may attack the same target at once. Default by skill, 1 to 3. */ most?: number
  /** @internal */ frame(dt: number) { this.cones.frame(dt); this.signs.frame(dt); this.show.frame() }
  /** @internal before each view is drawn */ look(rig: { three: Camera }) { this.signs.look(rig.three) }
  noise(at: Place, loud: number, by?: Entity, what: Notice = 'noise', only?: (b: Brain) => boolean) { if (loud >= 24 && (by as any)?.player && !(by as any).player.bot) this.pace.stir(3); return noise(this.g, only ? this.brains.filter(only) : this.brains, at, loud, by, what) }
  /** @internal */ drop(b: Brain) { const i = this.brains.indexOf(b); if (i >= 0) this.brains.splice(i, 1); this.release(b); const l = b.alarm?.guards, k = l?.indexOf(b) ?? -1; if (k >= 0) l!.splice(k, 1) }

  /** Gives an entity a mind. */
  brain(e: Entity, what: BrainKind | BrainOptions | ((b: Brain, dt: number) => unknown), more?: BrainOptions): Brain {
    if (!(e instanceof Entity)) fail('g.brain() needs an entity first.', "Example: g.brain(g.character('toy_barbarian', { pos: [4, 6], hp: 40 }), 'melee').")
    const o: BrainOptions = typeof what === 'string' ? { ...more, kind: what } : typeof what === 'function' ? { ...more, states: { think: what }, start: 'think' } : { ...what, ...more }; check(o, 'BrainOptions', 'g.brain'); return this.make(e, o)
  }
  private make(e: Entity, o: GuardOptions): Brain {
    const KINDS: Record<string, KindDef> = (e as any)._minds ?? FEET, wheels = KINDS !== FEET // vehicles have minds of their own
    if (o.kind && !KINDS[o.kind]) fail(`g.brain(): there is no behaviour called "${o.kind}"${wheels ? ' for a vehicle' : FLY.includes(o.kind) ? ' on foot: it is for vehicles' : ''}.`, `${suggest(o.kind, Object.keys(KINDS))} Or write your own: g.brain(e, { states: { … } }).`)
    if (!o.kind && !o.states && o.attacks) o = { ...o, kind: 'melee' } // who has attacks fights
    if (!o.kind && !o.states) fail('g.brain() was not told how to behave.', `Pass one of: ${Object.keys(KINDS).join(', ')}, or { states: { … } }, or a function that runs on every step.`)
    const def = KINDS[o.kind ?? 'custom'] ?? FEET.custom, full = { ...BASE, ...def.set } as Full; for (const k in o) if ((o as any)[k] !== undefined) (full as any)[k] = (o as any)[k]
    const stops = o.patrol ? stopsOf(this.g, o.patrol) : []; if (stops.length) full.patrol = stops.map((s) => s.at); if (o.light === 'seek') { full.shadows = o.shadows ?? true; full.memory = o.memory ?? 2.5 }
    if (e.brain) e.brain.end(); const L = wheels && (o.leader ?? (o.kind === 'wingman' ? this.g.players.find((p) => p.entity?.alive)?.entity : undefined)); if (L && !e.team) e.team = L.team ??= 'us'; if (!def.peaceful) e.team ??= 'enemy'
    const legs = o.kind === 'turret' || wheels ? undefined : this.legs(e)
    if (legs) { if (full.speed) { if (legs.walker) setRun(e, full.speed); legs.speed = full.speed; legs.walkSpeed = full.speed * 0.45 } if (full.jump) { const n = full.jump === true ? 3 : full.jump; legs.can = { ...legs.can, jump: n } } if (full.fly) legs.fly = full.fly; if (full.swim) { legs.dive = full.swim === true ? 0.4 : full.swim; if (!(this.g as any).water?.height) warn(`${e.label} was told to swim, but there is no water.`, 'Make some first: g.water({ level: 0 }).') } if (legs.floating) wings(e, legs.dive > 0) }
    // Everything faces +Z until told otherwise. Somebody who is here to fight should not start with their back to the player.
    if (!def.peaceful && !def.keeps && e.yaw === 0 && !o.patrol) { const p = this.g.players.map((q) => q.entity).filter((x): x is Entity => !!x && x.alive && x !== e).sort((x, y) => x.dist(e) - y.dist(e))[0]; if (p && !wheels) e.face(p) }
    const states: Record<string, BrainState> = { ...(o.kind && !wheels ? FEET.custom.states : {}), ...def.states, ...o.states }, b = new Brain(this, e, full, states, def), start = o.start ?? (o.kind ? def.start ?? 'idle' : Object.keys(o.states!)[0])
    b.asked = o; b.stops = stops; if (o.alarm) { b.alarm = this.alarm(o.alarm === true ? '' : o.alarm); b.alarm.guards.push(b) } b.arena = this.sending; e.brain = b; this.brains.push(b); def.init?.(b); if (!states[start]) fail(`g.brain(): start is "${start}", but there is no such state.`, suggest(start, Object.keys(states))); b.go(start); return b
  }
  /** Makes a guard who is there to be crept past. */
  guard(e: Entity, o: GuardOptions = {}): Brain {
    if (!(e instanceof Entity)) fail('g.guard() needs somebody first.', "Example: g.guard(g.character('guard_m_1', { pos: [4, 6], hp: 40 }), { patrol: [[4, 6], [-4, 6]] })."); check(o, 'GuardOptions', 'g.guard')
    const b = this.make(e, { kind: 'guard', shadows: true, signs: true, alarm: true, minds: true, tracks: true, notice: 1.3, takedown: 'sleep', ...o, states: { ...WATCH, ...o.states } }), { g } = this, x = e as any; b.keen = true; if (b.o.minds && x.opts && !x.nerves) x.opts = { corpse: 45, ...x.opts } // the dead lie there long enough to be found
    if (b.o.takedown && g.use && g.inputs?.index?.has('interact')) g.use(e, { label: t`Take down` /* button: overpowers a guard from behind, without a sound */, r: 1.7, prefer: 2, when: (w) => open(b, w), run: (w) => { b.takedown(w) } }); return b
  }
  /** @internal until then nobody notices anybody */ truce = -1
  /** @internal somebody came back to life: who hunts whom is asked anew, after some seconds in which nobody notices anybody */ calm(seconds: number) { this.lists.clear(); this.truce = this.g.time + seconds; for (const a of this.alarms.values()) a.calm() }
  /** @internal */ taps?: Taps
  /** The map round those who think is made in the first step of a scene: see Nav.open(). */ private opened = false
  private open() {
    this.opened = true; const { g } = this; if (g.sceneName === 'title') return
    this.nav.open(this.crowd.legs.filter((l) => l.e.alive && !l.pilot && !l.floating && !l.e.asleep).map((l) => ({ L: l.L, at: l.e.pos, hops: l.can.jump > 0 || l.can.drop > 0 })), g.players.map((p) => p.entity).filter((e): e is Entity => !!e?.alive).map((e) => e.pos))
  }
  /** @internal */ tick(dt: number) {
    if (!this.opened) this.open(); this.nav.tick(); this.taps?.before(); const g = this.g, L = this.crowd.legs, D = this.dangers; for (let i = D.length - 1; i >= 0; i--) if (D[i].cancelled || g.time >= D[i].until + D[i]._stay) D.splice(i, 1)
    if (g.clock.tick % 6 === 0) for (const [t, s] of this.eyes) { if (!t.alive) { this.eyes.delete(t); continue } s.now = s.next; s.by = s.then; s.next = 0; s.then = undefined }
    this.crowd.minds = true; this.bots.tick(dt); this.pace.tick(dt); this.watch.tick(); for (const a of this.alarms.values()) a.tick(dt); for (const b of [...this.brains]) if (!b.e.asleep) b.tick(dt); this.crowd.minds = false
    if (g.clock.tick % 60 === 0) { for (let i = L.length - 1; i >= 0; i--) if (!g.entities.includes(L[i].e)) { L[i].end(); L.splice(i, 1) } for (const t of [...this.rings.keys()]) if (!t.alive) this.rings.delete(t) }
    if (!L.length) { this.taps?.after(dt); return }
    // In a horde each one plans its steps less often; between plans it keeps its speed. Whoever rests far away belongs to none, and takes no step.
    this.crowd.sort(); let all = 0; for (const l of L) if (!l.e.asleep) all++; const n = this.crowd.lazy = all > 240 ? 3 : all > 120 ? 2 : 1
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (l.e.asleep) { l.rests(); continue } if (n > 1 && !l.pilot && (g.clock.tick + l.e.id) % n) continue; try { l.tick(l.pilot ? dt : dt * n) } catch (e) { guard(`${l.e.label} walking`, () => { throw e }) } }
    this.taps?.after(dt)
  }
  reset() { this.opened = false; this.alarms.clear(); this.eyes.clear(); this.watch.reset(); this.truce = -1; this.nav.reset(); this.crowd.legs.length = 0; for (const b of this.brains) b.on = false; this.brains.length = 0; this.pace.reset(); this.rings.clear(); this.lists.clear(); this.level = undefined; this.dangers.length = this.coming.length = 0; this.most = undefined; this.cones.clear(); this.signs.clear(); this.show.clear(); this.bots.reset(); this.taps?.reset() }
}
const FLY = ['fighter', 'bomber', 'drone', 'wingman', 'escort', 'cruiser']
const BASE: Partial<BrainOptions> = { sight: 16, fov: 2.3, hearing: 1, range: 1.5, cooldown: 1.6, damage: 10, push: 5, aggression: 0.5, windup: 0.5, notice: 0.35, memory: 5, calls: 12, roam: 0 }

declare module '../core/entity' {
  interface EntityOptions {
    /** Gives it a mind: 'melee', 'ranged', 'guard', 'animal', 'villager', 'boss' … or options. See: docs ai */
    brain?: BrainKind | BrainOptions
  }
  interface Entity {
    /** Its mind, if it has one: e.brain.state, e.brain.target. */ brain?: Brain
    /** How well whoever is after it sees it now: 0 nobody does, 1 plainly. For displays and rules. */ readonly seen: number
    /** How easy it is to see here and now, whoever looks: 0 not at all, 1 plain to see. Light, crouching, moving and cover. */ readonly exposure: number
    /** How well something hides it, 0 not to 1 wholly: bushes, tall grass, smoke, a cloak. Set it: g.zone({ pos, r: 3, enter: (w) => { w.cover = 0.7 }, leave: (w) => { w.cover = 0 } }). */ cover?: number
  }
}
declare module '../game' {
  interface Game {
    /** Everything that thinks: g.ai.skill, g.ai.brains. */
    ai: Ai
    /** The walkable map: ways, random places, zones, doors, links. g.nav.show() draws it. */
    nav: Nav
    /** The way from one place to another as a list of corners, or null when there is none. Works over everything that was built, on all storeys. */
    path(from: Place, to: Place, o?: NavPathOptions): Vector3[] | null
    /** Gives an entity a mind: g.brain(orc, 'melee', { damage: 12 }). It sees, hears, hunts and fights by itself. */
    brain(e: Entity, what: BrainKind | BrainOptions | ((b: Brain, dt: number) => unknown), o?: BrainOptions): Brain
    /** Makes somebody a guard for a game of sneaking: g.guard(e, { patrol: [[0, 0], [8, 0]] }). It sees by light, hears steps and doors, stops and looks about on its round, goes to see what is wrong, calls the others, opens the locker you slipped into, wakes who sleeps. All about it: docs stealth. */
    guard(e: Entity, o?: GuardOptions): Brain
    /** The alarm that guards share: .level ('calm', 'caution', 'search', 'alert'), .left, .raise(place, who), .warn(place), .calm(); g.on('alarm', (level, was) => …). */
    readonly alarm: Alarm
    /** Makes a sound that brains can hear: loud is the distance in metres at which it carries (steps 8, a door 12, a shot 30). Walls muffle it. */
    noise(at: Place, loud?: number, by?: Entity): number
  }
}
let said = false
export const aiPlugin: Plugin = {
  name: 'ai', order: -5,
  install(g) {
    const ai = g.ai = new Ai(g); if (g.inputs?.taps) ai.taps = new Taps(ai); g.nav = ai.nav; g.path = (a, b, o) => ai.nav.path(a, b, o); g.brain = (e, what, o) => ai.brain(e, what, o); g.guard = (e, o) => ai.guard(e, o); Object.defineProperty(g, 'alarm', { get: () => ai.alarm(), configurable: true })
    for (const [k, get] of Object.entries({ seen() { return (this as any).g.ai.seenBy(this)?.now ?? 0 }, exposure() { const e = this as any; return e.hiding || e.hidden === true ? 0 : Math.min(1, openness(e.g, e) / 1.25) } } as Record<string, (this: unknown) => number>)) Object.defineProperty(Entity.prototype, k, { get, set(this: object, value: unknown) { Object.defineProperty(this, k, { value, writable: true, enumerable: true, configurable: true }) } /* games may keep something of their own under that name */, configurable: true })
    g.noise = (at, loud = 10, by) => { if (at === undefined) fail('g.noise() was given no place.', 'Example: g.noise(bottle.pos, 15, hero).'); by ??= at instanceof Entity ? at : undefined; const n = ai.noise(at, loud, by); said = true; g.emit('noise', at, loud, by); said = false; return n }
    // Whatever makes an entity takes the brain option.
    for (const name of ['character', 'creature', 'model', 'prop', 'add', 'mesh', 'box', 'ball', 'cylinder', 'cone', 'capsule']) { const make = (g as any)[name]; if (typeof make === 'function') (g as any)[name] = Object.assign((...a: any[]) => { const last = a[a.length - 1]; if (!last?.brain || last instanceof Entity) return make.apply(g, a); const { brain, ...o } = last, e = make.apply(g, [...a.slice(0, -1), o]); if (e instanceof Entity) ai.brain(e, brain); return e }, make) }
  },
  // Guns and explosions tell of their noise by an event.
  sceneStart(g) { g.on('view', (rig: { three: Camera }) => g.ai.look(rig)); for (const [what, rest] of [['checkpoint', 8], ['resume', 20], ['paper', 8]] as const) g.on(what, (_: unknown, auto?: unknown) => { if (auto !== 'by itself') g.ai.pace.hush(rest) })
    g.on('death', (e: Entity) => { e.data.$died = g.time }); g.ai.watch.listen()
    g.on('noise', (at: Place, loud: number, by?: Entity) => { if (!said) g.ai.noise(at, loud, by) })
  },
  tick(g, dt) { g.ai.tick(dt); keepOff(g, dt) },
  frame(g, dt) { g.ai.frame(dt); g.ai.taps?.frame(dt) },
  sceneEnd(g) { g.ai.reset() },
}
