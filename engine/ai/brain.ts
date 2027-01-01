// A mind: what it knows (senses), what it is doing (one state of a small state machine), and the verbs its states use.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail, guard, suggest } from '../core/errors'
import { angleTo, clamp, dampAngle, toVec, yawOf, type Place } from '../core/math'
import type { Ai } from './ai'
import { armsLength } from './space'
import { Senses, type Alert } from './sense'
import type { Alarm } from './alarm'
import { moth } from './moth'
import { follows } from './tracks'
import { takes, type Stop, type StopOptions } from './watch'
import { act, gaze, knock, level, lunge, radiusOf, wear } from './body'
import { attackOf, isShot, perform, type Attack, type AttackOptions } from './attacks'
import type { Telegraph, TelegraphOptions } from '../fx/decals'
import { dye, leave, type Leaves } from '../kit/status'

/** What a state may be: a function that runs on every step, or an object with enter, tick and exit. Return another state's name to go there. */
export type BrainState = ((b: Brain, dt: number) => unknown) | { enter?: (b: Brain) => unknown; tick?: (b: Brain, dt: number) => unknown; exit?: (b: Brain) => unknown }
/** One of a boss's attacks: the name of a built-in one, or your own. It may be async: use b.wait(seconds) to let time pass. */
export type BossAttack = string | ((b: Brain) => void | Promise<void>)
export interface BossPhaseOptions {
  /** Starts when health falls to this share, 1 to 0. */
  below: number
  /** What it does, one after another, over and over: combo, spin, summon, rest, any of the marked attacks (cone, slam, ring, charge, leap, volley, shot, fan) by name or with options { kind: 'ring', r: 8 }, or functions of your own. */
  pattern: (BossAttack | AttackOptions)[]
  /** Multiplies speed and shortens pauses. Default 1. */
  pace?: number
  /** Runs when the phase begins. */
  enter?: (b: Brain) => void
}
export type BrainKind = 'melee' | 'ranged' | 'charger' | 'swarm' | 'zombie' | 'ambusher' | 'guard' | 'sniper' | 'healer' | 'coward' | 'flyer' | 'hunter' | 'stalker' | 'turret' | 'animal' | 'villager' | 'companion' | 'boss' | 'wander' | 'flee' | 'fighter' | 'bomber' | 'drone' | 'wingman' | 'escort' | 'cruiser'
export interface BrainOptions {
  /** The ready-made behaviour to start from. Vehicles that fly take fighter, bomber, sniper, drone, wingman, escort and cruiser. */
  kind?: BrainKind
  /** How far it sees, in metres. */
  sight?: number
  /** How wide it sees, in radians. Default 2.3. Once alarmed it looks all round. */
  fov?: number
  /** How well it hears: 1 is normal, 0 deaf, 2 twice as far. */
  hearing?: number
  /** Whom it goes for: a tag, an entity or a test. Default: everybody with health on another team, which includes the players. */
  foe?: string | Entity | ((e: any) => boolean)
  /** How far its attack reaches, in metres. */
  range?: number
  /** Attacks that show on the ground before they land, in place of the plain blow or shot: ['cone', 'charge', { kind: 'ring', r: 6, hole: 2 }]. It picks what suits the distance; whatever stuns it calls them off. Names: cone, slam, ring, charge, leap, volley, shot, fan, burst; or your own async function. */
  attacks?: Attack[]
  /** Share of its full health that one hit must take to break off a marked attack, 0 to 1. Default 0.25; a boss cannot be broken but by a stun. */
  poise?: number
  /** Seconds a shut door holds it up while it hunts: it beats against it before it opens. Default 1.2 for the creatures of horror and the dead, else 0. */
  doors?: number
  /** Seconds between its attacks. */
  cooldown?: number
  /** Health one hit takes. */
  damage?: number
  /** Knock-back of a hit, in metres per second. */
  push?: number
  /** Running speed, in metres per second. */
  speed?: number
  /** 0 hangs back, 1 is always at you. */
  aggression?: number
  /** 0 clumsy to 1 deadly: how fast it reacts, how well it aims, how many attack at once. Default from the player's difficulty option, else 0.5. */
  skill?: number
  /** Seconds of warning before a blow lands. Never shorter than 0.25. */
  windup?: number
  /** Where it belongs: it returns there when it is calm. Default where it stands. */
  home?: Place
  /** Metres it may stray from home before it gives up a chase. Default no limit. */
  leash?: number
  /** Its round while it is calm: places, or { at, wait: 3, look: [x, z] } for a stop of its own. */
  patrol?: (Place | StopOptions)[]
  /** Metres it strolls about while it is calm. 0 stands still. */
  roam?: number
  /** Seconds it takes to be sure of somebody at middle distance. Raise it for sneaking games. Default 0.35. */
  notice?: number
  /** Seconds it goes on hunting somebody it no longer sees. Default 5. */
  memory?: number
  /** Comes in a rhythm: a sound far off, a visit, then 20 to 40 seconds of peace; one at a time, not right after a checkpoint, a new room or a paper, and in the first minute only when a new goal, a shot or a loud noise calls it. Default true in a scene that begins in the look horror, for creatures that fight by hand: not for guards, patrols, whoever has a gun, `cone` or `signs`, bosses, and what g.waves and g.spawner send. */
  hunts?: boolean
  /** Without mercy: no rhythm in the look horror, it hunts from the first second on. For a chase you stage yourself. */
  relentless?: boolean
  /** Shows on the ground what it sees, stopped by walls and coloured by its mood. For sneaking games. */
  cone?: boolean
  /** Shows ? over its head when it grows suspicious and ! when it has seen somebody. */
  signs?: boolean
  /** Light and shadow matter to its eyes: people in the sun or under a lamp are seen from afar, those in the dark only close by; crouching and standing still help. How far, in metres: docs stealth. Default false; g.guard: true. */
  shadows?: boolean
  /** What light does to it. 'seek': lamps, flares and whoever carries a torch draw it. 'flee': it keeps to the dark and backs away from a beam. 'freeze': it cannot move while light is on it. */
  light?: 'seek' | 'flee' | 'freeze'
  /** Follows prints in snow, ash, sand, mud, dry and rotten ground, and those of wet soles, to whoever left them (docs regions). Default: guards of g.guard do; a hound or a hunter with { tracks: true }. */
  tracks?: boolean
  /** Metres at which its shout brings others of its team. Default 12, 0 keeps quiet. */
  calls?: number
  /** Jumps over gaps up to this wide, in metres. true is 3. */
  jump?: boolean | number
  /** Hovers at this height above the ground, in metres. */
  fly?: number
  /** Lives in the water and never leaves it: swims this deep under the surface, in metres. true is 0.4. For fish and sharks. */
  swim?: boolean | number
  /** Passed on to g.shoot, on top of its own settings: { model: 'arrow', speed: 30, color: 'cyan' }. */
  shot?: Record<string, any>
  /** Passed on to the character's strike(), on top of its own settings: { move: 'punch', arc: 1.5 }. */
  strike?: Record<string, any>
  /** Moves a character plays: { idle, windup, shoot, eat, taunt … }: your own names for them. */
  moves?: Record<string, string>
  /** For companions: whom it stays with. Default the player. */
  leader?: Entity
  /** For villagers: places it visits. */
  places?: Place[]
  /** For bosses: what it does at which health. */
  phases?: BossPhaseOptions[]
  /** Your own states, added to the ready-made ones or used alone. */
  states?: Record<string, BrainState>
  /** The state it begins in. */
  start?: string
  /** Does the attack itself in place of the built-in blow or shot. */
  onAttack?: (target: any, b: Brain) => void
  /** It has just become sure of somebody. */
  onSee?: (target: any, b: Brain) => void
  /** It has just lost track of its target. */
  onLose?: (target: any, b: Brain) => void
  /** Its mood changed: 'calm', 'suspicious', 'alert' or 'lost'. Good for marks over its head and for music. */
  onAlert?: (level: Alert, b: Brain) => void
  /** Runs on every step, whatever state it is in. */
  tick?: (b: Brain, dt: number) => void
}
/** What g.guard takes besides the options of every mind. */
export interface GuardOptions extends BrainOptions {
  /** Shares an alarm (g.alarm) with the others: one calls, the nearest three come, then they search, then they are careful for a while. A name makes an alarm of its own. Default true. */
  alarm?: boolean | string
  /** Goes to see doors that stand open, lamps that went out and who lies on the ground, and shuts, lights and wakes them. Default true. */
  minds?: boolean
  /** What [interact] does to it from behind while it has noticed nothing: 'sleep', 'kill', or false for nothing. Default 'sleep'. */
  takedown?: 'sleep' | 'kill' | false
  /** Seconds it lies there after a takedown, unless another guard wakes it. Default 45. */
  sleeps?: number
}
/** Settings of a behaviour after defaults. */
export type Full = Required<Pick<BrainOptions, 'sight' | 'fov' | 'hearing' | 'range' | 'cooldown' | 'damage' | 'push' | 'aggression' | 'windup' | 'notice' | 'memory' | 'calls' | 'roam'>> & Omit<GuardOptions, 'patrol'> & { patrol?: Place[] }
export interface KindDef { about: string; set: Partial<BrainOptions>; start?: string; /** Harms nobody by itself. */ peaceful?: boolean; /** Keeps the way it was made to look. */ keeps?: boolean; states: Record<string, BrainState>; init?: (b: Brain) => void }

const BEASTS = /^real_(gaunt|screamer|crawler|hound|husk|frozen|drowned|brute|wraith|mannequin|waif|stilt|pall|yoke)|zombie/
/** Somebody's mind. Everything a state needs is here: b.target, b.sees, b.dist, b.attack(), b.go('state'). */
export class Brain {
  readonly g: Game; readonly senses: Senses
  state = ''; /** Seconds in this state. */ t = 0
  /** Your own values. */ mem: Record<string, any> = {}
  readonly home = new Vector3(); homeYaw = 0
  /** 0..1. */ skill: number
  /** The kind it was made from. */ kind: string
  on = true
  /** @internal sent by waves or a spawner: it comes for a fight */ arena = false
  /** The options the game gave, without the defaults. */ asked: BrainOptions = {}
  private was = ''; private timers = new Map<string, number>(); private dazed = 0; private waits: { at: number; go: () => void; state: string; run: unknown }[] = []
  /** @internal */ act: { until: number; hit: number; done: boolean; run: () => void } | null = null
  /** @internal */ ringAngle = 0; ringSince = -1; seen = false
  /** The marked attacks it has. */ private arts: ReturnType<typeof attackOf>[]; private next = -1; private lastArt = -1
  /** The alarm it shares. */ alarm?: Alarm; /** @internal its round */ stops: Stop[] = []; /** @internal made by g.guard: it minds doors, bodies and lamps */ keen = false
  /** Seconds it will still lie asleep; 0 is awake. */ asleep = 0; private zed?: { stop(seconds?: number): void }
  /** @internal the attack under way: marks and waits end with it */ run: { marks: Telegraph[]; at: number } | null = null
  constructor(readonly ai: Ai, readonly e: Entity, readonly o: Full, private states: Record<string, BrainState>, readonly def: KindDef) {
    const g = this.g = ai.g; this.kind = o.kind ?? 'custom'; this.skill = clamp(o.skill ?? ai.skill); toVec(o.home ?? e, this.home, (x, z) => g.groundAt(x, z)); this.homeYaw = e.yaw
    // The difficulty the player chose changes blows and ears too, but not those of friends.
    if (o.skill === undefined && ai.chosen && !(e.team && g.players.some((p) => p.entity?.team === e.team))) { const k = this.skill - 0.5; o.damage = +(o.damage * (1 + (k > 0 ? 0.75 : 1) * k)).toFixed(2); o.hearing *= 1 + 0.9 * k }
    this.senses = new Senses(g, e, o, () => ai.foesOf(this), (now, was) => this.mood(now, was))
    this.arts = (o.attacks ?? []).map((a) => attackOf(a, `The brain of ${e.label}`)); e.on('stun', (s) => { this.cancel(); this.daze(typeof s === 'number' ? s : 1) })
    e.on('hurt', (i) => this.hurt(i)); e.on('touch', (x: any) => { if (x && this.on && this.hostile(x) && (!this.led || ai.pace.awake(this))) this.senses.tell(x) }); e.on('attack', (x: any) => { if (this.led && x?.player) this.after(0.45, () => { if (ai.pace.now === this) ai.pace.leave() }) }); e.on('death', () => this.end()); e.on('remove', () => this.end())
  }

  // ---- what it knows ----
  get target(): any { return this.senses.target }
  /** Sees its target now. */ get sees() { return this.senses.sees }
  /** 'calm', 'suspicious', 'alert' or 'lost'. */ get level() { return this.senses.level }
  /** Where the target was last seen, heard or felt. */ get last() { return this.senses.last }
  /** The last noise, if it is less than some seconds old. */ get heard() { const h = this.senses.heard; return h && this.g.time - h.time < 4 ? h : undefined }
  /** Metres to its target, from edge to edge. */
  get dist() { const t = this.target; return t ? this.gap(t) : Infinity }
  gap(t: any) { return this.e.dist(t) - this.size(t) - this.size(this.e) - armsLength(this.e, t) }
  size(t: any): number { return radiusOf(t) }
  /** Would it harm this entity? */
  hostile(x: any) { return this.ai.foesOf(this).includes(x) }
  /** @internal Whom it stays with, as a companion does: if the game names nobody the first who plays and is alive, which is the same one on every machine. */
  get leader(): Entity | undefined { const { players } = this.g; return this.o.leader ?? (players.find((p) => p.entity?.alive) ?? players[0])?.entity }
  /** @internal follows the rhythm of fear */ get led() { return this.ai.pace.leads(this) }
  /** @internal */ get idleState() { return this.states.idle ? 'idle' : this.def.start ?? this.o.start ?? this.state }
  /** Is it in the target's view, or near the middle of the screen of the player who steers the target? */
  get watched() { const t = this.target; return !t || this.ai.inView(t, this.e) }

  // ---- states ----
  /** Changes to another state. */
  go(name: string): void {
    const next = this.states[name]; if (!next) fail(`The brain of ${this.e.label} has no state "${name}".`, suggest(name, Object.keys(this.states)))
    const old: any = this.states[this.state]; if (old?.exit) guard(`state ${this.state}`, () => old.exit(this))
    this.was = this.state; this.state = name; this.t = 0; for (const w of this.waits) w.state === '*' || (w.at = Infinity); this.waits = this.waits.filter((w) => w.at < Infinity)
    this.e.emit('state', name); if (typeof next === 'object' && next.enter) { const to = guard(`state ${name}`, () => next.enter!(this)); if (typeof to === 'string' && this.state === name) this.go(to) }
  }
  /** The state before this one. */ get before() { return this.was }
  has(state: string) { return !!this.states[state] }
  /** For async attacks: await b.wait(0.5). Never comes back if the brain dies or changes its state first. */
  wait(seconds: number): Promise<void> { return new Promise((r) => { this.waits.push({ at: this.g.time + seconds, state: this.run ? '*' : this.state, run: this.run, go: () => { this.g.clock.woke = true; r() } }) }) }
  /** Has this timer run out? Starts it again if so: if (b.every('roar', 5)) … */
  every(name: string, seconds: number) { const t = this.timers.get(name) ?? -Infinity; if (this.g.time < t) return false; this.timers.set(name, this.g.time + seconds); return true }
  /** Seconds until a timer runs out. */ left(name: string) { return Math.max(0, (this.timers.get(name) ?? 0) - this.g.time) }
  /** @internal */ get slow() { return (this.level === 'alert' || this.level === 'lost') && this.on ? (this.o.doors ?? (BEASTS.test((this.e as any).modelName ?? '') ? 1.2 : 0)) * (1.3 - 0.6 * this.skill) : 0 }
  /** @internal no blow before this many seconds */ spare(seconds: number) { this.timers.set('attack', Math.max(this.timers.get('attack') ?? 0, this.g.time + seconds)) }
  /** Starts a timer. */ cool(name: string, seconds: number) { this.timers.set(name, this.g.time + seconds) }

  // ---- doing things ----
  /** Turns towards its target, or a place. */
  face(at: Place | undefined = this.target, rate = 9) { if (!at) return; const p = toVec(at === this.senses.last && this.senses.beyond || at, _v), dx = p.x - this.e.pos.x, dz = p.z - this.e.pos.z; if (dx * dx + dz * dz > 0.01 && !((this.e as any).rooted > 0.3)) this.e.yaw = dampAngle(this.e.yaw, yawOf(dx, dz), rate, 1 / 60) }
  /** Radians between where it looks and a place. */ off(at: Place) { const p = toVec(at, _v); return Math.abs(angleTo(this.e.yaw, yawOf(p.x - this.e.pos.x, p.z - this.e.pos.z))) }
  /** Plays a move if its body knows it. Returns the seconds it takes, or 0. */
  play(name: string, o?: { seconds?: number; speed?: number; upper?: number; fade?: number }): number { return act(this.e, this.o.moves?.[name] ?? name, o) }
  /** Says "watch out": seconds before something lands, and where, for marks on the ground and sounds. */
  warn(seconds: number, more: { at?: Vector3; r?: number; name?: string } = {}) { this.e.emit('windup', { seconds, target: this.target, ...more }) }
  /** True while a blow or a shot is under way. */ get busy() { return !!this.act }
  /** May it attack again? */ get ready() { return !this.act && this.g.time >= (this.timers.get('attack') ?? 0) && this.able && !((this.e as any).rooted > 0.05) }
  /** Strikes at its target: warns, hits after the wind-up if the target is still in reach, recovers. Returns false when it cannot now. */
  attack(o: Record<string, any> = {}): boolean { return this.ready && !!this.target && (this.arts.length && !this.run ? this.art() : this.ai.strike(this, this.target, o)) }
  /** Shoots at its target, leading it as well as its skill allows. */
  shoot(o: Record<string, any> = {}): boolean { return this.ready && !!this.target && (this.arts.length && !this.run ? this.art() : this.ai.shoot(this, this.target, o)) }
  /** Marks the ground for an attack of your own; it vanishes when the attacker is stunned or dies, and code waiting for it never goes on: const t = b.mark({ shape: 'circle', at: b.target, size: 3, seconds: 1 }); await t; b.hit(t, { damage: 20 }) */
  mark(o: TelegraphOptions): Telegraph { const t = this.g.telegraph({ from: this.e, ...o }); this.run?.marks.push(t); return t }
  /** Hurts every foe that stands in a mark, but not through walls. Returns how many. */
  hit(t: Telegraph, o: { damage?: number; push?: number; lift?: number; afflict?: Leaves; each?: (target: any, b: Brain) => void } = {}): number {
    let n = 0; const c = t._on ? t._on.pos : t.pos, y = c.y, own = this.e, open = (x: any) => this.g.physics.clear([c.x, y + 1, c.z], [x.pos.x, x.pos.y + 1, x.pos.z], [own, x, ...(t._on ? [t._on] : [])])
    for (const x of new Set<any>([this.target, ...this.ai.foesOf(this)])) { if (!x?.alive || Math.abs(x.pos.y - y) > 2.2 || !t.has(x, 0.12) || x.safe > 0 || !open(x)) continue; n++; const did = x.hurt(o.damage ?? this.o.damage, { from: this.e, push: knock(x, o.push ?? this.o.push), lift: o.lift, kind: 'strike' }); if (did > 0) this.e.emit('attack', x); o.each?.(x, this); if (!x.blocking) leave(x, o.afflict, this.e) }
    return n
  }
  /** Steps forward by some speed for a moment. */
  shove(d: { x: number; z: number }, speed: number, seconds: number) { lunge(this.e, d.x, d.z, speed, seconds) }
  /** Breaks off whatever attack is under way: its marks vanish and nothing lands. */
  cancel() {
    if (this.act && !this.act.done) this.act = null; const r = this.run; if (!r) return; this.run = null; this.act = null; for (const t of r.marks) if (!t.done) t.cancel(); this.waits = this.waits.filter((w) => w.run !== r)
    const e = this.e as any; e._legs?.stop(); if (e.charging > 0) e.charge(0); e._broke = (e._broke ?? 0) + 1; if (e.alive) { e.stop?.(); this.g.clock.after(0.02, () => dye(e)) } this.done(); this.mem.busy = false; this.cool('attack', Math.max(0.8, this.o.cooldown * 0.6)); if (e.alive) e.emit('broken')
  }
  /** @internal Runs an attack so that a stun can end it. busy keeps its states from doing anything else meanwhile. */
  begin(fn: () => unknown, busy = true): Promise<void> {
    const r = this.run = { marks: [] as Telegraph[], at: this.g.time }; if (busy) this.act = { hit: Infinity, until: Infinity, done: true, run: () => {} }
    // One of the game's own may go wrong: that is said, and it goes on with the next, instead of standing there for ever.
    const told = (x: unknown) => { guard(`${this.e.label} attack`, () => { throw x }) }; let p: Promise<unknown>; try { p = Promise.resolve(fn()).catch(told) } catch (x) { told(x); p = Promise.resolve() }
    return p.then(() => { if (this.run !== r) return new Promise<void>(() => {}); this.run = null; if (busy) this.act = null })
  }
  /** Which marked attack suits the distance: sets how close it wants to be. */
  private choose() {
    const A = this.arts, d = this.dist, w = A.map((a, i) => typeof a === 'function' ? 1.5 : (d <= a.far ? 3 : 1 / (1 + (d - a.far) * 0.4)) * (d < 1.6 && a.far > 5 ? 0.35 : 1) * (i === this.lastArt && A.length > 1 ? 0.3 : 1)); let v = this.g.rng.next() * w.reduce((s, x) => s + x, 0), i = 0; while (i < w.length - 1 && (v -= w[i]) > 0) i++
    this.next = i; const a = A[i]; this.o.range = typeof a === 'function' ? Math.max(this.asked.range ?? 2, 2) : a.far / 0.82
  }
  private art(): boolean {
    if (this.next < 0) this.choose(); const a = this.arts[this.next]; if (!this.turn(isShot(a)) || (typeof a !== 'function' && this.ai.ring(this.target).slot(this.g.time + a.windup * this.pressure) === undefined)) return false
    const cool = typeof a !== 'function' && a.cooldown !== undefined ? a.cooldown : this.o.cooldown * (1.35 - 0.6 * this.skill) * this.g.range(0.85, 1.2); this.lastArt = this.next; this.next = -1
    return this.use(a as Attack, () => { this.done(); this.cool('attack', cool) })
  }
  /** Begins one marked attack now, whatever its brain had in mind: b.use('leap'), b.use({ kind: 'ring', r: 7 }). b.busy is true until it is over. */
  use(what: Attack, then?: () => void): boolean {
    if (this.busy || this.run || !this.target || !this.able) return false; const a = attackOf(what, `The brain of ${this.e.label}`)
    guard(`${this.e.label} attack`, () => { this.begin(() => typeof a === 'function' ? a(this) : perform(this, a, this.pressure)).then(() => then?.()) }); return true
  }
  /** How much longer than normal it warns: for beginners, and when it comes from behind the player's back. */ private get pressure() { return (1.25 - 0.5 * this.skill) * (this.watched ? 1 : 1.5) }
  /** Asks for a turn to attack, so that a few strike while the others wait. Give it back with done(). */
  turn(shot = false): boolean { const t = this.target; return !!t && this.ai.ring(t).ask(this, shot) }
  /** Neither stunned nor frozen. */ get able() { return !(this.dazed > 0) && !this.e._ice && !(this.e._slow <= 0) }
  done() { this.ai.release(this) }
  /** Runs something later, unless the brain dies first. */ after(seconds: number, fn: () => void) { this.g.after(seconds, () => { if (this.on) fn() }) }
  /** Cannot act for some seconds. */ daze(seconds: number) { this.dazed = Math.max(this.dazed, seconds) }
  /** Puts it to sleep: it lies there, sees and hears nothing, until the time is over, somebody hurts it or another guard wakes it. For darts and gas of your own: g.shoot({ damage: 0, hit: (e) => e?.brain?.sleep(40) }). */
  sleep(seconds = 45) {
    const e = this.e as any; if (!this.on || !e.alive || this.asleep > 0) { this.asleep = Math.max(this.asleep, this.asleep > 0 ? seconds : 0); return }
    this.cancel(); this.act = null; this.done(); this.senses.set('calm'); this.senses.sees = false; this.senses.shut = true; this.asleep = seconds; this.mem.mate = this.mem.nook = this.mem.odd = undefined; e._legs?.stop(); e.vel.x = e.vel.z = 0; if (e.move) e.move({ x: 0, z: 0 }); if ('rooted' in e) e.rooted = Math.max(e.rooted, seconds)
    if (e.charge) act(e, 'sleep'); else if (e.can?.('knockdown')) e.play('knockdown', { hold: true, fade: 0.1 }); else if (e.can?.('die')) e.play('die', { hold: true, fade: 0.1 }); gaze(e); this.g.after(1, () => { if (this.asleep > 0) this.zed = this.g.fx?.('sleep', e) }); this.ai.watch.add('body', e, e.pos); e.emit('sleep', seconds)
  }
  /** Wakes it. by: who does. */
  wake(by?: Entity) {
    const e = this.e as any; if (!(this.asleep > 0)) return; this.asleep = 0; this.senses.shut = false; this.zed?.stop(0.3); this.zed = undefined; this.ai.watch.drop(e); if (!e.alive) return
    if ('rooted' in e) e.rooted = 1.1; if (e.charge) e.stop?.('sleep'); else { e.stop?.(0.15); if (e.can?.('get_up')) e.play('get_up', { seconds: 1.2, fade: 0.1 }) } this.daze(1.2); this.alarm?.warn(e.pos); this.senses.wonder('body', this.last.copy(e.pos).addScaledVector(e.forward, 4)); e.emit('wake', by)
  }
  /** Takes it down from behind, as [interact] does. False when it knows that somebody is there or they do not stand behind it: then it turns round. */
  takedown(who: Entity): boolean { return takes(this, who) }

  // ---- inside ----
  private mood(now: Alert, was: Alert) {
    const e = this.e, o = this.o, T = this.target; this.look = wear(e, now, !!this.def.peaceful, this.look); gaze(e, now === 'calm' ? undefined : this.senses.beyond ?? (T && now === 'alert' ? T : this.last)); e.emit('alert', now); if (o.onAlert) guard(`${e.label} onAlert`, () => o.onAlert!(now, this))
    if (now === 'alert') { this.cool('attack', (0.75 - 0.5 * this.skill) * (this.watched ? 1 : 1.5)); if (T) { e.emit('see', T); if (o.onSee) guard(`${e.label} onSee`, () => o.onSee!(T, this)) } if (T) { if (this.alarm) this.call(T); else if (o.calls) this.ai.shout(this, T, o.calls) } }
    if (now === 'lost' && was === 'alert') { e.emit('lose', T); if (o.onLose) guard(`${e.label} onLose`, () => o.onLose!(T, this)) }
  }
  /** It tells the others, which takes a moment: whoever takes it down before that has silenced it. */
  private call(T: Entity) {
    const A = this.alarm!; if (A.level === 'alert') { A.raise(T.pos, T); return } if (!(this.e as any).gun) this.play('point', { upper: 0.9, seconds: 0.8 })
    this.after(A.level === 'calm' ? 0.9 : 0.4, () => { if (this.level === 'alert' && !(this.asleep > 0) && this.able && T.alive) { A.raise(this.last, T); if (this.o.calls) this.ai.shout(this, T, this.o.calls) } })
  }
  private look?: string; private arms?: any
  private hurt(i: any) {
    if (!this.on) return; if (this.asleep > 0 && !i.soft) this.wake(i.from); const by = i.from as Entity | undefined; if (by && (by as any).player && this.led) this.senses.shut = !this.ai.pace.roused(this); this.dazed = Math.max(this.dazed, i.soft ? 0 : Math.min(0.35, 0.1 + i.amount / Math.max(1, this.e.maxHp)) * (this.kind === 'boss' ? 0 : 1)); this.mem.hurtAt = this.g.time
    if (!i.soft && this.kind !== 'boss' && i.amount >= (this.o.poise ?? 0.25) * this.e.maxHp && this.e.hp > 0) {
      if (this.run) { this.cancel(); this.daze(0.45) } else if (this.act && !this.act.done) { this.act = null; const T = (this.e as any)._fightT; if (T) T.broke++; if ((this.e as any).rooted !== undefined) (this.e as any).rooted = 0.45; this.daze(0.5); this.cool('attack', 0.7) } // the blow it was drawing back for does not come
    }
    if (by?.alive && by !== this.e && by.maxHp + (this.hostile(by) ? 1 : 0) > 0 && !(by.team && by.team === this.e.team)) { if (!this.sees || this.e.dist(by) < this.dist) this.senses.tell(by, true, 'blow') } else if (this.level === 'calm' && i.dir) { this.last.copy(this.e.pos).addScaledVector(i.dir, -8); this.senses.set('suspicious') }
  }
  /** @internal */ tick(dt: number) {
    const e = this.e; if (!this.on || !e.alive || e.parent) return
    if (this.asleep > 0) { this.asleep -= dt; if (this.asleep <= 0) { this.asleep = 1e-3; this.wake() } return } if (this.alarm) this.senses.wary = this.alarm.wary
    if (e._ill?.size && e._ill.has('fear')) { e.flee(e._ill.get('fear')!.from ?? this.target ?? this.last, { far: 16 }); return }
    const led = this.led; this.senses.shut = led && !this.ai.pace.awake(this) || this.g.time < this.ai.truce; this.senses.tick(dt); if (this.dazed > 0) this.dazed -= dt; this.t += dt; if ((this.g.clock.tick + e.id) % 40 === 0) this.look = wear(e, this.level, !!this.def.peaceful, this.look)
    if ((e as any).gun) this.arms = level(e, this.level === 'alert' && !this.def.peaceful || !!this.act, this.arms)
    if (this.act) { const a = this.act; if (!a.done && this.g.time >= a.hit) { a.done = true; guard(`${e.label} attack`, a.run) } if (this.g.time >= a.until) this.act = null }
    if (this.waits.length) { const due = this.waits.filter((w) => w.at <= this.g.time + 1e-9); if (due.length) { this.waits = this.waits.filter((w) => !due.includes(w)); for (const w of due) w.go() } }
    if (this.arts.length && this.kind !== 'boss' && !this.act && this.level === 'alert' && this.target && (this.next < 0 || (this.g.clock.tick + e.id) % 90 === 0)) this.choose()
    if (this.o.tick) guard(`${e.label} brain`, () => this.o.tick!(this, dt)); if (!this.on) return
    if (this.o.light && !(this.dazed > 0) && moth(this, dt)) return
    if (this.o.tracks && !led && !(this.dazed > 0) && follows(this, dt)) return
    if (led && this.ai.pace.steer(this, dt)) return
    const s = this.states[this.state], fn = typeof s === 'function' ? s : s?.tick; if (!fn) return
    let to: unknown; try { to = fn(this, dt) } catch (x) { guard(`state "${this.state}" of ${e.label}`, () => { throw x }) } if (typeof to === 'string' && to !== this.state && this.on) this.go(to)
  }
  /** Stops thinking for good. The entity stays. */
  end() { if (!this.on) return; const s: any = this.states[this.state]; if (s?.exit) guard(`state ${this.state}`, () => s.exit(this)) /* what it has shown or held in it does not outlive it */; if (this.run) this.cancel(); this.zed?.stop(0.3); this.on = false; this.waits = []; this.ai.drop(this); if (this.e.alive) { this.e._legs?.stop(); gaze(this.e); wear(this.e, 'calm', true, this.look) } }
}
const _v = new Vector3()
