// The minds of everything that is not a person: finding ways, moving, senses, behaviours, waves, players played by the computer.
import { Taps } from './tap'
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { angleTo, toVec, yawOf, type Place, type Tint } from '../core/math'
import { Nav, type NavPathOptions } from './nav'
import { Crowd, giveLegs, Legs } from './legs'
import { noise } from './sense'
import { Brain, type BrainKind, type BrainOptions, type BrainState, type Full, type KindDef } from './brain'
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
export type { BossAttack, BossPhaseOptions, BrainKind, BrainOptions, BrainState } from './brain'
export type { Alert, Senses } from './sense'
export type { AttackKind, AttackOptions } from './attacks'
import type { Telegraph } from '../fx/decals'
export type { NavShowOptions } from './show'
export { Spawner, Squad, Waves } from './waves'
export type { SpawnPlaceOptions, SpawnerOptions, SquadOptions, WaveOptions, WavesOptions } from './waves'
export { Autopilot } from './bots'
export type { AutopilotOptions, BotKind, BotOptions } from './bots'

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
    const f = b.o.foe, T = this.g.clock.tick; if (f instanceof Entity) return f.alive ? [f] : []
    const key = typeof f === 'string' ? '#' + f : typeof f === 'function' ? '=' + b.e.id : '@' + (b.e.team ?? ''), l = this.lists.get(key); if (l && T - l.at < 6 && T >= l.at) return l.list
    let list: Entity[]
    if (typeof f === 'string') list = this.g.all(f)
    else if (typeof f === 'function') list = this.g.entities.filter((e) => e.alive && e !== b.e && f(e))
    else { const team = b.e.team, players = this.g.players.map((p) => p.entity).filter((e): e is Entity => !!e && e.alive && !(team && e.team === team)); list = team ? this.g.entities.filter((e) => e.alive && e.maxHp > 0 && e.team && e.team !== team && !e.is('neutral') && !players.includes(e)) : []; list = players.concat(list) }
    this.lists.set(key, { at: T, list }); return list
  }
  ring(t: Entity) { let r = this.rings.get(t); if (!r) this.rings.set(t, r = new Ring(this, t)); return r }
  release(b: Brain) { for (const r of this.rings.values()) r.leave(b) }
  strike(b: Brain, t: Entity, o: Record<string, any>) { return strike(this, b, t, o) }
  shoot(b: Brain, t: Entity, o: Record<string, any>) { return shoot(this, b, t, o) }
  /** Can the player who steers this entity see that one? Worked out from their view angle, not from the picture, so that it is the same on every machine. */
  inView(target: Entity, e: Entity): boolean {
    const p = this.g.players.find((q) => q.entity === target); if (!p) return true
    const m = p.camera?.mode, d = target.dist(e); if (m !== 'third' && m !== 'first') return d < 17
    const back = m === 'third' ? 4.5 : 0, y = p.input.yaw, x = e.pos.x - target.pos.x + Math.sin(y) * back, z = e.pos.z - target.pos.z + Math.cos(y) * back; return Math.abs(angleTo(y, yawOf(x, z))) < 0.82
  }
  /** Brings others of the same team within earshot. */
  shout(b: Brain, t: Entity, far: number) {
    for (const x of this.brains) if (x !== b && x.on && x.level !== 'alert' && x.e.team && x.e.team === b.e.team && !x.def.peaceful && x.e.dist(b.e) < far * (this.g.physics.clear(b.e.pos.clone().setY(b.e.pos.y + 1.4), x.e.pos.clone().setY(x.e.pos.y + 1.4)) ? 1 : 0.5)) x.after(this.g.range(0.25, 0.8), () => { if (t.alive && x.level !== 'alert') { x.senses.tell(t); x.senses.sees = false } })
    b.e.emit('call', t)
  }
  /** A warning on the ground: a circle that fills up until something lands there. */
  mark(at: Place, r: number, seconds: number, color?: Tint): Telegraph { return this.g.telegraph({ at, size: r, seconds, ...(color === undefined ? {} : { color }) }) }
  /** How many may attack the same target at once. Default by skill, 1 to 3. */ most?: number
  /** @internal */ frame(dt: number) { this.cones.frame(dt); this.signs.frame(dt); this.show.frame() }
  noise(at: Place, loud: number, by?: Entity) { return noise(this.g, this.brains, at, loud, by) }
  /** @internal */ drop(b: Brain) { const i = this.brains.indexOf(b); if (i >= 0) this.brains.splice(i, 1); this.release(b) }

  /** Gives an entity a mind. */
  brain(e: Entity, what: BrainKind | BrainOptions | ((b: Brain, dt: number) => unknown), more?: BrainOptions): Brain {
    if (!(e instanceof Entity)) fail('g.brain() needs an entity first.', "Example: g.brain(g.character('toy_barbarian', { pos: [4, 6], hp: 40 }), 'melee').")
    let o: BrainOptions = typeof what === 'string' ? { ...more, kind: what } : typeof what === 'function' ? { ...more, states: { think: what }, start: 'think' } : { ...what, ...more }; check(o, 'BrainOptions', 'g.brain')
    const KINDS: Record<string, KindDef> = (e as any)._minds ?? FEET, wheels = KINDS !== FEET // vehicles have minds of their own
    if (o.kind && !KINDS[o.kind]) fail(`g.brain(): there is no behaviour called "${o.kind}"${wheels ? ' for a vehicle' : FLY.includes(o.kind) ? ' on foot: it is for vehicles' : ''}.`, `${suggest(o.kind, Object.keys(KINDS))} Or write your own: g.brain(e, { states: { … } }).`)
    if (!o.kind && !o.states && o.attacks) o = { ...o, kind: 'melee' } // who has attacks fights
    if (!o.kind && !o.states) fail('g.brain() was not told how to behave.', `Pass one of: ${Object.keys(KINDS).join(', ')}, or { states: { … } }, or a function that runs on every step.`)
    const def = KINDS[o.kind ?? 'custom'] ?? FEET.custom, full = { ...BASE, ...def.set } as Full; for (const k in o) if ((o as any)[k] !== undefined) (full as any)[k] = (o as any)[k]
    if (e.brain) e.brain.end(); const L = wheels && (o.leader ?? (o.kind === 'wingman' ? this.g.players.find((p) => p.entity?.alive)?.entity : undefined)); if (L && !e.team) e.team = L.team ??= 'us'; if (!def.peaceful) e.team ??= 'enemy'
    const legs = o.kind === 'turret' || wheels ? undefined : this.legs(e)
    if (legs) { if (full.speed) { if (legs.walker) setRun(e, full.speed); legs.speed = full.speed; legs.walkSpeed = full.speed * 0.45 } if (full.jump) { const n = full.jump === true ? 3 : full.jump; legs.can = { ...legs.can, jump: n } } if (full.fly) legs.fly = full.fly; if (full.swim) { legs.dive = full.swim === true ? 0.4 : full.swim; if (!(this.g as any).water?.height) warn(`${e.label} was told to swim, but there is no water.`, 'Make some first: g.water({ level: 0 }).') } if (legs.floating) wings(e, legs.dive > 0) }
    // Everything faces +Z until told otherwise. Somebody who is here to fight should not start with their back to the player.
    if (!def.peaceful && !def.keeps && e.yaw === 0 && !o.patrol) { const p = this.g.players.map((q) => q.entity).filter((x): x is Entity => !!x && x.alive && x !== e).sort((x, y) => x.dist(e) - y.dist(e))[0]; if (p && !wheels) e.face(p) }
    const states: Record<string, BrainState> = { ...(o.kind && !wheels ? FEET.custom.states : {}), ...def.states, ...o.states }, b = new Brain(this, e, full, states, def), start = o.start ?? (o.kind ? def.start ?? 'idle' : Object.keys(o.states!)[0])
    b.asked = o; b.arena = this.sending; e.brain = b; this.brains.push(b); def.init?.(b); if (!states[start]) fail(`g.brain(): start is "${start}", but there is no such state.`, suggest(start, Object.keys(states))); b.go(start); return b
  }
  /** @internal */ taps?: Taps
  /** @internal */ tick(dt: number) {
    this.nav.tick(); this.taps?.before(); const g = this.g, L = this.crowd.legs, D = this.dangers; for (let i = D.length - 1; i >= 0; i--) if (D[i].cancelled || g.time >= D[i].until + D[i]._stay) D.splice(i, 1)
    this.bots.tick(dt); this.pace.tick(dt); for (const b of [...this.brains]) b.tick(dt)
    if (g.clock.tick % 60 === 0) { for (let i = L.length - 1; i >= 0; i--) if (!g.entities.includes(L[i].e)) { L[i].end(); L.splice(i, 1) } for (const t of [...this.rings.keys()]) if (!t.alive) this.rings.delete(t) }
    if (!L.length) { this.taps?.after(dt); return }
    // In a horde each one plans its steps less often; between plans it keeps its speed.
    this.crowd.sort(); const n = this.crowd.lazy = L.length > 240 ? 3 : L.length > 120 ? 2 : 1
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (n > 1 && !l.pilot && (g.clock.tick + l.e.id) % n) continue; try { l.tick(l.pilot ? dt : dt * n) } catch (e) { guard(`${l.e.label} walking`, () => { throw e }) } }
    this.taps?.after(dt)
  }
  reset() { this.nav.reset(); this.crowd.legs.length = 0; for (const b of this.brains) b.on = false; this.brains.length = 0; this.pace.reset(); this.rings.clear(); this.lists.clear(); this.level = undefined; this.dangers.length = this.coming.length = 0; this.most = undefined; this.cones.clear(); this.signs.clear(); this.show.clear(); this.bots.reset(); this.taps?.reset() }
}
const FLY = ['fighter', 'bomber', 'drone', 'wingman', 'escort', 'cruiser']
const BASE: Partial<BrainOptions> = { sight: 16, fov: 2.3, hearing: 1, range: 1.5, cooldown: 1.6, damage: 10, push: 5, aggression: 0.5, windup: 0.5, notice: 0.35, memory: 5, calls: 12, roam: 0 }

declare module '../core/entity' {
  interface EntityOptions {
    /** Gives it a mind: 'melee', 'ranged', 'guard', 'animal', 'villager', 'boss' … or options. See: docs ai */
    brain?: BrainKind | BrainOptions
  }
  interface Entity { /** Its mind, if it has one: e.brain.state, e.brain.target. */ brain?: Brain }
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
    /** Makes a sound that brains can hear: loud is the distance in metres at which it carries (steps 8, a door 12, a shot 30). Walls muffle it. */
    noise(at: Place, loud?: number, by?: Entity): number
  }
}
let said = false
export const aiPlugin: Plugin = {
  name: 'ai', order: -5,
  install(g) {
    const ai = g.ai = new Ai(g); if (g.inputs?.taps) ai.taps = new Taps(ai); g.nav = ai.nav; g.path = (a, b, o) => ai.nav.path(a, b, o); g.brain = (e, what, o) => ai.brain(e, what, o)
    g.noise = (at, loud = 10, by) => { if (at === undefined) fail('g.noise() was given no place.', 'Example: g.noise(bottle.pos, 15, hero).'); by ??= at instanceof Entity ? at : undefined; const n = ai.noise(at, loud, by); said = true; g.emit('noise', at, loud, by); said = false; return n }
    // Whatever makes an entity takes the brain option.
    for (const name of ['character', 'creature', 'model', 'prop', 'add', 'mesh', 'box', 'ball', 'cylinder', 'cone', 'capsule']) { const make = (g as any)[name]; if (typeof make === 'function') (g as any)[name] = Object.assign((...a: any[]) => { const last = a[a.length - 1]; if (!last?.brain || last instanceof Entity) return make.apply(g, a); const { brain, ...o } = last, e = make.apply(g, [...a.slice(0, -1), o]); if (e instanceof Entity) ai.brain(e, brain); return e }, make) }
  },
  // Guns and explosions tell of their noise by an event.
  sceneStart(g) { for (const what of ['checkpoint', 'resume', 'paper']) g.on(what, () => g.ai.pace.hush(20))
    g.on('death', (e: Entity) => { e.data.$died = g.time })
    g.on('noise', (at: Place, loud: number, by?: Entity) => { if (!said) g.ai.noise(at, loud, by) })
    // Through one's own eyes a grab or a blow is a shock: whoever took one gets a moment to run before the next lands.
    g.on('hurt', (e: Entity, i: any) => { const p = (e as any).player, by = i?.from as Entity | undefined; if (!p || p.bot || p.camera.mode !== 'first' || i.soft || !(i.amount > 0) || !by?.brain || by.dist(e) > 4) return; e.safe = Math.max(e.safe, 0.8); for (const b of g.ai.brains) if (b.target === e) b.spare((b.e === by ? 1.5 : 1.1) * (1.3 - 0.6 * b.skill)) })
  },
  tick(g, dt) { g.ai.tick(dt); keepOff(g, dt) },
  frame(g, dt) { g.ai.frame(dt); g.ai.taps?.frame(dt) },
  sceneEnd(g) { g.ai.reset() },
}
