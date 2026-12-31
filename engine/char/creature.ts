// Creatures grown from a description: g.creature('panda', { pos: [2, 3] }). See creature-kinds.ts for what they can be,
// creature-grow.ts for how a description becomes a body, creature-moves.ts for what they can do.
import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Quaternion, Sphere, Vector3, Vector4 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity, standing, type EntityOptions, type Hurt } from '../core/entity'
import { check, fail, report, suggest, warn } from '../core/errors'
import { angleTo, clamp, dampAngle, EASES, fxRng, smooth, toColor, toVec, yawOf, type Place, type Tint, toSpeed } from '../core/math'
import { STEP } from '../core/time'
import type { CameraMode, CameraOptions } from '../render/camera'
import { cardGone } from '../gpu/card'
import { lend } from '../gpu/globals'
import { still, waits, type Pane } from '../gpu/pane'
import type { Player } from '../input/input'
import { grow, spanOf, type Plant, type Rig } from './creature-grow'
import { Body } from './creature-body'
import { FURRY, Herd, type Grown } from './creature-draw'
import { SLOT } from './creature-slots'
import { blush, KINDS, resolve, shift, unknown, type CreatureKind, type CreatureLookOptions, type Resolved } from './creature-kinds'
import { ALIAS, CH, FACES, findMove, GAITS, moveName, MOVES, type Face, type MoveDef } from './creature-moves'
import { cadence, Pose, type Drive, type Playing, type Reach } from './creature-pose'
import type { Telegraph } from '../fx/decals'
import { GROUPS } from '../physics/physics'
import { Walker, waysOf, type Manner } from './creature-walk'
import { leave, type Leaves } from '../kit/status'
import { openAt } from '../ai/body'
import { underfoot } from '../world/underfoot'
import { cargoOf } from './carry'
import { letsGo } from './skills'
import type { Print } from './motion/body'
import { ruled, Skills, type Girth, type HeroOptions } from './skills'
import { Round } from './motion/join'
import { RECORDED } from './motion/law'
import { Runner } from './motion/runner'
import type { SkillsToday } from './motion/skills-today'
import { Veil } from './veil'
import { Perch } from './perch'
import { heldObject, isHeld, type Held, type HeldOptions } from './held'
export { KINDS, type CreatureKind, type CreatureLookOptions, type CreatureColorsOptions, type CreatureSizesOptions } from './creature-kinds'
export type { MoveDef } from './creature-moves'

export interface CreatureHoldOptions { /** In its right hand: a library model such as 'sword_bronze', one of your own from g.model, or a three.js object. */ right?: Held; /** In its left hand, such as a shield. */ left?: Held; /** On its back. */ back?: Held; /** On its head. For hats that grow with it see hat. */ head?: Held }
export interface CreatureOptions extends EntityOptions, HeroOptions, CreatureLookOptions {
  /** Metres from its feet to the top of its head. Every kind has a natural size. */
  tall?: number
  /** The same as tall. */
  size?: number
  /** Metres per second when it runs. Default suits its size. */
  speed?: number
  /** Metres per second when it walks. Default 0.42 times speed. */
  walk?: number
  /** Metres per second while the sprint action is held. Default 1.5 times speed. */
  sprint?: number
  /** Metres it can jump. 0 for no jumping. */
  jump?: number
  /** true: the player at this device steers it. Or pass one of g.players. It runs, jumps, dashes, rolls, blocks and attacks with whichever of those controls the game has. */
  control?: boolean | Player
  /** Attack, heavy and block do something when a player presses them. Default true. */
  fight?: boolean
  /** What to carry: a library model or one of your own for the right hand, or { right, left, back, head }. */
  hold?: Held | CreatureHoldOptions
  /** 'walk' keeps to the ground and slides along walls. 'ball' has weight and momentum and bounces off others, for bumping games. 'none' is a model you move yourself. */
  physics?: 'walk' | 'ball' | 'none'
  /** Kilograms. Heavier ones are harder to push. */
  mass?: number
  /** How much a 'ball' springs back from a bump, 0 to 1. */
  bounce?: number
  /** Metres above the ground, for those that fly, float or swim. */
  hover?: number
  /** Which move play('attack') and strike() use: 'swipe', 'bite', 'butt', 'slam', 'sting', 'snap', 'shoot', 'kick', 'peck' …. */
  attack?: string
  /** Seconds the body stays after death. Default 1.7. */
  corpse?: number
  /** Moves of your own, by name. */
  moves?: Record<string, MoveDef>
}
export interface CreaturePlayOptions {
  /** 2 is twice as fast. */
  speed?: number
  /** Make the move last this many seconds instead. */
  seconds?: number
  /** Go on until stopped or replaced. Default: whatever suits the move. */
  loop?: boolean
  /** Only the upper body, so it can walk at the same time. */
  upper?: boolean | number
  /** Stay in the last pose. */
  hold?: boolean
  /** Seconds to blend in. */
  fade?: number
  /** Things to do at moments of the move, in seconds: [[0.3, () => hit()]]. */
  at?: [number, () => void][]
}
export interface CreatureStrikeOptions {
  /** The move to make. Default its own attack. */
  move?: string
  /** Default 10. */
  damage?: number
  /** How far it reaches from the body's middle, in metres. Default suits its size and what it holds. */
  range?: number
  /** How wide it sweeps, in radians. Default 2. Use TAU for a spin. */
  arc?: number
  /** How hard it knocks back, in metres per second. Default 5. */
  push?: number
  /** Lifts what it hits. */
  lift?: number
  /** Seconds until it lands. Default comes from the move. */
  at?: number
  /** Seconds before the next strike may begin. Default shortly after it lands. */
  recover?: number
  /** Metres it steps forward. Default half its height. */
  lunge?: number
  /** Playing speed of the move. */
  speed?: number
  /** Only things with this tag. Default: everything with health that is not on the same team. */
  tag?: string
  /** A name for your own rules, passed on to hurt handlers. */
  kind?: string
  /** What it leaves behind: 'burn', 'poison', 'slow', 'freeze', 'stun', or ['burn', { seconds: 5 }]. */
  afflict?: Leaves
  /** Turns to the nearest one it may hit. Default true. */
  aim?: boolean
  /** Sound of the swing. */
  sfx?: string | false
  /** Colour of the swing's trail, or false for none. */
  trail?: Tint | false
  /** Stamina it costs. Creatures have none; this is for sharing options with characters. */
  cost?: number
  /** Runs for each thing it hits. */
  hit?: (target: any, damage: number) => void
}
export interface CreatureReachOptions {
  /** What it stretches: 'arm' or 'paw' (the nearer one), 'left', 'right', 'tentacle', 'tail' or 'neck'. Default the first of these it has. */
  limb?: 'arm' | 'paw' | 'left' | 'right' | 'tail' | 'neck' | 'tentacle'
  /** Seconds of warning, with a mark on the ground, before it comes down. Default 1. */
  warn?: number
  /** Seconds it lies there, open to blows as if it were the body, before it draws back. Default 0.6. */
  seconds?: number
  /** Default 15. */
  damage?: number
  /** Radius of the blow in metres. Default suits its size. */
  size?: number
  /** How hard it knocks away, in metres per second. Default 7. */
  push?: number
  /** Lifts what it hits. Default 4. */
  lift?: number
  /** Only things with this tag. Default: everything with health that is not on the same team. */
  tag?: string
  /** Colour of the mark, or false for none. */
  mark?: Tint | false
  /** Sound of the blow, or false for none. */
  sfx?: string | false
  /** Runs for each thing it hits. */
  hit?: (target: any, damage: number) => void
}
/** A limb that is out: where it is going, whether it lies there now, and which one. */
export interface Reaching { at: Vector3; down: boolean; limb: string; /** Half its width in metres. */ r: number }
interface Grab { limb: Reach['limb']; to: Vector3; t: number; warn: number; stay: number; landed: boolean; back: number; size: number; o: CreatureReachOptions; mark?: Telegraph; hits: Entity[]; done: (l: Entity[]) => void; now: Reach }
export type Expression = keyof typeof FACES | (string & {})

const plants = new Map<string, Plant>(), girths = new WeakMap<Rig, Girth>(), _m = new Matrix4(), _r = new Matrix4(), _q = new Quaternion(), _t = new Quaternion(), _p = new Vector3(), _s = new Vector3(), _a = new Vector3(), _up = new Vector3(0, 1, 0), _e = new Euler(), _sphere = new Sphere(), _twin = new Vector3()
/** How fine the skin is at each level of detail, in heads-up units. */
const DETAIL: Record<string, number[]> = { low: [1 / 28, 1 / 18, 1 / 12], medium: [1 / 36, 1 / 22, 1 / 13], high: [1 / 42, 1 / 25, 1 / 14], ultra: [1 / 50, 1 / 28, 1 / 15] }
const MATERIALS: Record<string, [number, number, number]> = { soft: [0.72, 0.4, 0], smooth: [0.4, 0.15, 0], fuzzy: [0.95, 0.9, 1], slimy: [0.13, 0.1, 0], metal: [0.42, 0.05, 0], glow: [0.6, 0.6, 0], stone: [0.95, 0, 0] }
/** How the body acts out getting about on the spot. */
const MIMED: Record<typeof GAITS[number], Partial<Drive>> = { idle: {}, walk: { ahead: 1.5 }, run: { ahead: 4, run: 1 }, sprint: { ahead: 5.5, run: 1 }, fall: { up: -9, grounded: false }, fly: { ahead: 3 }, back: { ahead: -1.4 }, strafe: { side: 1.6 } }
interface Act { play: Playing; t: number; marks: [number, () => void][]; next: number; done: (finished: boolean) => void; over: boolean }
/** Seconds in which a limb falls on its place, and draws back again. */
const FALL = 0.14, BACK = 0.55
/** May a strike b? */
const foe = (a: Entity, b: Entity, tag?: string) => b !== a && b.alive && b.maxHp > 0 && (b.parent as { rider?: Entity } | undefined)?.rider !== b /* who sits in a car is struck through it */ && (tag ? b.is(tag) : !(a.team && a.team === b.team) && !(a.is('player') && b.is('player') && !a.team))
const girth = (e: Entity): number => (e as any).radius ?? 0.5

/** A living thing. Everything an entity can do, and it walks, jumps, plays moves, looks at things and shows how it feels. */
export class Creature extends Entity {
  override actor = true
  /** What it turned out to be: all choices made, all colours. */ made!: Resolved
  /** Metres from its feet to the top of its head. */ height = 1
  /** Metres from its middle to its side. */ radius = 0.3
  /** Height of its eyes in metres. */ eye = 0.8
  /** Metres per second when it runs. */ speed: number
  /** Metres per second when it walks, and while the sprint action is held. */ walkSpeed: number; sprintSpeed: number
  /** Metres it jumps, and how often before it must land. */ jumpHeight: number; jumps: number
  /** Multiplies its speed. */ pace = 1
  /** Seconds it cannot walk, during strikes and after a stun. */ rooted = 0
  /** Never turns by itself: a played one faces where the camera looks, others the way you turn them with face(). */ strafe: boolean
  /** What it does while it stands about: any move, such as 'guard', 'sit' or 'dance'. */ rest = 'idle'
  /** Has its guard up: blows from the front do a tenth. */ blocking = false
  /** Set false to stop the engine from steering it by the player's controls. */ steers = true
  /** The person who plays it. */ player?: Player
  /** How hard it is to push aside. A grown person is 1. */ weight: number
  /** Carries out where it wants to go. */ walker?: Walker
  /** @internal */ _pose!: Pose; _row = -1; _phase = 0; _pp = 0
  private plant!: Plant; private grown!: Grown; private unit = 1; private look0: CreatureLookOptions; private own?: Record<string, MoveDef>; private acts: Act[] = []; private odd = false; private fights: boolean; private stay: number; private tall?: number
  /** @internal */ readonly wish = new Vector3(); /** Its moves of platform games. Switch them on and off while playing: creature.skills.glide = true. */ readonly skills: Skills; /** @internal */ readonly _reach = 0.92; private acted = ''; private veil = new Veil(this); private perch?: Perch; private clings?: Playing; /** How quickly it turns to the way it walks. Default by its build. */ turnRate?: number; private wide?: number; /** @internal How tall it is where its scale is 1. */ get _tall() { return this.tall ?? this.made.tall }
  private gait = -1; private quarry?: Entity; private tired = 0; private ready = 0; private lull?: Act; private lullName = 'idle'; private grow?: { from: number; to: number; t: number; s: number }; private riding = false
  private sockets = new Map<string, Object3D>(); private mime: Partial<Drive> | null = null; private wait = 0; /** @internal Too small in the last picture to be drawn. */ unseen = false; private level = 0; /** @internal */ charging = 0; private tumble = 0; private spin = new Vector3(); private mood = 0; private rosy = 0; private coat = 0
  private watched?: Place; private glance = 0; private curious = false; private gaze = { x: 0, y: 0, z: 1 }; private lastYaw = 0; /** What is left in the picture of a turn that the rules made at once. */ private readonly round = new Round(); private drive: Drive = { side: 0, ahead: 0, turn: 0, up: 0, grounded: true, phase: 0, run: 0, sx: 0, sz: 0, yaw: 0, px: 0, py: 0, pz: 0, unit: 1, jumped: true, wet: false, gaze: null }
  /** @internal pixels it is tall, if it wants fur */ furry = 0

  constructor(g: Game, spec: CreatureKind | CreatureLookOptions, o: CreatureOptions) {
    // Settle what it is before it enters the world, so a mistake leaves nothing half made behind.
    const { pos, rot, scale, tag, name, voice, hp, team, data, update, touch, hurt, death, life, lasts, sleeps, size, tall = size, speed, walk, sprint, jump, jumps, control, camera, strafe, fight, hold, physics, mass, bounce, hover, attack, corpse, moves, turn, skills, plane, dashes, radius, step, handling, ...rest } = o, own: CreatureLookOptions = typeof spec === 'string' ? { kind: spec } : spec
    const look = both(own, rest), made = resolve(look)
    if (attack && !findMove(moveName(attack, moves) ?? attack, false, moves)) fail(`g.creature(): attack cannot be '${attack}'.`, suggest(attack, Object.keys(MOVES))); if (tall !== undefined && !(tall > 0.02 && tall < 200)) fail(`g.creature(): tall is ${tall}.`, 'It is metres from the ground to the top of the head: 1.2 is a child, 3 is a giant.')
    super(g, standing({ pos, rot, scale, tag, name, voice, hp, team, data, update, touch, hurt, death, life, lasts, sleeps }))
    this.look0 = look; this.own = moves; this.wide = radius; this.turnRate = turn; this.become(made, tall); if (!this.name) this.name = this.made.kind === 'own' ? 'creature' : this.made.kind; if (attack) this.made.attack = moveName(attack, moves)!
    const root = Math.sqrt(this.height), fast = 4.6 * root * this.made.speed * (this.made.look.plan === 'crawl' ? 0.8 : 1); this.speed = speed ?? fast; this.walkSpeed = walk ?? this.speed * 0.42; this.sprintSpeed = sprint ?? this.speed * 1.5; this.jumpHeight = jump ?? 1.1 * root; this.jumps = jumps ?? 1; this.strafe = !!strafe; this.fights = fight ?? true; this.stay = corpse ?? 1.7
    const kg = mass ?? clamp(55 * this.height ** 2 * (this.made.look.sizes.width ?? 1), 4, 900), ball = physics === 'ball'; this.weight = kg / 70; if (physics !== 'none') this.walker = new Walker(this, { radius: this.radius, height: Math.max(this.radius * 2.02, this.height), hover: hover ?? this.made.hover * this.height, dives: this.made.look.plan === 'swim', ball, mass: kg, bounce, step }); this.skills = new Skills(this, { control, camera, skills, plane, dashes, handling }, `g.creature('${typeof spec === 'string' ? spec : 'own'}')`)
    if (this.walker && ruled(g)) { const w = this.walker; this.runner = new Runner(this, waysOf(this, this.manner()), w.o.ball || w.o.hover > 0 || this.made.look.plan === 'hop' ? 'crisp' : handling); w.left = (how) => this.runner!.flies(how) }
    if (this.walker && this._rests) { if (this.walker.o.hover > 0) this.pos.y += this.walker.o.hover; else this.pos = [this.pos.x, this.pos.z]; this._snap() }
    this.on('hurt', (i: Hurt) => this.flinch(i)); this.lastYaw = this.yaw
    if (hold) for (const [k, v] of Object.entries(isHeld(hold) ? { right: hold } : check(hold, 'CreatureHoldOptions', 'g.creature hold'))) if (v) this.hold(k, v)
    if (control) this.steered(control === true ? g.player : control, camera)
  }
  /** What its rules (motion/runner.ts) ask of this kind of body. Hoppers cover ground only while they are in the air. */
  private manner(): Manner {
    return {
      want: (top) => { this.walker!.want.copy(this.wish).multiplyScalar(this.made.look.plan !== 'hop' ? top : top * (this._phase < 0.3 ? 0.35 : 1.28)) }, turn: () => this.heads(STEP), landed: (hard) => this.landed(hard), slam: () => this._pose.bump(-8),
      roll: () => this.tumbles(), rolls: () => this.play('roll', { fade: 0.03, seconds: 0.5 }), tired: () => this.tired > 0, eases: () => this.player!.input.released('jump'), acts: (busy) => this.fight(this.player!, busy), held: () => this.tumble > 0, eager: true,
    }
  }
  /** @internal Its rules (motion/runner.ts). */ readonly runner?: Runner
  // By the names of the moves (motion/law.ts), as people have it. Hidden from the docs until these rules are everybody's.
  /** @internal Makes a move: true if it ran to its end. */ do(move: string, at?: Entity): Promise<boolean> { return this.runner?.do(move, at) ?? Promise.resolve(false) }
  /** @internal Why a move does not begin now, '' if it would. */ why(move: string) { return this.runner?.why(move) ?? 'these rules know no moves by name' }
  /** @internal Is it in that move, or was it within so many seconds? */ did(move: string, seconds = 0) { return this.runner?.did(move, seconds) ?? false }
  /** @internal The move it makes now. */ get motion(): { name: string; beat: string; t: number } | undefined { return this.runner?.motion }
  /** Grows its body, or takes one that was grown before. */
  private become(m: Resolved, tall = this.tall) {
    const herd = this.g.herd, { plant: p, grown: f } = grownFor(this.g, m); this.tall = tall; if (this._row >= 0) herd.leave(this._row, this.grown); this._row = herd.join(f); herd.mesh.each[this._row].paint = this.g.materials.paint(this._ob); if (m.look.material === 'fuzzy' && herd.furry) herd.ahead(herd.fur); this.grown = f; this.plant = p; this.made = m
    this.height = (tall ?? m.tall) * this.scale.y; this.unit = (tall ?? m.tall) / p.rig.top; this.radius = this.wide ?? clamp(Math.max(p.rig.wide, p.rig.deep * (m.look.plan === 'quadruped' ? 0.8 : 1)) * 1.04, 0.12, 0.5) * this.unit * this.scale.x; this.eye = p.rig.eye * this.unit * this.scale.y
    const old = this._pose; this._pose = new Pose(p.rig, m.look); if (old) { this._pose.face = old.face; this._pose.faceName = old.faceName; this._pose.plays.push(...old.plays) } const l = m.look; this._pose.waddle = ['web', 'bird'].includes(l.feet) || l.head === 'none' ? 1.9 : 1 + ((l.sizes.width ?? 1) - 1) * 1.5; this._pose.wag = l.snout === 'short' && l.tail === 'stub' ? 0.55 : l.tail === 'cat' || l.tail === 'thin' ? 0.12 : 0.2
    const d = dress(herd, this._row, m, p, this.height); this.rosy = d.rosy; this.coat = d.coat; for (const n of this.sockets.values()) n.userData.at = undefined
  }
  /** @internal */ _fur(herd: Herd, share: number) { herd.set(this._row, SLOT.extra, 0, this.coat * share); herd.touched(this._row, this.grown); herd.mesh.getMatrixAt(this._row, _m); herd.coat(this._row, this.grown.ids[this.furry > 330 ? 0 : 1], _m) }
  /** @internal shows it behind walls to its player */ _hide(herd: Herd, dt: number) { const k = this.veil.update(dt); if (!k || !herd.mesh.getVisibleAt(this._row)) return; herd.mesh.getMatrixAt(this._row, _m); _c.set(this.veil.color); herd.behind.copy1(this._row, this.grown.ids[1], _m, { tint: new Vector4(_c.r, _c.g, _c.b, k) }) }
  /** Middle of the body, for aiming and effects. */
  get center() { const p = this.parent ? this.place : this.pos; return new Vector3(p.x, p.y + this.height * 0.5, p.z) }
  /** Metres it takes up as it is drawn, with legs, wings and tail: how wide it is, and how far it reaches ahead and behind. */
  get span() { const s = spanOf(this.plant), u = this.unit * this.scale.x; return { wide: s.half * 2 * u, ahead: s.ahead * u, behind: s.behind * u } }
  /** Where the eyes are. */
  get eyes() { const p = this.parent ? this.place : this.pos; return new Vector3(p.x, p.y + this.eye, p.z) }
  /** Where it aims: along the view in first and third person, else ahead. */
  get aim() { return this.player && !this.player.bot && this.player.input.sight || this.forward }
  /** How it sounds when it has no recorded voice. */
  get babble() { const { kind, look } = this.made; return { voice: look.material === 'metal' ? 'robot' : kind === 'alien' ? 'alien' : look.material === 'glow' || kind === 'shade' || kind === 'stalker' ? 'ghost' : this.height > 1.9 ? 'giant' : 'critter', pitch: clamp(1.15 / Math.sqrt(this.height), 0.75, 1.4) } }
  private sound(name: string | false, volume: number) { (this.g as any).sfx?.(name, { at: this, volume, pitch: clamp(1.2 / Math.sqrt(this.height), 0.6, 1.7) }) }
  /** The noise it makes when something happens to it. */
  private get cry() { const l = this.made.look; return l.material === 'metal' ? 'beep' : l.snout === 'beak' || l.snout === 'bill' ? 'chirp' : this.height > 1.7 || l.lids < -0.3 ? 'growl' : 'squeak' }

  // ---- getting about ----
  /** What keeps it out of walls and on the ground. */ get mover() { return this.walker?.mover }
  /** Metres above the ground at which it flies or floats. It may change while it plays: 3 lets it rise, 0 lets it down. */ get hover() { return this.walker?.o.hover ?? 0 }
  set hover(m: number) { if (!(m >= 0 && m < 1e4)) fail(`${this.label}.hover = ${m}.`, 'Give metres above the ground: 1.5, or 0 to walk.'); if (this.walker) this.walker.o.hover = m }
  /** Is it on the ground? */ get grounded() { return this.walker?.mover.grounded ?? true }
  /** Flat speed in metres per second. */ get pacing() { return Math.hypot(this.vel.x, this.vel.z) }
  /** Runs along a direction (length 0 to 1) until told otherwise; pass false to walk. Call it on every step, or once, and with nothing to stop. It turns to where it is going. */
  move(dir?: { x: number; z: number } | null, run = true) {
    const x = dir?.x ?? 0, z = dir?.z ?? 0; if (Number.isNaN(x + z)) fail(`${this.label}.move() was given NaN.`, 'Pass a direction such as input.dir, or creature.dirTo(target).')
    this.wish.set(x, 0, z); if (this.wish.lengthSq() > 1) this.wish.normalize(); this.gait = run ? 1 : 0; if (this.runner) this.runner.b.runs = run; return this
  }
  /** Does deep water carry it? */ get swimming() { return !!this.walker?.swimming }
  /** Whom or what it carries just now: a friend on its back, a crate. hero.carries === friend; friend.carriedBy === hero. */ get carries(): Entity | undefined { return cargoOf(this) }
  /** What it is doing: 'stand', 'run', 'jump', 'fall', 'swim', 'wall', 'hang', 'climb', 'glide' …. */
  get doing() { return this.skills.doing }
  /** @internal */ _fresh() { this.walker?.fresh(); this.runner?.fresh() }
  /** Jumps if it stands, or as soon as it lands within a moment. Returns true if it left the ground. */
  jump() { if (!this.alive || this.tumble > 0) return false; const ok = this.walker?.jump() ?? false; if (ok) this._pose.bump(3.4); return ok }
  /** Leaps up at once, this many metres high. */
  /** @internal */ _level(x: number, z: number) { return this.walker && !(this.walker.o.hover > 0) ? this._swims(x, z, this.height, 0.66) : super._level(x, z) }
  jumpUp(height = this.jumpHeight, how = 'ground') { const ok = this.alive && !!this.walker?.leap(height, how); if (ok) this._pose.bump(3.4); return ok }
  /** Bursts forward, or along dir. Returns false while it still recovers. safe: 0.3 protects it for that long, move: 'roll' makes it a roll. */
  dash(o: { dir?: { x: number; z: number } | null; speed?: number; seconds?: number; move?: string; safe?: number; rest?: number; drag?: number } | { x: number; z: number } = {}) {
    if (!this.alive || this.tired > 0 || !this.walker) return false
    const s = 'x' in o ? { dir: o } : o, d = s.dir && s.dir.x * s.dir.x + s.dir.z * s.dir.z > 0.01 ? s.dir : this.wish.lengthSq() > 0.01 ? this.wish : { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, l = Math.hypot(d.x, d.z), seconds = s.seconds ?? 0.2
    this.tired = s.rest ?? seconds + 0.35; if (s.safe) this.safe = Math.max(this.safe, s.safe); if (!this.strafe || s.move) this.yaw = yawOf(d.x, d.z); this.walker.dash(d.x / l, d.z / l, s.speed ?? this.speed * 2.3, seconds, s.drag)
    this.play(s.move ?? 'dash', s.move ? { fade: 0.03, seconds: seconds * 1.15 } : { fade: 0.03 }); this._pose.bump(2.5); this.sound('dash', 0.4); this.emit('dash'); return true
  }
  /** Nothing for physics: 'none': the game moves it, and nothing would stop it again. */
  push(way: Vector3 | [number, number, number]) { const w = this.walker, v = toSpeed(way, `${this.label}.push`, _at); if (!w) return; super.push(v); if (v.x * v.x + v.z * v.z > 1) w.knock(); if (v.y > 1) { w.mover.free = Math.max(w.mover.free, 0.1); w.mover.grounded = false } }
  /** Sends it flying, tumbling head over heels until it has landed and got up again. */
  launch(way: Vector3 | [number, number, number] | { x: number; y: number; z: number }, seconds = 0.9) { const v = toSpeed(way, `${this.label}.launch`); this.vel.copy(v); this.walker?.knock(seconds); if (this.mover) { this.mover.grounded = false; this.mover.free = Math.max(0.12, this.walker!.o.hover > 0 ? seconds * 0.7 : 0) } this.tumble = seconds; const l = Math.hypot(v.x, v.z) || 1; this.spin.set(v.z / l * 9, 0, -v.x / l * 9); this.expression('dizzy', seconds + 0.6); return this }
  /** Goes limp and tumbles, then gets up. */
  ragdoll(seconds = 1.2) { return this.launch({ x: this.vel.x, y: Math.max(this.vel.y, 2.5), z: this.vel.z }, seconds) }
  /** Cannot act for some seconds, seeing stars. */
  stun(seconds = 1) { if (!this.alive) return this; this.emit('stun', seconds); for (const a of [...this.acts]) if (a.play.move.name !== 'dizzy') this.end(a, false); this.rooted = Math.max(this.rooted, seconds); this.ready = Math.max(this.ready, this.g.time + seconds); this.blocking = false; this.play('dizzy'); const a = this.acts[this.acts.length - 1]; this.expression('dizzy', seconds); (this.g as any).fx?.('dizzy', this, { on: this, seconds }); this.g.clock.after(seconds, () => { if (this.acts.includes(a)) this.end(a, false) }); return this }
  /** Grows or shrinks to a new height in metres, for power-ups and curses. Its weight, reach and jump follow. */
  resize(tall: number, seconds = 0.35) {
    if (!(tall > 0.02 && tall < 200)) fail(`${this.label}.resize(${tall}) is not possible.`, 'Pass its new height in metres: creature.resize(3).')
    const w = this.walker, k = tall / this.height; this.grow = { from: this.unit, to: this.unit * k, t: 0, s: Math.max(0.02, seconds) }; this.tall = tall / this.scale.y; this.height = tall; this.radius *= k; this.eye *= k; this.jumpHeight *= Math.sqrt(k); this.weight *= k * k; this._pose.bump(k > 1 ? 5 : -5)
    if (w) { const n = new Walker(this, { ...w.o, radius: w.o.radius * k, height: w.o.height * k, hover: w.o.hover * k, mass: w.o.mass * k * k }); n.mover.grounded = w.mover.grounded; n.left = w.left; this.runner?.b.stand(); this.walker = n } return this
  }
  /** Lets a player steer it, and points their camera at it. Whom they steered before stands still. */
  possess(p: Player, camera?: CameraMode | CameraOptions | false) { letsGo(p, this); return this.steered(p, camera) }
  private steered(p: Player, camera?: CameraMode | CameraOptions | false) { this.player = p; p.entity = this; this.addTag('player'); if (camera !== false) { const o: CameraOptions = typeof camera === 'string' ? { mode: camera } : camera ?? {}; p.camera.follow(this, (o.mode ?? 'third') === 'third' ? { distance: 2.6 + this.height * 2.3, ...o } : o); if (o.mode === 'first') { this.strafe = true; this.visible = false } } return this }

  // ---- doing things ----
  /** Every move it can play. */
  get moves(): string[] { return [...Object.keys(this.own ?? {}), 'attack', ...GAITS, ...Object.keys(MOVES), ...Object.keys(ALIAS)] }
  /** The move it is making now, or nothing. */
  get acting(): string | undefined { const a = this.acts[this.acts.length - 1]; return a && !a.over && a !== this.lull ? a.play.move.name : undefined }
  /** The move that play() shows now, or nothing. With a name: that one, if it is still playing. */
  playing(move?: string): string | undefined { const n = move && this.known(move); for (let i = this.acts.length - 1; i >= 0; i--) { const a = this.acts[i], is = a.play.move.name; if (!a.over && a !== this.lull && (!move || is === n)) return move ?? is } return undefined }
  /** Is a move playing that takes the whole body? */
  get busy() { return this.acts.some((a) => !a.play.upper && !a.play.loop) }
  /** What a name means for this body. Without arms, blows of the hand become its own attack. */
  private known(name: string) { let n = moveName(name, this.own); if (n === 'attack' && !this.own?.attack) n = this.made.attack; if ((n === 'swipe' || n === 'snap') && !this.plant.rig.arms.length && this.made.look.plan !== 'quadruped' && !this.own?.[n]) n = this.made.attack === n ? 'butt' : this.made.attack; return n }
  private find(name: string) { const n = this.known(name); return n ? findMove(n, this.made.look.plan === 'quadruped', this.own) : undefined }
  /** @internal Is there something that play() shows by this name? */ _plays(move: string) { return !!this.known(move) }
  /** Has it this move, for play() or do()? */
  can(move: string) { return !!this.known(move) || !RECORDED.has(move) && !!this.skills.by?.knows(move) }
  /** Seconds a move takes, and the moment it strikes. */
  timing(move = 'attack') { const m = this.find(move); return m ? { seconds: m.dur, hit: m.hit >= 0 ? m.hit * m.dur : m.dur * 0.4 } : { seconds: 0.5, hit: 0.2 } }
  /**
   * Plays a move: await creature.play('wave'). Resolves to true when it is over, false if something else took its place.
   * Walking, jumping, falling and standing happen by themselves; playing 'walk' or 'run' acts them out on the spot.
   */
  play(name: string, o: CreaturePlayOptions = {}): Promise<boolean> {
    check(o, 'CreaturePlayOptions', `${this.label}.play('${name}')`); const known = this.known(name)
    if (known && known in MIMED && !this.own?.[known]) { this.stop(); this.mime = known === 'idle' ? null : MIMED[known as keyof typeof MIMED]; return Promise.resolve(true) }
    let mv = this.find(name); if (!mv) fail(`${this.label}.play('${name}'): there is no such move.`, `${suggest(name, this.moves)} Or add your own: g.creature(…, { moves: { ${name}: { dur: 0.6, c: { y: '0 0 .5 .3 1 0' } } } }).`)
    if (mv.twin) { const r = !!this.holding('right'), l = !!this.holding('left'); if (mv.hand && r !== l ? r === (mv.hand === 'busy') : mv.both ? (this.odd = !this.odd) : true) mv = mv.twin }
    if (o.hold) mv = { ...mv, hold: true }
    const upper = !!o.upper, fade = o.fade ?? (mv.loop ? 0.18 : 0.07), list = this._pose.plays; for (const a of [...this.acts]) if (a.play.upper === upper || !upper) this.end(a, false)
    const p: Playing = { move: mv, t: 0, speed: o.seconds ? mv.dur / o.seconds : o.speed ?? 1, w: fade <= 0 ? 1 : 0, ending: false, upper, fade: Math.max(0.001, fade), loop: o.loop ?? mv.loop }; list.push(p); if (list.length > 8) list.shift() // one that is never drawn never fades
    if (mv.name === 'roar') this.sound(this.cry === 'growl' ? 'roar' : this.cry, 0.7)
    return new Promise((r) => { this.acts.push({ play: p, t: 0, marks: [...o.at ?? []].sort((a, b) => a[0] - b[0]), next: 0, done: r, over: false }) })
  }
  /** Ends what it is doing: everything, or one move by name. */
  stop(name?: string | number) { this.skills?.by?.quits(typeof name === 'string' ? name : undefined); this.mime = null; const n = typeof name === 'string' ? this.find(name)?.name ?? name : undefined; for (const a of [...this.acts]) if (!n || a.play.move.name === n) this.end(a, false); for (const p of this._pose.plays) if (p.move.hold && !p.ending && (!n || p.move.name === n)) { p.ending = true; p.fade = 0.12 } /* it was over, and stayed in its last pose */ return this }
  private end(a: Act, finished: boolean) { if (a.over) return; a.over = true; const i = this.acts.indexOf(a); if (i >= 0) this.acts.splice(i, 1); if (a === this.lull) this.lull = undefined; if (!finished || a.play.loop) a.play.ending = true; else if (!a.play.move.hold) { const l = this._pose.plays, k = l.indexOf(a.play); if (k >= 0) l.splice(k, 1) } if (!finished) a.play.fade = Math.min(a.play.fade, 0.12) || 0.12; this.g.clock.woke = true; a.done(finished) }
  /**
   * Attacks what is in front of it: steps in, plays its attack and, at the moment it lands, hurts everything within reach that is not on its team.
   * Returns false while it is not ready. Await it for the list of what it hit.
   */
  strike(o: CreatureStrikeOptions = {}): Promise<Entity[]> | false {
    check(o, 'CreatureStrikeOptions', `${this.label}.strike`); const g = this.g as any; if (!this.alive || this.tumble > 0 || g.time < this.ready) return false
    const name = o.move ?? 'attack', t = this.timing(name), speed = o.speed ?? 1, lands = o.at ?? t.hit / speed, recover = o.recover ?? Math.min(t.seconds / speed, lands + 0.2), range = o.range ?? this.radius + 0.75 * this.height + this.longer, cos = Math.cos((o.arc ?? 2) / 2)
    this.ready = g.time + recover; this.rooted = Math.max(this.rooted, lands + 0.08); this.blocking = false; let near: Entity | undefined, best = range * 1.7 + 0.5
    if (o.aim !== false) for (const e of this.g.entities) if (foe(this, e, o.tag)) { const r = openAt(e, this.pos, _at); if (Math.abs(_at.y - this.pos.y) > this.height + 1) continue; const d = Math.hypot(_at.x - this.pos.x, _at.z - this.pos.z) - r; if (d < best && (!this.player || Math.abs(angleTo(this.yaw, yawOf(_at.x - this.pos.x, _at.z - this.pos.z))) < 1.9)) { best = d; near = e } }
    this.quarry = near; const gap = near ? Math.max(0, best - this.radius - 0.15 * this.height) : Infinity, go = Math.min(o.lunge ?? 0.5 * this.height, gap)
    if (go > 0.05 && this.walker && this.walker.o.hover <= 0) { if (near) openAt(near, this.pos, _at); const d = near ? this.dirTo(_at) : this.forward; this.walker.dash(d.x, d.z, go / Math.max(0.1, lands) * (this.walker.o.ball ? 0.6 : 1), lands, 3) }
    this.sound(o.sfx ?? 'whoosh', 0.4); if (o.trail !== false && this.plant.rig.arms.length) g.trail?.(this, { color: o.trail ?? '#ffffff', kind: 'swing', seconds: 0.2, reach: range, delay: Math.max(0, lands - 0.12) })
    const hits: Entity[] = [], blow = () => {
      this.quarry = undefined; if (!this.alive) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw)
      for (const e of [...this.g.entities]) {
        if (!foe(this, e, o.tag)) continue; const er = openAt(e, this.pos, _at); if (Math.abs(_at.y - this.pos.y) > this.height + 0.6) continue
        const dx = _at.x - this.pos.x, dz = _at.z - this.pos.z, d = Math.hypot(dx, dz) || 1e-3; if (d - er > range || d > er + this.radius && (dx * fx + dz * fz) / d < cos) continue
        const safe = e.safe > 0, did = e.hurt(o.damage ?? 10, { from: this, push: o.push ?? 5, lift: o.lift, kind: o.kind ?? 'strike', move: name, leaves: typeof o.afflict === 'object' ? o.afflict[0] : o.afflict, point: new Vector3(_at.x - dx / d * er, _at.y + Math.min(this.height, (e as any).height ?? 1) * 0.6, _at.z - dz / d * er) }); if (did > 0) hits.push(e); if (!safe) { o.hit?.(e, did); if (o.afflict && (did > 0 || o.damage === 0) && !(e as any).blocking) leave(e, o.afflict, this) }
      }
      if (hits.length && this.player) { const big = (o.damage ?? 10) >= 16; g.hitstop?.(big ? 0.09 : 0.05); this.player.camera.shake(big ? 0.35 : 0.2); this.player.input.rumble(big ? 0.8 : 0.4, 0.12) }
      this.emit('strike', hits.length > 0)
    }
    return this.play(name, { speed, at: [[lands, blow]] }).then(() => { if (this.quarry === near) this.quarry = undefined; return hits })
  }
  private grab?: Grab
  /** The limb it has out now, or nothing: while down is true it lies there and strike() hits it. */
  get reaching(): Reaching | undefined { const g = this.grab; return g && !g.back ? { at: g.to, down: g.landed, limb: g.limb, r: g.size * 0.6 } : undefined }
  /** Which of its limbs a name means. */
  private limbFor(name: string | undefined, to: Vector3): Reach['limb'] {
    const R = this.plant.rig, s = Math.sin(this.yaw), c = Math.cos(this.yaw), near = (to.x - this.pos.x) * c - (to.z - this.pos.z) * s >= 0 ? 'left' : 'right', arms = R.arms.length > 0 || this.made.look.plan === 'quadruped' && R.legs.length > 0, has: Record<string, boolean> = { arm: arms, paw: arms, left: arms, right: arms, tail: R.chains.some((x) => x.what === 'tail'), neck: R.neck > 0, tentacle: R.chains.some((x) => x.what === 'tentacle') }, all = Object.keys(has).filter((k) => has[k])
    if (name && !(name in has)) fail(`${this.label}.reach(): there is no limb called '${name}'.`, suggest(name, Object.keys(has))); if (name && !has[name] || !all.length) fail(`${this.label}.reach(): it has no ${name ?? 'limb'} to reach with.`, all.length ? `It has: ${all.join(', ')}.` : "Give it arms: g.creature('slime', { arms: 'long' }), or use strike({ move: 'slam' }).")
    const l = name ?? (arms ? 'arm' : ['tentacle', 'tail', 'neck'].find((k) => has[k])!); return l === 'arm' || l === 'paw' ? near : l as Reach['limb']
  }
  /**
   * Stretches a limb to a place, however far, and strikes there: a giant's paw that comes down on the stage. A mark on the ground warns, the limb rises, falls, stays a moment and draws back.
   * await boss.reach(hero, { limb: 'paw', warn: 1.1, damage: 20 }) gives the list of what it hit. The place is fixed when it begins. Returns false while a limb is out.
   */
  reach(place: Place, o: CreatureReachOptions = {}): Promise<Entity[]> | false {
    check(o, 'CreatureReachOptions', `${this.label}.reach`); if (place === undefined) fail(`${this.label}.reach() was not told where.`, 'Pass an entity or a place: await boss.reach(hero, { warn: 1 }).'); if (!this.alive || this.grab || this._ice) return false
    const to = toVec(place, new Vector3(), (x, z) => this.g.groundAt(x, z), 'creature.reach'), limb = this.limbFor(o.limb, to), g = this.g, floor = g.physics.ground(to.x, to.z, to.y + 0.6, place instanceof Entity ? place : this); if (floor && to.y - floor.y < 2.5) to.y = floor.y
    const warn = Math.max(0.05, o.warn ?? 1), size = o.size ?? clamp(this.height * 0.2, 0.5, 4), mark = o.mark === false ? undefined : g.telegraph({ shape: 'circle', at: to, size, seconds: warn + FALL, from: this, damage: o.damage, ...(o.mark ? { color: o.mark } : {}) })
    this.rooted = Math.max(this.rooted, warn + FALL + (o.seconds ?? 0.6)); this.ready = Math.max(this.ready, g.time + warn + FALL + (o.seconds ?? 0.6)); if (this.walker && !this.strafe && Math.abs(angleTo(this.yaw, yawOf(to.x - this.pos.x, to.z - this.pos.z))) > 0.9) this.face(to)
    this.sound(this.cry, 0.4); return new Promise((done) => { this.grab = { limb, to, t: 0, warn, stay: o.seconds ?? 0.6, landed: false, back: 0, size, o, mark, hits: [], done, now: { limb, x: 0, y: 0, z: 0, up: 0, hit: 0, back: 0 } } })
  }
  /** One step of a limb that is out. */
  private reached(dt: number) {
    const G = this.grab!, g = this.g as any, o = G.o; if (!G.back && (!this.alive || this.tumble > 0)) { if (!G.landed) G.mark?.cancel(); G.back = 1e-6 }
    G.t += dt; if (G.back) { if ((G.back += dt) >= BACK) { this.grab = undefined; this.g.clock.woke = true; G.done(G.hits) } return }
    if (!G.landed && G.t >= G.warn - 0.02 && G.t - dt < G.warn - 0.02) this.sound('whoosh', 0.6)
    if (!G.landed && G.t >= G.warn + FALL) {
      G.landed = true; const p = G.to; if (o.sfx !== false) g.sfx?.(o.sfx ?? 'impact_stone', { at: p, volume: 0.7, pitch: clamp(1.6 / Math.sqrt(G.size + 0.6), 0.6, 1.3) }); g.fx?.('slam', p, { scale: G.size / 2.4, sfx: false }); g.shake?.(clamp(G.size * 0.14, 0.12, 0.6), p); this._pose.bump(-1.5)
      for (const e of [...this.g.entities]) {
        if (!foe(this, e, o.tag)) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz) || 1e-3; if (d > G.size + girth(e) * 0.8 || Math.abs(e.pos.y - p.y) > Math.max(1, G.size * 0.8)) continue
        const did = e.hurt(o.damage ?? 15, { from: this, push: 0, lift: o.lift ?? 4, kind: 'reach' }); if (did > 0) { G.hits.push(e); const v = (o.push ?? 7) / d; if (e.alive) e.push(new Vector3(dx * v, 0, dz * v)) } o.hit?.(e, did)
      }
      this.emit('strike', G.hits.length > 0)
    }
    if (G.landed && G.t >= G.warn + FALL + G.stay) G.back = 1e-6
  }
  /** Where the limb is on this frame. */
  private reachNow(alpha: number, ob: Object3D, u: number, s: number, c: number): Reach {
    const G = this.grab!, t = G.t + (this.g.paused ? 0 : alpha * STEP), r = G.now, x = G.to.x - ob.position.x, z = G.to.z - ob.position.z; r.x = (x * c - z * s) / u; r.y = (G.to.y - ob.position.y) / u; r.z = (x * s + z * c) / u
    r.up = clamp(t / Math.min(0.75, G.warn * 0.8)); r.hit = clamp((t - G.warn) / FALL); r.back = G.back ? clamp((G.back + alpha * STEP) / BACK) : 0; return r
  }
  /** How much further it reaches with what it holds. */
  private get longer() { let l = 0; for (const s of ['right', 'left']) { const o = this.holding(s), m = typeof o?.userData.model === 'string' ? this.g.assets.meta('model', o.userData.model) as any : undefined; if (o && m?.size && m.hold !== 'shield') l = Math.max(l, Math.max(...m.size) * o.scale.x * 0.55) } return Math.min(l, this.height) }
  /** Winds up: 0 is relaxed, 1 is ready to burst. It crouches and trembles. Let go with 0, then dash or strike. */
  charge(amount: number) { const a = clamp(amount); if (a > 0 && this.charging <= 0) this.play('charge'); else if (a <= 0 && this.charging > 0) this.stop('charge'); this.charging = a; return this }
  /** @internal a raised guard takes most of a blow from the front */
  _beforeHurt(i: Hurt) { if (!this.blocking || !i.from || Math.abs(angleTo(this.yaw, yawOf(i.from.pos.x - this.pos.x, i.from.pos.z - this.pos.z))) > 1.4) return; i.blocked = true; i.amount *= 0.1; const g = this.g as any, at = this.center.addScaledVector(this.forward, this.radius); g.sfx?.('block', { at: this }); g.fx?.('block', at); this._pose.bump(-3) }

  // ---- showing how it feels ----
  /** Looks at a place or an entity with head and eyes for as long as you like. Pass nothing to let it look about by itself. */
  look(at?: Place | null) { this.watching = at ?? undefined; return this }
  /** What it looks at. */
  get watching(): Place | undefined { return this.watched }
  set watching(at: Place | undefined) { if (at) toVec(at, _a); this.watched = at }
  /** Puts a feeling on its face: 'happy', 'sad', 'angry', 'surprised', 'scared', 'sleepy', 'love', 'dizzy', 'smug', 'worried' …, for some seconds or until you change it. */
  expression(name: Expression, seconds?: number) {
    if (!(name in FACES)) fail(`${this.label}.expression('${name}'): there is no such expression.`, suggest(name, Object.keys(FACES))); this._pose.face = FACES[name] as Face; this._pose.faceName = name; this.mood++
    if (seconds) { const m = this.mood; this.g.after(seconds, () => { if (m === this.mood) this.expression('neutral') }) } return this
  }
  /** Shows a feeling with face and body for a moment: 'cheer', 'sad', 'angry', 'love', 'laugh', 'scared', 'surprised' …. */
  emote(name: string, seconds = 1.6) {
    const face = { cheer: 'joy', laugh: 'joy', dance: 'joy', wave: 'happy', clap: 'happy', cry: 'sad', roar: 'furious' }[name] ?? name, known = this.can(name); if (!(face in FACES) && !known) fail(`${this.label}.emote('${name}'): there is no such feeling.`, suggest(name, [...Object.keys(FACES), ...this.moves])); if (face in FACES) this.expression(face, seconds)
    if (known) { this.play(name); const a = this.acts[this.acts.length - 1]; this.g.clock.after(seconds, () => { if (this.acts.includes(a)) this.end(a, false) }) } return this
  }
  /** Moves its mouth for some seconds, as if talking. level tells how far it is open, 0 to 1. */
  talk(seconds = 1.5, level?: () => number) { this._pose.talking = seconds; this._pose.level = level; return this }
  /** Says something in a speech box with its own voice (docs: ui) and moves its mouth. */
  say(text: string, o?: any): Promise<any> { this.talk(clamp(text.length * 0.045, 0.6, 6)); const g = this.g as any; return g.say ? Promise.resolve(g.say(this, text, o)) : this.g.wait(clamp(text.length * 0.06, 1, 6)) }
  /** @internal Light of its own, most at the rim, so that it stands out by night: 0 to 1. */ _shine(k: number) { if (this._row >= 0) this.g.herd.set(this._row, SLOT.inner, 3, k) }
  /** Changes its looks at any time: creature.restyle({ color: 'gold', hat: 'crown' }). */
  restyle(look: CreatureLookOptions) { check(look, 'CreatureLookOptions', `${this.label}.restyle`); this.look0 = { ...this.look0, ...look, colors: { ...(look.color !== undefined ? {} : this.look0.colors), ...look.colors }, sizes: { ...this.look0.sizes, ...look.sizes } }; const attack = this.made.attack, kind = this.made.kind; this.become(resolve(this.look0)); if (this.made.kind === kind) this.made.attack = attack; return this }

  // ---- things it carries ----
  /** A place on its body that follows every move: 'hat', 'right', 'left', 'back', 'face', 'neck', or a bone such as 'head'. Add three.js objects to it. */
  socket(name: string): Object3D {
    let o = this.sockets.get(name); if (!o) { const R = this.plant.rig; if (!R.sockets[name] && !R.name.includes(name)) fail(`${this.label}.socket('${name}'): it has no such place.`, suggest(name, [...Object.keys(R.sockets), ...R.name])); o = new Object3D(); o.name = name; this.sockets.set(name, o); this._ob.add(o) } return o
  }
  /** World position of a hand, the head, the mouth, or a bone by name: g.fx('flame', dragon.part('mouth')). */
  part(name: string, out = new Vector3()) { return this.socket(name).getWorldPosition(out) }
  /** @internal Does it go on four legs? */ get _four() { return this.made.look.plan === 'quadruped' }
  /** @internal Where it ends as it stands at rest, in shares of its height, for whoever comes so near that they touch. */
  get _girth(): Girth {
    const { rig } = this.plant; let w = girths.get(rig); if (w) return w; const T = rig.top, H = rig.at[rig.hips], C = rig.at[rig.chest], h = rig.at[rig.head], head = (T - h[1]) / 2, half = this._four ? rig.deep / 2 : rig.deep
    girths.set(rig, w = { chest: (this._four ? C[2] + half : half) / T, back: (this._four ? half - H[2] : half) / T, breast: C[1] / T, hips: H[1] / T, head: head / T, crown: (h[1] + head) / T, pokes: h[2] / T, snout: Math.max(0, (rig.sockets.mouth?.at[2] ?? 0) - h[2] - head) / T }); return w
  }
  /** @internal A place on its skin as it stands at rest, seen from its feet, in metres: of its trunk at the hips or the chest, or of its head, on the side that x (its left), y and z say. For hands that carry or stroke it. */
  _skin(bone: string, x: number, y: number, z: number, out: Vector3) {
    const { rig } = this.plant, u = this.unit * this.scale.x, H = rig.at[rig.hips], C = rig.at[rig.chest], h = rig.at[rig.head], l = Math.hypot(x, y, z) || 1; let a = 0, b = 0, c = 0, m = 0, n = 0
    if (/head|neck/.test(bone)) { b = c = (rig.top - h[1]) / 2; a = 1.1 * b; m = h[1] + b; n = h[2] } else if (this._four) { const at = /hips|thigh|calf|foot/.test(bone) ? H : C; a = rig.wide; b = 0.97 * a; c = 0.5 * rig.deep; m = at[1]; n = at[2] } else { b = (C[1] - H[1]) / 0.4; a = rig.wide; c = rig.deep; m = H[1] + 0.25 * b }
    return out.set(x / l * a, m + y / l * b, n + z / l * c).multiplyScalar(u)
  }
  /** Puts on a hat: creature.wear('crown'). wear('crown', false) or wear('none') takes it off. */
  wear(hat: CreatureLookOptions['hat'] | null | number, on = true) { if (typeof hat !== 'number') return this.restyle({ hat: on && hat ? hat : 'none' }); warn(`${this.label}.wear(${hat}): creatures do not weather as things do.`, "Dull its colour instead: creature.tint('#7a6a55', 0.4)."); return this }
  /** What it holds in a place, as a three.js object. */
  holding(slot: string): Object3D | undefined { return this.sockets.get(slot === 'head' ? 'hat' : slot)?.children[0] }
  /**
   * Puts a library model, one of your own from g.model, an entity or a three.js object in its hand, on its 'back' or on its 'head': creature.hold('right', 'sword_bronze'). Pass nothing to empty it.
   * Library models are sized to fit it. Returns the three.js object, which you may move and turn.
   */
  hold(slot: 'right' | 'left' | 'back' | 'head' | (string & {}), what?: Held | Entity | null, o: HeldOptions = {}): Object3D | undefined {
    const s = this.socket(slot === 'head' ? 'hat' : slot), old = s.userData.entity as Entity | undefined, e = what instanceof Entity ? what : undefined; let ob: Object3D | undefined, k = o.scale ?? 1
    if (typeof what === 'string') {
      // The origin of a held model is its grip; blades point up and guns ahead of a fist that is held out.
      const mesh = this.g.assets.model(what, `${this.label}.hold`).root.clone(true), m = this.g.assets.meta('model', what) as any, side = slot === 'left' ? 1 : -1; for (const c of [...mesh.children]) if (/_lod\d$/.test(c.name)) mesh.remove(c)
      ob = new Object3D(); ob.add(mesh); ob.userData.model = ob.name = what; // Small things grow, so that they show in such a big fist.
      k *= Math.max(clamp(this.height / 1.45, 0.3, 4), Math.min(3, (m?.type === 'weapon' ? 0.34 : 0.24) * this.height / Math.max(0.05, ...m?.size ?? [1]))); ob.traverse((x) => { if ((x as Mesh).isMesh) x.castShadow = true })
      if (m?.hold === 'shield' && slot !== 'back') mesh.quaternion.copy(this.turned(slot)).invert().multiply(_q.setFromAxisAngle(_up, side * 0.7)); else if (/^(gun|long)$/.test(m?.hold) && slot !== 'back') mesh.rotation.x = Math.PI / 2 - (this.plant.rig.sockets[slot]?.turn?.[0] ?? 0); else if (slot === 'back') { mesh.rotation.set(0, m?.hold === 'shield' ? Math.PI : 0, m?.hold === 'shield' ? 0 : 2.15); if (m?.hold !== 'shield') mesh.position.set(-0.34, 0.42, -0.06) }
    } else if (what) ob = e ? e.object : heldObject(what as Exclude<Held, string>, `${this.label}.hold('${slot}')`)
    s.clear(); s.userData.entity = e; if (old?.alive && old !== e) { old.parent = undefined; const i = this.children.indexOf(old); if (i >= 0) this.children.splice(i, 1); this.g.scene.add(old._ob); const h = this.height; old.pos.copy(this.local(slot === 'left' ? h * 0.35 : slot === 'right' ? -h * 0.35 : 0, slot === 'head' ? h : h * 0.45, slot === 'back' ? -h * 0.3 : slot === 'head' ? 0 : h * 0.2)) /* not where the hand is drawn: that differs from machine to machine */; old._snap() }
    if (!ob) return undefined
    if (e) { if (e.parent !== this) { e.parent = this; this.children.push(e) } e.body?.remove(); e.body = undefined; e.pos.fromArray(o.pos ?? [0, 0, 0]); e.setRot(o.rot ?? 0); e.scale.multiplyScalar(k); e._snap(); e._place(1) }
    else { if (o.pos) ob.position.fromArray(o.pos); if (o.rot) ob.rotation.set(...o.rot); ob.scale.multiplyScalar(k) } s.add(ob); return ob
  }

  // ---- in the engine ----
  /** @internal A ball that bumps into something hardly steers for a moment. */
  _met(i: { other?: Entity; speed: number }) { if (!this.walker?.o.ball) return; this._pose.bump(-Math.min(7, i.speed)); this._pose.flick(1.5); if (!i.other) return; this.walker.knock(clamp(i.speed * 0.07, 0.12, 0.7)); if (i.speed > 5 && !this.acting) this.play('hit') }
  private flinch(i: Hurt) { if (i.blocked || i.soft) return; this.flash('#ffffff', 0.75, 0.13); this._pose.bump(-4.5); this._pose.flick(1.5); if (this.hp > 0) this.sound(this.cry, 0.5); const a = this.acting; if (this.alive && this.hp > 0 && (!a || a === 'hit')) this.play(i.amount > this.maxHp * 0.34 ? 'hit_big' : 'hit') }
  /** @internal its own flash and flinch are enough */ _afterHurt() {}
  /** @internal */ _afterDeath() {
    this.addTag('corpse'); this.stop(); this.expression('dead'); this.play('die', { fade: 0.05 }); this.wish.set(0, 0, 0); this.blocking = false; this.watched = undefined; this.solid(GROUPS.ghost)
    const nth = this.deaths, still = () => !this.alive && this.deaths === nth
    this.g.after(this.stay, () => { if (still() && !this.data.$stays) { this.play('vanish'); this.g.after(0.36, () => { if (still()) this.remove() }) } })
  }
  private solid(group: number) { if (this.walker) for (const c of this.body?.colliders ?? []) c.setCollisionGroups(group) }
  /** Brings it back to life. */
  revive(hp = this.maxHp) { this.removeTag('corpse'); this.alive = true; this.hp = hp; this.rooted = 0; this.stop(); this._pose.plays.length = 0; this.expression('neutral'); this.play('appear'); this.solid(this.walker?.o.ball ? GROUPS.body : GROUPS.character); return this }
  /** @internal one step of the rules */
  _move(dt: number) {
    const plan = this.made.look.plan, hop = plan === 'hop', G = this.grow; if (this._ice && this.grounded && this.alive && !this.parent) { this.vel.set(0, 0, 0); this.rooted = Math.max(0, this.rooted - dt); return } this.tired = Math.max(0, this.tired - dt); this.rooted = Math.max(0, this.rooted - dt)
    if (!!this.parent !== this.riding) { this.riding = !!this.parent; for (const c of this.body?.colliders ?? []) c.setEnabled(!this.riding) } const w = this.riding ? undefined : this.walker
    if (this.tumble > 0 && (this.tumble -= dt, this.grounded && this.tumble < 0.5)) { this.tumble = 0; if (this.alive) this.play('hit') }
    const R = w && !(this as any)._route ? this.runner : undefined; if (this.player && this.steers && this.alive) this.steer(this.player, !!R)
    if (G) { G.t += dt; const u = Math.min(1, G.t / G.s); this.unit = G.from + (G.to - G.from) * EASES.back(u); if (u >= 1) { this.unit = G.to; this.grow = undefined } }
    const v0 = this.pacing, still = !this.alive || this.rooted > 0; let top = (this.gait > 1 ? this.sprintSpeed : this.gait ? this.speed : this.walkSpeed) * this.pace * this._slow * (this.charging > 0 ? 0.35 : this.blocking ? 0.45 : 1), want = this.wish.length() * top, moved = false
    if (R) { R.step(); want = R.b.pad.plain.length() * R.b.top } else if (w && (this as any)._route) w.mover.grounded = true
    else if (w && !this.runner) {
      // Hoppers cover ground only while they are in the air.
      moved = (this.skills as SkillsToday).step(dt); if (!moved) { w.top = Math.max(this.speed, top); w.want.copy(this.wish).multiplyScalar(still ? 0 : top * (!hop ? 1 : this._phase < 0.3 ? 0.35 : 1.28)); const hard = w.step(dt); if (hard > 0) this.landed(hard) }
    } else if (!this.riding) { if (still) top = 0; if (this.gait >= 0) { this.vel.x = this.wish.x * top; this.vel.z = this.wish.z * top } this.pos.addScaledVector(this.vel, dt) }
    if (still) want = 0; const trick = this.motion?.name ?? '', job = this.skills.by?.job ?? '', doing = trick in LEAPS || trick in WITH ? trick : job in WITH ? job : this.skills.state; if (doing !== this.acted) { const p = WITH[doing] ?? SHOWN[doing], was = WITH[this.acted] ?? SHOWN[this.acted]; this.acted = doing; if (was) this.stop(was); if (p) this.play(p, { fade: doing in WITH ? 0.2 : 0.06, loop: doing in WITH || undefined /* the others know it by themselves */, seconds: doing === 'dash' ? 0.3 : LEAPS[doing] === 0 ? clamp(1.9 * this.vel.y / this.g.physics.gravity, 0.4, 1.1) : LEAPS[doing] }); this._pose.bump(doing === 'pound' ? 5 : 2.5) }
    const on = this.grounded, u = this.unit * this.scale.x, v = v0 / u, ahead = this.mime?.ahead ?? this.mime?.side ?? 0, speed = Math.abs(ahead) || (hop ? Math.max(v, want / u) : v), old = this._phase; this._pp = old
    if (speed > 0.12 && (on || w && (w.o.hover > 0 || w.swimming)) || hop && old > 0.02) { this._phase += cadence(speed, plan) * dt * (ahead < 0 ? -1 : 1); const p = this._phase; if (p >= 1 || p < 0) { this._phase = hop && speed <= 0.12 ? 0 : p - Math.floor(p); this._pp = this._phase - (p - old); if (on) this.tread(speed) } else if (old < 0.5 && p >= 0.5 && !hop && on) this.tread(speed) } else if (!hop && speed <= 0.12) this._pp = this._phase
    if (!R && !moved) this.heads(dt)
    for (let i = this.acts.length - 1; i >= 0; i--) { const a = this.acts[i]; if (!a) continue; a.play.t = a.t += dt * a.play.speed; while (a.next < a.marks.length && a.marks[a.next][0] * a.play.speed <= a.t + 1e-6 && !a.over) { const f = a.marks[a.next++][1]; f() } if (!a.play.loop && a.t >= a.play.move.dur) this.end(a, true) }
    // Standing about.
    const idle = this.rest !== 'idle' && this.alive && on && !still && !want && !this.mime; if (this.lull && (!idle || this.lullName !== this.rest)) this.end(this.lull, false)
    if (idle && !this.acts.length) { this.lullName = this.rest; this.play(this.rest, { loop: true, fade: 0.25 }); this.lull = this.acts[this.acts.length - 1] }
    if (this._pose.talking > 0) this._pose.talking -= dt; if (this.grab) this.reached(dt)
  }
  /** Turns towards what it strikes, or where it goes. */
  private heads(dt: number) {
    if (!this.alive || this.tumble > 0 || this.riding) return; const q = this.quarry, w = this.wish; if (q) { openAt(q, this.pos, _at); this.yaw = dampAngle(this.yaw, yawOf(_at.x - this.pos.x, _at.z - this.pos.z), 13, dt) } else if (!this.strafe && !(this.rooted > 0) && w.lengthSq() > 1e-4) this.skills.turn(w.x, w.z, dt, this.turnRate ?? (this.made.look.plan === 'crawl' ? 9 : 13))
  }
  private landed(hard: number) { this._pose.bump(-Math.min(9, hard * 0.75)); if (hard <= 2.2) return; this.emit('land', hard); this.sound('land', clamp(hard / 18, 0.12, 0.8)); if (hard > 9) (this.g as any).fx?.('land', this.pos, { scale: clamp(hard / 14, 0.5, 1.6) * this.height }) }
  private readonly print: Print = { foot: 0, x: 0, y: 0, z: 0, yaw: 0 }
  /** A foot comes down. */
  private tread(speed: number) {
    const g = this.g as any, surface = underfoot(g, this.pos, this.mover?.ground), hero = g.player?.entity as Entity | undefined, P = this.print, foot = P.foot = this._phase < 0.5 ? 0 : 1, k = (foot ? -0.13 : 0.13) * this.height, { pos, yaw } = this; P.yaw = yaw; P.x = pos.x + Math.cos(yaw) * k; P.y = pos.y; P.z = pos.z - Math.sin(yaw) * k; this.emit('step', surface, this, P); if (this.mime) return
    if (this.player || hero && this.dist(hero) < 14) this.sound(this.made.look.material === 'slimy' ? 'bounce' : 'footstep_' + surface, clamp((speed > 2.6 ? 0.34 : 0.2) * this.height, 0.06, 0.6) * (this.player || this.made.look.feet !== 'paw' ? 1 : 0.4 /* on soft soles */)); if (this.player && speed > 3.4) g.fx?.('step', this.pos, { amount: 0.6, scale: this.height * 0.7 })
  }
  /** By the buttons of a player. led: the runner reads stick and moves. */
  private steer(p: Player, led: boolean) {
    const i = p.input, has = (n: string) => this.g.inputs.index.has(n); if (!led) { if (this.strafe) this.yaw = i.yaw; this.move(i.dir); if (has('sprint') && i.down('sprint')) this.gait = 2 }
    const up = this.fights && has('block') && i.down('block') && this.alive && !this.busy; if (up !== this.blocking) { this.blocking = up; if (up) this.play('block', { upper: true }); else this.stop('block') }
    if (led) return; const own = !this.runner && (this.skills as SkillsToday).read(p)
    if (this.free(own) && has('jump')) { if (this.walker) { this.walker.held = i.down('jump'); if (!this.runner) this.walker.boost = (this.skills as SkillsToday).spring } if (i.pressed('jump', 0.13)) this.jump(); if (i.released('jump')) this.walker?.ease() }
    if (this.free(own) && has('roll') && i.pressed('roll', 0.15) && this.grounded) this.tumbles(); this.fight(p, own)
  }
  /** Has it its hands free? A ball rolls on whatever happens to it, unless it is held, as in the countdown of a match. */ private free(own: boolean) { return !own && !(this.rooted > 0 && (this.rooted > 9 || !(this.g.inputs.index.has('jump') && this.walker?.o.ball))) }
  private tumbles() { this.dash({ move: 'roll', seconds: 0.5, speed: this.speed * 1.5, safe: 0.4, drag: 1.1 }) }
  /** Its other buttons. own: a move has its body. */
  private fight(p: Player, own: boolean) {
    const i = p.input, has = (n: string) => this.g.inputs.index.has(n); if (!this.free(own)) return
    if (this.skills.floats && has('dash') && i.pressed('dash', 0.15)) this.dash({ safe: 0.18 })
    if (this.fights && this.g.time >= this.ready && this.tumble <= 0) { if (has('attack') && i.pressed('attack', 0.2)) this.strike(); else if (has('heavy') && i.pressed('heavy', 0.2)) this.strike({ move: 'heavy', damage: 26, push: 10, lift: 4, arc: 2.6 }) }
  }
  /** @internal drawn once per frame */
  _show(dt: number, alpha: number, turn: number) {
    if (this.asleep && this.unseen) return // it rests far away, and its row is empty already
    const herd = this.g.herd, ob = this._ob, P = this._pose, R = this.plant.rig, M = this.walker?.mover; if (M?.lift && !this.parent) ob.position.y += M.lift; if (this.runner) this.round.lay(this, this.runner.spun, this.height / 1.8, dt); // Moved by the game itself: it stands on what is near below it, or holds on to an edge.
    const plan = this.made.look.plan, led = !M && !this.parent && this.alive && !this.grab && plan !== 'fly' && plan !== 'float' && plan !== 'swim' && this.mime?.grounded !== false; if (led || this.perch) { const p = this.perch ??= new Perch(this, () => this.height, () => this.radius, () => this._reach); p.update(dt, led, this.acting); ob.position.add(p.off); if (p.turn) ob.quaternion.multiply(_q.setFromAxisAngle(_up, p.turn)); const on = p.kind === 'hang'; if (on !== !!this.clings) { if (on) this._pose.plays.push(this.clings = { move: findMove('hang', false)!, t: 0, speed: 1, w: 0, ending: false, upper: false, fade: 0.2, loop: true }); else { this.clings!.ending = true; this.clings = undefined } } if (this.clings) this.clings.t += dt }
    if (this.parent) ob.updateWorldMatrix(true, false); else ob.updateMatrix(); let seen = ob.visible; for (let x = ob.parent; seen && x && this.parent; x = x.parent) seen = x.visible
    _m.copy(this.parent ? ob.matrixWorld : ob.matrix); let inView = false, px = 0
    if (seen) { _sphere.center.setFromMatrixPosition(_m); _sphere.center.y += this.height * 0.5; _sphere.radius = Math.max(this.height * 1.15, this.radius * 2.6) + (this.grab ? this.grab.to.distanceTo(ob.position) : 0); const { gates } = this.g.physics, twin = gates?.all.length ? gates.second(_sphere.center, this.height, _twin) : undefined; for (const at of twin ? [_sphere.center, twin] : [_sphere.center]) for (const e of this.g.render.eyes.list) { const d = Math.max(0.1, e.at.distanceTo(at)); px = Math.max(px, this.height / d / Math.tan(e.three.fov * 0.00873) * 0.5 * e.high); if (d < this.height * 2 || e.sees(at.x, at.y, at.z, _sphere.radius)) inView = true } if (px < 2.5) seen = false }
    herd.place(this._row, _m, seen); this.unseen = !seen; if (!seen) return
    // Those out of sight or far away move less often.
    this.wait += dt; const pace = !inView ? 5 : px < 26 ? 3 : px < 60 ? 2 : 1; if (P.out && (turn + this._row) % pace) { this.put(herd, P, false); return } dt = Math.min(0.12, this.wait); this.wait = 0
    const yaw = this.yaw + this.round.off, s = Math.sin(yaw), c = Math.cos(yaw), u = this.unit * this.scale.x, d = this.drive, mi = this.mime, vx = this.vel.x / u, vz = this.vel.z / u, w = this.walker
    d.side = mi?.side ?? vx * c - vz * s; d.ahead = mi?.ahead ?? vx * s + vz * c; d.turn = dt > 0 ? clamp(angleTo(this.lastYaw, yaw) / dt, -8, 8) : 0; this.lastYaw = yaw; d.up = mi?.up ?? this.vel.y; d.grounded = mi?.grounded ?? (w ? this.grounded : this.perch?.kind !== 'air'); if (!w && !d.grounded) d.up = -5; d.run = mi?.run ?? clamp((Math.hypot(d.side, d.ahead) - 2.1) / 1.9); d.phase = this._pp + (this._phase - this._pp) * alpha; if (d.phase < 0) d.phase += 1
    const n = M?.normal; if (n && d.grounded && n.y > 0.4) { const nx = n.x * c - n.z * s, nz = n.x * s + n.z * c; d.sx = -nx / n.y; d.sz = -nz / n.y } else d.sx = d.sz = 0
    d.yaw = yaw; d.px = ob.position.x; d.py = ob.position.y; d.pz = ob.position.z; d.unit = u; d.jumped = this._jump; d.wet = w?.swimming ?? false
    d.reach = this.grab ? this.reachNow(alpha, ob, u, s, c) : null
    // With nothing else to look at, it takes an interest in whoever comes near.
    if ((this.glance -= dt) < 0) { this.curious = !this.curious && fxRng.next() < 0.7; this.glance = 1.2 + fxRng.next() * 2.4 } const who = this.curious && !this.player ? this.g.player?.entity : undefined, look = this.grab?.to ?? this.watched ?? (who && who !== this && who.alive && this.alive && who.pos.distanceTo(this.pos) < 3.5 + this.height * 2 ? who : null)
    if (look) { toVec(look, _a); if ((look as any).eye) _a.y += (look as any).eye; _a.sub(ob.position); _a.y -= this.eye; const e = this.gaze; e.x = _a.x * c - _a.z * s; e.y = _a.y; e.z = _a.x * s + _a.z * c; d.gaze = e } else d.gaze = null
    for (const a of this.acts) a.play.t = a.t + alpha * STEP * a.play.speed * (this.g.paused ? 0 : 1)
    P.update(this._ice && this.alive ? 0 : dt, d); if (this.tumble > 0) { const r = P.root, a = (1 - this.tumble) * 9; _q.setFromAxisAngle(_a.set(this.spin.x * c - this.spin.z * s, 0, this.spin.x * s + this.spin.z * c).normalize(), a); r.qx = _q.x; r.qy = _q.y; r.qz = _q.z; r.qw = _q.w; const H = R.top * 0.5; _a.set(0, H, 0).applyQuaternion(_q); r.x = -_a.x; r.y = H - _a.y; r.z = -_a.z }
    // On the rope of a hook it hangs by its hands, and leans with it.
    if (this.skills.state === 'swing') { const r = P.root, H = this.height / u, up = this.skills._up(_a); _q.setFromUnitVectors(_up, _p.set(up.x * c - up.z * s, up.y, up.x * s + up.z * c)); _a.set(0, H, 0).applyQuaternion(_q); r.x -= _a.x; r.y += H - _a.y; r.z -= _a.z; _q.multiply(_t.set(r.qx, r.qy, r.qz, r.qw)); r.qx = _q.x; r.qy = _q.y; r.qz = _q.z; r.qw = _q.w }
    if (P.paint.blush > 0 || this.made.look.cheeks > 0) herd.set(this._row, SLOT.cheekColor, 3, Math.min(0.9, this.rosy + P.paint.blush)); herd.mesh.each[this._row].reach = this.grab ? this.grab.to.distanceTo(ob.position) : 0
    const k = this.g.render.quality.view, l = this.level; this.level = px * k > (l ? 126 : 112) ? 0 : px * k > (l > 1 ? 46 : 39) ? 1 : 2; herd.level(this._row, this.grown, this.level); this.put(herd, P, true); this.furry = inView && this.made.look.material === 'fuzzy' ? px : 0
  }
  private put(herd: Herd, P: Pose, all: boolean) {
    const o = P.root, u = this.unit; if (all) { P.send(this.g.render.gpu.bones, herd.at(this._row)); herd.touched(this._row, this.grown) } _r.compose(_p.set(o.x * u, o.y * u, o.z * u), _q.set(o.qx, o.qy, o.qz, o.qw), _s.set(o.sx * u, o.sy * u, o.sz * u)); herd.place(this._row, _m.multiply(_r), true)
    for (const [n, s] of this.sockets) {
      let a = s.userData.at as { bone: number; at: number[] } | undefined; const R = this.plant.rig; if (!a) a = s.userData.at = R.sockets[n] ?? { bone: R.name.indexOf(n), at: R.at[R.name.indexOf(n)] }; if (a!.bone < 0) continue; const b = a!.bone * 4, r = R.at[a!.bone], q = P.q, p = P.p
      _q.set(q[b], q[b + 1], q[b + 2], q[b + 3]); s.position.set(a!.at[0] - r[0], a!.at[1] - r[1], a!.at[2] - r[2]).applyQuaternion(_q); s.position.x += p[a!.bone * 3]; s.position.y += p[a!.bone * 3 + 1]; s.position.z += p[a!.bone * 3 + 2]; s.position.applyMatrix4(_r); s.quaternion.set(o.qx, o.qy, o.qz, o.qw).multiply(_q).multiply(this.turned(n, n === 'left' ? P.c[CH.lg] : n === 'right' ? P.c[CH.rg] : 0))
    }
  }
  /** How a socket sits on its bone, with the wrist flexed so far. */
  private turned(name: string, flex = 0) { const t = this.plant.rig.sockets[name]?.turn; return t ? _t.setFromEuler(_e.set(t[0] && t[0] + flex, t[1], t[2])) : _t.identity() }
  /** @internal */ _dispose() { if (this._row >= 0) { this.g.herd.leave(this._row, this.grown); this._row = -1 } for (const a of this.acts) a.over = true; this.acts = [] }
  /** A still copy as a plain three.js mesh, in the pose and place it has now: for after-images, statues and trophies. */
  still(material?: MeshStandardMaterial | any): Mesh {
    if (!this._pose.out) this._pose.update(0.02, this.drive)
    const src = this.g.herd.shape(this.grown, 1), out = this._pose.out, pos = src.pos, n = pos.length / 3, P = new Float32Array(n * 3), C = new Float32Array(n * 3), o = this._pose.root; _r.compose(_p.set(o.x, o.y, o.z), _q.set(o.qx, o.qy, o.qz, o.qw), _s.set(o.sx, o.sy, o.sz)); const col = this.made.colors, list = [col.main, col.second, col.belly, col.accent, col.dark, col.horn, col.iris, col.white, col.pupil, col.hat, col.hat2, col.glow]
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = src.wei[i * 4 + k] / 255; if (!w) continue; const b = src.bone[i * 4 + k] * 12, a = pos[i * 3], c = pos[i * 3 + 1], d = pos[i * 3 + 2]; x += w * (out[b] * a + out[b + 1] * c + out[b + 2] * d + out[b + 3]); y += w * (out[b + 4] * a + out[b + 5] * c + out[b + 6] * d + out[b + 7]); z += w * (out[b + 8] * a + out[b + 9] * c + out[b + 10] * d + out[b + 11]) } _a.set(x, y, z).applyMatrix4(_r).multiplyScalar(this.unit).toArray(P, i * 3); const kind = src.part[i * 4], L = src.paint, cc = kind === 2 ? list[src.part[i * 4 + 1]] : kind === 1 ? col.pupil : L[i * 4 + 2] > 0 ? col.accent : L[i * 4 + 1] > 0 ? col.second : L[i * 4] > 0 ? col.belly : col.main; C[i * 3] = cc.r; C[i * 3 + 1] = cc.g; C[i * 3 + 2] = cc.b }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setAttribute('color', new Float32BufferAttribute(C, 3)); g.setIndex([...src.idx]); g.computeVertexNormals(); const m = new Mesh(g, material ?? new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); m.castShadow = true; m.position.copy(this._ob.position); m.quaternion.copy(this._ob.quaternion); m.scale.copy(this._ob.scale); return m
  }
}
/** Moves that go with what it does. */
const SHOWN: Record<string, string> = { wall: 'cling', hang: 'hang', pull: 'climb', climb: 'climb', rope: 'climb', rail: 'surf', zip: 'hang', hook: 'reel', swing: 'hang', glide: 'glide', pound: 'tuck', slide: 'skid', dash: 'dash', triple: 'roll', roll_out: 'roll', backflip: 'over_back', sideflip: 'over_back', whirl: 'spin', spin_jump: 'spin', pound_jump: 'spin', dive: 'dive', belly: 'belly', roll: 'roll', land_roll: 'roll', roll_on: 'roll' }
/** Those of them that are moves by name (motion/law.ts), which count before what they are like: how many seconds they take, 0 for as long as the leap lasts. */
const LEAPS: Record<string, number> = { triple: 0, roll_out: 0, backflip: 0, sideflip: 0, spin_jump: 0, pound_jump: 0, whirl: 0.45, dive: 0.3, belly: 0.2, roll: 0.38, land_roll: 0.38, roll_on: 0.34 }
/** What it makes of moves that take two, of what befalls it, and of what it feels: each lasts as long as its rule does. */
const WITH: Record<string, string> = { hugged: 'love', hugs: 'love', petted: 'love', fived: 'cheer', fives: 'point', shaken: 'bow', shakes: 'bow', helped_up: 'stretch', helps_up: 'bow', tackled: 'faint', thrown_over: 'faint', floored: 'faint', asleep: 'sleep', downed: 'dizzy', cower: 'scared', comes_to: 'stretch',
  dance: 'dance', sing: 'dance', guitar: 'dance', drums: 'dance', cheer: 'cheer', clap: 'clap', laugh: 'laugh', rage: 'angry', weep: 'cry', tremble: 'scared', bow: 'bow', salute: 'salute', pray: 'bow', wave: 'wave', beckon: 'wave', nod: 'yes', shake: 'no', point: 'point', dizzy: 'dizzy', drunk: 'dizzy', sick: 'sad' }
const _c = new Color(), _at = new Vector3()
/** Writes colours, materials and face into a creature's row. */
function dress(h: Herd, r: number, made: Resolved, plant: Plant, height: number) {
  const c = made.colors, l = made.look, f = plant.rig.face, [rough, sheen, fuzz] = MATERIALS[l.material] ?? MATERIALS.soft, eye = l.eyes, style = eye === 'big' || eye === 'slit' ? 1 : eye === 'glow' ? 2 : eye === 'led' ? 3 : 0, marked = !['plain', 'socks', 'eyes'].includes(l.pattern), soft = l.material === 'fuzzy' ? 0.05 : 0
  h.color(r, SLOT.main, c.main, soft); h.color(r, SLOT.second, c.second, marked && !l.extra.includes('cap') && l.spikes !== 'shell' ? SLOT.second : SLOT.main); h.color(r, SLOT.belly, c.belly, 0.8); h.color(r, SLOT.accent, c.accent, sheen); h.color(r, SLOT.dark, c.dark, rough); h.color(r, SLOT.horn, c.horn, l.material === 'metal' ? 0.35 : 0)
  h.color(r, SLOT.iris, c.iris, [0.8, 0.62, 0.8, 0.34][style]); h.color(r, SLOT.white, c.white, 0.34); h.color(r, SLOT.pupil, c.pupil, eye === 'slit' ? 0.34 : 1); h.color(r, SLOT.hat, c.hat, style); h.color(r, SLOT.hat2, c.hat2, 1); h.color(r, SLOT.glow, c.glow, 1.4)
  const skin = c[f.under], dim = skin.r * 0.3 + skin.g * 0.6 + skin.b * 0.1 < 0.06; h.color(r, SLOT.lid, _c.copy(skin).multiplyScalar(0.93), 1); h.color(r, SLOT.lash, dim ? _c.copy(skin).lerp(c.main, 0.8) : c.pupil)
  const [rosy, much] = blush(skin), cheeks = l.cheeks * 1.1 * much; h.color(r, SLOT.cheekColor, rosy, Math.min(0.9, cheeks)); h.color(r, SLOT.inner, l.snout === 'jaws' ? _c.set('#c8323c') : c.accent, 0); h.put(r, SLOT.mouth, ...f.mouth); h.put(r, SLOT.jaw, 0, 1, { none: 0, flat: 1, fangs: 2, sharp: 3 }[l.teeth] ?? 0, 0); h.put(r, SLOT.cheek, ...f.cheek)
  h.put(r, SLOT.skin, l.material === 'stone' ? 1 : 0, l.material === 'slimy' ? 1 : l.material === 'glow' ? 0.45 : 0, 0, fuzz); h.put(r, SLOT.size, plant.rig.top, 0, 0, height); h.put(r, SLOT.extra, 0, ...f.eyes)
  return { rosy: cheeks, coat: fuzz * 0.0185 * (l.sizes.fur ?? 1) }
}
/** Bodies in every degree of detail, by what they look like. The herd throws out forms that nobody wears when it is full, and has them back from here. */
const bodies = new Map<string, Body>(), both = (own: CreatureLookOptions, more: CreatureLookOptions): CreatureLookOptions => ({ ...own, ...more, colors: { ...own.colors, ...more.colors }, sizes: { ...own.sizes, ...more.sizes }, extra: [...own.extra ?? [], ...more.extra ?? []] })
/** The body for a look, grown or not. */
function bodyOf(g: Game, m: Resolved) {
  const key = JSON.stringify(m.look), q = g.render.quality.name, id = `${key}/${q}`; let plant = plants.get(key), body = bodies.get(id); if (!plant) plants.set(key, plant = grow(m.look)); if (!body) bodies.set(id, body = new Body(plant, m.look, DETAIL[q] ?? DETAIL.high)); return { plant, id, body }
}
/** now: it is there at once, for a picture that somebody keeps. */
const grownFor = (g: Game, m: Resolved, now = false) => { const { plant, id, body } = bodyOf(g, m); if (now || !body.ask()) body.whole(); return { plant, grown: g.herd.form(id, plant.rig.at.length, body) } }
/** @internal Room that a creature of this look and height takes as it is drawn, before there is one. */
export function spanFor(spec: CreatureKind | CreatureLookOptions, tall: number) { const m = resolve(both(typeof spec === 'string' ? { kind: spec } : spec, {})), key = JSON.stringify(m.look); let p = plants.get(key); if (!p) plants.set(key, p = grow(m.look)); const s = spanOf(p), u = tall / p.rig.top; return { wide: s.half * 2 * u, ahead: s.ahead * u, behind: s.behind * u } }
/** @internal Grows the bodies of creatures that will come later, one part of the work with every step: a form that is grown when it is first seen stops the game for a moment. wait: a step only looks whether a thread is done with it; else that is asked, and nobody waits. */
export function* growAhead(g: Game, all: [CreatureKind | CreatureLookOptions, CreatureLookOptions][], wait = true): Generator<void> {
  for (const [spec, more] of all) { const { herd } = g, m = resolve(both(typeof spec === 'string' ? { kind: spec } : spec, more)), { plant, id, body } = bodyOf(g, m); yield; if (body.ask()) while (wait && !body.there) yield; else while (body.finish()) yield; if (!herd.met) herd.form(id, plant.rig.at.length, body); herd.ahead(herd.mesh); if (m.look.material === 'fuzzy' && herd.furry) herd.ahead(herd.fur) }
}

export interface PortraitOptions extends CreatureLookOptions {
  /** Pixels, for a square picture. Default 256. */
  size?: number
  /** 'face' or the whole 'body'. */
  view?: 'face' | 'body'
  /** Colour behind it. Default one that suits it. */
  background?: Tint
  /** How it feels: 'happy', 'angry' …. */
  expression?: string
  /** A move to catch it in, half way through: 'wave', 'cheer'. */
  move?: string
  /** Turned this far away from you, in radians. */
  turn?: number
}
/** A creature that has its picture taken, all by itself and in the light of the game: nothing is added to the world. */
export class Sitter {
  private readonly id: number; private readonly grown: Grown; private readonly rig: Plant['rig']; private readonly pose: Pose; private readonly coat: number; private readonly cam = new PerspectiveCamera(22, 1, 0.1, 100)
  private readonly drive: Drive = { side: 0, ahead: 0, turn: 0, up: 0, grounded: true, phase: 0, run: 0, sx: 0, sz: 0, yaw: 0, px: 0, py: 0, pz: 0, unit: 1, jumped: true, wet: false, gaze: { x: 0, y: 0.1, z: 0 } }
  constructor(readonly g: Game, readonly made: Resolved, readonly o: PortraitOptions, /** It lives, and may get its body while somebody looks. */ lives = false) {
    const { plant, grown } = grownFor(g, made, !lives), { herd } = g, { move } = o, mv = move ? findMove(moveName(move) ?? move, made.look.plan === 'quadruped') : undefined; this.grown = grown; this.rig = plant.rig
    this.id = herd.join(grown); this.coat = dress(herd, this.id, made, plant, 1).coat; const p = this.pose = new Pose(plant.rig, made.look); p.face = FACES[o.expression ?? 'happy']
    if (mv) p.plays.push({ move: mv, t: mv.dur * (mv.hit > 0 ? mv.hit : 0.42), speed: 1, w: 1, ending: false, upper: false, fade: 1, loop: false })
  }
  /** A moment later: it breathes, blinks, and looks at whoever stands so far round it, in radians. */
  live(dt: number, turn: number) { const d = this.drive; d.gaze!.x = Math.sin(-turn) * 4; d.gaze!.z = Math.cos(turn) * 4; this.pose.update(dt, d); d.jumped = false }
  /** Holds still for a photograph. */
  settle(turn: number) { this.pose.still = true; for (let i = 0; i < 40; i++) this.live(1 / 30, turn) }
  /** Puts its body and its fur onto the stage, as it is now. */
  place() {
    const { g, id, grown, pose } = this, { herd, render: r } = g, B = herd.booth, Q = pose.root, furry = this.coat && herd.furry
    pose.send(r.gpu.bones, herd.at(id)); if (furry) herd.set(id, SLOT.extra, 0, this.coat); herd.touched(id, grown); herd.place(id, _m.compose(_p.set(Q.x, Q.y, Q.z), _q.set(Q.qx, Q.qy, Q.qz, Q.qw), _s.set(Q.sx, Q.sy, Q.sz)), false); B.body.begin(); B.body.copy1(id, grown.ids[0], _m); B.body.end(); B.fur.begin(); if (furry) herd.coat(id, grown.ids[0], _m, B.fur); B.fur.end()
  }
  /** Puts a camera before its face or before all of it, so far round. shape: width over height of the picture. */
  before(cam: PerspectiveCamera, shape: number, turn: number) {
    const { made: { look }, rig: R, o: { view = 'face' } } = this
    const face = view === 'face' && look.plan !== 'swim', mid = face ? (R.face.mid[1] + (look.head === 'none' ? 0.02 : 0)) : R.top * 0.57 /* ears and tufts stand above the head */, tall = face ? (look.head === 'none' ? R.top * 1.12 : R.top - R.face.mid[1]) * (look.head === 'none' ? 1 : 3.1) : R.top * 1.58, away = Math.max(tall, face ? 0 : R.wide * 3 * Math.max(1, 1 / shape)) / 2 / Math.tan(0.192), z = face ? R.face.mid[2] : 0
    cam.fov = 22; cam.near = 0.1; cam.far = 100; cam.aspect = shape; cam.updateProjectionMatrix(); cam.position.set(Math.sin(-turn) * away, mid + tall * 0.12, z + Math.cos(turn) * away); cam.lookAt(0, mid, z); cam.updateMatrixWorld()
  }
  /** Draws it as it is now, w by h pixels, seen from so far round. */
  draw(pane: Pick<Pane, 'draw'>, w: number, h: number, turn: number) {
    const { g, cam, made: { colors }, o: { background } } = this, { herd, render: r } = g, P = r.pipeline, { post } = P, B = herd.booth, still = B.back; this.place()
    if (background !== undefined) toColor(background, still); else still.copy(shift(colors.main, 0.1, 0.55, 0.5).lerp(new Color('#ffffff'), 0.25))
    this.before(cam, w / h, turn)
    // The sun comes round to the front for a moment, and everything that belongs to the place and not to the light steps aside.
    const { sun } = r, was = { sun: sun.position.clone(), power: sun.intensity, post: { ...post }, shines: P.shines, cones: P.cones, backdrop: P.backdrop, patient: r.gpu.patient }; Object.assign(post, { auto: 0, dof: 0, rays: 0, vignette: 0.08, flash: [0, 0, 0, 0], rush: 0, grain: 0 }); sun.position.set(-0.55, 0.75, 0.75); sun.intensity = clamp(sun.intensity, 1.4, 3); P.shines = []; P.cones = []; P.backdrop = 0; P.late.visible = false; r.gpu.patient = true
    const dir = _a.copy(sun.position).normalize(), c = _c.copy(sun.color).multiplyScalar(sun.intensity), back = lend({ gSunDir: dir.toArray(), gSunColor: c.toArray(), gFog: [0, 0.02, 0, 0], gFogMix: [1, 1150, 0, 0.25], gEyeLight: [0, 0, 0, 0], gGap: [0, 0, 0, 0] })
    try { pane.draw(w, h, (on) => { const [, , a, b] = on.rect ?? [0, 0, on.w, on.h]; P.render(B.scene, { camera: cam, x: 0, y: 0, w: a / r.density, h: b / r.density }, 0.016, 0, on) }) }
    finally { back(); Object.assign(post, was.post); sun.position.copy(was.sun); sun.intensity = was.power; P.shines = was.shines; P.cones = was.cones; P.backdrop = was.backdrop; P.late.visible = true; r.gpu.patient = was.patient }
  }
  leave() { this.g.herd.leave(this.id, this.grown) }
}
const pictures = new Map<string, string>()
/** Who sits for a picture, and which one it is: the same one is taken only once. */
function sitting(g: Game, of: Creature | CreatureKind | CreatureLookOptions, o: PortraitOptions) {
  const { size = 256, view = 'face', background, expression = 'happy', move, turn = 0.42, ...look } = o, m = of instanceof Creature ? of.made : resolve(of, look); if (!(expression in FACES)) fail(`g.portrait(): there is no expression '${expression}'.`, suggest(expression, Object.keys(FACES)))
  return { m, size, turn, key: JSON.stringify([m.look, m.colors, size, view, String(background), expression, move, turn, g.render.lookName]) }
}
/** Takes a creature's picture. */
function portrait(g: Game, of: Creature | CreatureKind | CreatureLookOptions, o: PortraitOptions): string {
  const { m, size, turn, key } = sitting(g, of, o), had = pictures.get(key); if (had) return had
  const s = new Sitter(g, m, o), { pane } = g.herd.booth; try { s.settle(turn); s.draw(pane, size, size, turn); const url = pane.canvas.toDataURL('image/webp', 0.92); pictures.set(key, url); return url } finally { s.leave() }
}
/** Pictures that the card is about to send, and those whose shaders are still on their way: one of these is drawn with each frame. */
const soon = new Map<string, Promise<string>>(); let line: Promise<unknown> = Promise.resolve()
/** The same for the interface, which can wait: nobody stands still for the shaders, nor until the card has finished what it was given before. put gets it at once only if it was taken before. */
function likeness(g: Game, of: Creature | CreatureKind | CreatureLookOptions, o: PortraitOptions, put: (src: string) => void) {
  const { m, size, turn, key } = sitting(g, of, o), { gpu } = g.render, { device } = gpu, had = pictures.get(key); if (had || !waits(gpu)) { put(had ?? portrait(g, of, o)); return }
  let it = soon.get(key); if (!it) {
    const draw = () => still(gpu, size, size, (on) => { const s = new Sitter(g, m, o); try { s.settle(turn); s.draw({ draw: (_w, _h, paint) => paint(on) }, size, size, turn) } finally { s.leave() } })
    const body = bodyOf(g, m).body.ready(), room = g.herd.sitting(), wait = body || room ? Promise.all([body, room]) : undefined, next = () => new Promise<string>((done, bad) => { line = line.then(() => new Promise<void>((go) => requestAnimationFrame(() => { go(); const more = g.herd.sitting() /* another place, another light */; if (more) void more.then(next).then(done, bad); else draw().then(done, bad) }))) })
    soon.set(key, it = (wait ? wait.then(next) : draw()).then((url) => { pictures.set(key, url); return url }).finally(() => soon.delete(key)))
  }
  void it.then(put, (e) => { if (cardGone(e) || g.render.gone) void g.render.another(device).then(() => likeness(g, of, o, put)) /* the next card draws it */; else report(e, 'g.portrait') })
}

declare module '../game' {
  interface Game {
    /** Draws all creatures. */
    herd: Herd
    /**
     * Grows an animated creature: a kind by name ('panda', 'slime', 'dragon' … see ./geco docs creatures) or your own description.
     * g.creature('fox', { pos: [2, 3], color: 'plum' }), g.creature({ body: 'pear', eyes: 'big', eyeCount: 3, horns: 'ram', color: 'teal' }, { pos: [0, 5] }).
     */
    creature(spec: CreatureKind | CreatureLookOptions, o?: CreatureOptions): Creature
    /** A picture of a creature for menus, cards and speech boxes, as the src of an image: g.portrait('panda', { expression: 'joy' }). */
    portrait(of: Creature | CreatureKind | CreatureLookOptions, o?: PortraitOptions): string
  }
}
export const creaturePlugin: Plugin = {
  name: 'creature', order: 6,
  card() { pictures.clear() /* those of the last moment are empty */ },
  install(g) { g.herd = new Herd(g); g.herd.sit = (kind, o) => new Sitter(g, resolve(kind, {}), o, true); g.herd.grow = (of) => bodyOf(g, of instanceof Creature ? of.made : resolve(of, {}, 'g.picture')).body.ready(); g.herd.likeness = (of, o, put) => likeness(g, of, o, put); if (g.assets.manifest['data:uses']?.inline?.portraits) void g.herd.sitting() /* the game waits for them before its first scene: see start() */; g.herd.photo = (of, o, take) => { const s = new Sitter(g, of instanceof Creature ? of.made : resolve(of, {}, 'g.picture'), o), { body, fur } = g.herd.booth, turn = o.turn ?? 0.42; try { s.settle(turn); s.place(); return take([body, fur], (cam) => s.before(cam, 1, turn)) } finally { s.leave() } }; g.creature = (spec, o = {}) => {
    if (typeof spec === 'string') { if (!(spec in KINDS)) unknown(spec) } else if (spec && typeof spec === 'object') check(spec, 'CreatureLookOptions', 'g.creature'); else fail('g.creature() needs a kind or a description first.', "Example: g.creature('panda', { pos: [0, 3] }).")
    check(o, 'CreatureOptions', typeof spec === 'string' ? `g.creature('${spec}')` : 'g.creature'); return g._make(() => new Creature(g, spec, o))
  }; g.portrait = (of, o = {}) => { if (typeof of === 'string' && !(of in KINDS)) unknown(of); check(o, 'PortraitOptions', 'g.portrait'); return portrait(g, of, o) } },
  sceneStart(g) { g.scene.add(g.herd.mesh, g.herd.fur, g.herd.behind, g.herd.edges) },
  /** Creatures give way to each other. */
  postTick(g) {
    const l = crowd; l.length = 0; for (const e of g.entities as any[]) if (!e.asleep && e.alive && !e.parent && e.mover && e.weight && e.radius > 0 && !e.walker?.o.ball && !e._route) l.push(e)
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j]; if (!(a instanceof Creature || b instanceof Creature)) continue; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, r = a.radius + b.radius; if (dx > r || dx < -r || dz > r || dz < -r) continue
      const d2 = dx * dx + dz * dz; if (d2 >= r * r || Math.abs(a.pos.y - b.pos.y) > (a.height + b.height) / 2) continue; const d = Math.sqrt(d2) || 0.01, k = (r - d) * 0.35 / d, s = a.weight / (a.weight + b.weight); a.pos.x -= dx * k * (1 - s); a.pos.z -= dz * k * (1 - s); b.pos.x += dx * k * s; b.pos.z += dz * k * s
    }
  },
  draw(g) { if (!g.render.jumped) return; for (const e of g.entities) if (e instanceof Creature && e.unseen) { e._place(g.alpha); e._show(0, g.alpha, count) } },
  frame(g, dt, alpha) {
    const turn = ++count; let any = false; for (const e of g.entities) if (e instanceof Creature) { e.furry = 0; e._show(g.paused ? 0 : dt * g.speed, alpha, turn); any = true; if (e.furry > 105) coats.push(e) } g.herd.mesh.visible = any
    const B = g.herd.behind; B.begin(); if (any) for (const p of g.players) if (p.entity instanceof Creature && p.entity._row >= 0) p.entity._hide(g.herd, dt); B.end()
    // Real fur for the nearest few.
    const f = g.herd.fur; f.begin(); if (g.herd.furry) { coats.sort((a, b) => b.furry - a.furry); const from = Math.max(105, coats[FURRY]?.furry ?? 0); for (const e of coats) if (e.furry > from) e._fur(g.herd, smooth(from, from * 1.4, e.furry)) } f.end(); coats.length = 0
  },
}
let count = 0; const coats: Creature[] = []
/** Anybody who walks, also those who are not creatures. */
type Walking = Entity & { radius: number; height: number; weight: number }
const crowd: Walking[] = []
