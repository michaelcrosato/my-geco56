// What a hero can do besides walking, as games see it: hero.skills says which moves are switched on, and in today's words what he is doing.
// The moves themselves are records (motion/sets), started and ended by the runner (motion/runner.ts), the same for characters, creatures and
// heroes of one's own. How a body looks while it does them is up to the body.
import type { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import type { CameraMode, CameraOptions } from '../render/camera'
import { fail, suggest, warn } from '../core/errors'
import { dampAngle, wrapAngle, yawOf, type Tint } from '../core/math'
import type { Mover } from './controller'
import { renewed } from './motion/halves'
import { NAMES, WORDS } from './motion/law'
import { defineMove, type HeroMove, type Knob } from './motion/move'
import type { Use, Work } from './motion/work'
/** Leaps that came from the player's button: let go early and they end lower. Whoever is thrown by the game or a spring gets all of it. */
export const PRESSED = new Set(['air', 'wall', 'slide', 'rail', 'rope', 'ladder'])

/** Views in which walls may stand between the camera and the hero. */
export const ABOVE = new Set(['top', 'iso', 'group', 'side'])
/** A word for some moves that belong together, or the name of a single one. */
export type Skill = 'wall' | 'ledge' | 'glide' | 'pound' | 'slide' | 'stomp' | 'tricks' | 'dive' | 'vault' | 'wallrun' | 'climb' | 'swing' | 'low' | 'falls' | 'swim' | 'hands' | 'attack' | (string & {})
/** On, off, on with a first number of its own, or with several by name: { grip: 4 }. */
export type SkillValue = boolean | number | Record<string, number>
/** What a hero is doing now. */
export type Doing = 'stand' | 'walk' | 'run' | 'crouch' | 'jump' | 'fall' | 'swim' | 'dash' | 'wall' | 'hang' | 'pull' | 'climb' | 'rope' | 'rail' | 'zip' | 'hook' | 'swing' | 'glide' | 'pound' | 'slide' | 'dead'
/** @internal Something that takes a body along by itself: the rope of a hook (kit/hook.ts). The runner asks it before anything else, once a step. */
export interface Tow {
  /** Hears the buttons of whoever plays. True while they are its own. */ read(p: Player): boolean
  /** One step. True while it moves the body, false when that goes on its own feet or falls. */ step(dt: number): boolean
  /** Lets go. */ drop(): void
  /** The way up along it, for show. */ up?(out: Vector3): Vector3
}
export interface SkillsOptions {
  /** Everything there is; then say only what not: { all: true, glide: false }. */
  all?: boolean
  /** Slides down walls it leans on, and jumps off them. */
  wall?: SkillValue
  /** Hangs on edges, pulls itself up, moves along them. */
  ledge?: SkillValue
  /** Press jump again in the air and hold it: sails down slowly. A number is the most seconds for each flight. */
  glide?: SkillValue
  /** Crouch in the air: crashes down. A number is the damage it does around it (true: 20). */
  pound?: SkillValue
  /** Crouch while running: slides under low things and on into a long jump. */
  slide?: SkillValue
  /** Landing on enemies hurts them and bounces it up. A number is the damage (true: 20). */
  stomp?: SkillValue
  /** Double, triple and long jump, flips, a whirl. */
  tricks?: SkillValue
  /** Roll in the air, at a sprint, or chest-deep in water: dives, slides on its belly and rolls on. */
  dive?: SkillValue
  /** Over low things with a hand on top, and down from high ones. */
  vault?: SkillValue
  /** Runs along walls, and two steps up them. */
  wallrun?: SkillValue
  /** Climbs poles, trees, ivy and whatever is marked for it. */
  climb?: SkillValue
  /** Swings on monkey bars and high bars. */
  swing?: SkillValue
  /** Crawls, squeezes and sidles where it is narrow. */
  low?: SkillValue
  /** Stumbles, slips, is knocked down and gets up. */
  falls?: SkillValue
  /** Dives in and swims under water. */
  swim?: SkillValue
  /** Uses, carries, pushes and sits with its hands on the thing. */
  hands?: SkillValue
  /** Blows of what it holds. */
  attack?: SkillValue
  /** One of the moves by its name, on, off or with its numbers; or a move of your own: { cartwheel: { say, like, starts, beats, look } }. */
  [move: string]: SkillValue | HeroMove | undefined
}
/** Numbers of the way he answers the stick. m/s² are those of somebody who runs 5.5 m/s; whoever runs faster gets more. */
export interface HandlingOptions {
  /** m/s² with which he gathers speed. Default 22: he runs after a quarter of a second. */
  gather?: number
  /** m/s² with which he stops when the stick is let go. Default 24. */
  stop?: number
  /** Radians a second he turns at a run. Default 8; standing it is more, at a sprint less. */
  turn?: number
  /** m/s² with which he brakes when the stick is thrown about. Default 26. */
  skid?: number
  /** m/s² the stick adds in the air. Default 16. */
  air?: number
}
/** Whatever a player can steer. */
export interface HeroOptions {
  /** true: the player at this device steers it. Or pass one of g.players. false: it has legs, and your code steers it with move(dir) and jump(). */
  control?: boolean | Player
  /** How the camera follows it when a player steers it. Default 'third'. false leaves the camera alone. */
  camera?: CameraMode | CameraOptions | false
  /** Running speed in metres per second. Default 5.5. */
  speed?: number
  /** Walking speed, used for a half-pushed stick. Default 2. */
  walk?: number
  /** Speed while the sprint action is held. Default 1.5 times speed. */
  sprint?: number
  /** Jump height in metres. Default 1.5. 0 for no jumping. */
  jump?: number
  /** Jumps before it must land again. 2 is a double jump. */
  jumps?: number
  /** How quickly it turns to the way it walks. Default 14. */
  turn?: number
  /** Always faces where the camera looks and steps sideways, as in shooters. */
  strafe?: boolean
  /** How it answers the stick. 'flow': gathers speed, turns in arcs, skids when it is thrown about, keeps its speed in the air; the default for whoever a player steers in third person. 'crisp': there at once; the default for all others: strafing, first person, seen from the side or from above, not played. Numbers tune 'flow': { gather: 30, turn: 10 }. */
  handling?: 'flow' | 'crisp' | HandlingOptions
  /** What it can do: true for everything, or words: ['wall', 'tricks', 'dive'], or an object: { all: true, glide: false, slide: { grip: 4 } }. Change it while playing: hero.skills.glide = true. */
  skills?: Skill[] | SkillsOptions | boolean
  /** Moves only along x or z, as in side-scrollers. Default 'x' with camera: 'side', where false gives it depth. */
  plane?: 'x' | 'z' | false
  /** Dashes before it must land again. Default 1. */
  dashes?: number
  /** Half its width for collisions, in metres. */
  radius?: number
  /** Highest step it walks up. Default 0.4. */
  step?: number
}
/** Whom a player steered until now stands still: he takes over somebody else. What either of them was on his way to by himself is over, and whoever walked by the buttons of this player has feet of his own again: else he would press them on, and lead the other one. */
export function letsGo(p: Player, to: Entity) {
  const was = p.entity as (Nimble & { move?(way: { x: number; z: number }): void }) | undefined; if (was === to) return; for (const e of [was, to]) if (e?._legs) { e._legs.stop(); e._legs.presses() }
  if (!was || was.player !== p) return; was.player = undefined; was.removeTag('player'); was.move?.({ x: 0, z: 0 })
}
/** @internal Where somebody ends as he stands at rest, in his heights, from the line through his middle: how far his chest and his back stand out and how high that is, how high his hips are; and his head, which is a ball: how wide, how high its middle is, and how far ahead of him. */
export interface Girth { readonly chest: number; readonly back: number; readonly breast: number; readonly hips: number; readonly head: number; readonly crown: number; readonly pokes: number; /** How far the muzzle of an animal goes on ahead of that ball. */ readonly snout?: number }
/** What the moves need to know about a body. Characters, creatures and heroes have it. */
export interface Nimble extends Entity {
  readonly mover?: Mover; readonly height: number; readonly radius: number
  speed: number; walkSpeed: number; sprintSpeed: number; jumpHeight: number; jumps: number; pace: number; rooted: number; strafe: boolean
  player?: Player; readonly grounded: boolean; readonly pacing: number; crouching?: boolean; swimming?: boolean; blocking?: boolean; readonly charging?: number
  readonly skills: Skills; readonly steers?: boolean; sprinting?: boolean; readonly turnRate?: number; readonly airControl?: number; /** What carries it for a moment: a dash, the step of a blow. */ burst?: { v: Vector3; t: number; total: number; drag: number }
  /** Where it wants to go, length 0..1. */ readonly wish: Vector3
  /** Leaves the ground. */ jumpUp(height?: number, how?: string): boolean
  /** Has all its jumps again. */ _fresh(): void
  /** How high its hands reach, in body heights. */ readonly _reach: number; /** How long its legs are, the same way; and its arms, if they are not as usual. */ readonly _legLength?: number; readonly _arm?: number
  /** Metres that it is thicker ahead of it than people usually are. */ readonly _stout?: number
  /** Where it ends, for whoever comes so near that they touch. */ readonly _girth?: Girth
  /** The same for a line it hangs from by a strap, where its arms are shorter than its head. */ readonly _strap?: number
}
/** Something to climb: a ladder or a rope. */
export interface Climbable { e: Entity; kind: 'climb' | 'rope'; /** Metres of it. */ h: number; /** The way it faces. */ out: Vector3; w: number; /** A place on it, so far from its foot (ladder) or its top (rope). */ at(s: number, out: Vector3): Vector3; swing?: { x: number; z: number; vx: number; vz: number; rider?: Entity; pushX: number; pushZ: number; /** Metres from its top to the chest of whoever hangs on it. */ held?: number }
  /** Metres from one rung to the next, and from its foot to the first. */ every?: number; first?: number; /** A rope as a place for hands: its top, and y up along it. */ line?: Knob }
/** Something else to hold on to: an upright pole that stands on e, a row of bars that begins at e and goes on along its z, one bar through the middle of e, along its x, to swing round. */
export interface Bar { e: Entity; kind: 'pole' | 'bars' | 'bar'; /** Metres from its foot to its top, or from its first bar to the last. */ long: number; /** Metres from its middle to either end of a bar; how thick a pole is. */ half: number; /** Metres that the last bar is higher than the first. */ rise: number; /** Metres from one bar to the next. */ every: number; /** A pole too thick for hands to close round it: a trunk. */ trunk?: Trunk }
/** A trunk goes its own way: where its middle is at so many metres over its foot, seen from that, and how thick it is there. leaf: the colour of its leaves. */
export interface Trunk { at(y: number, out: Vector3): Vector3; thick(y: number): number; leaf?: string }
/** Whoever knows the trees of a place: the first whose trunk is near and that somebody can use. */
export interface Woods { trunk<T>(x: number, z: number, who: T, ok: (who: T, r: Bar) => boolean): Bar | undefined }
/** Something to grind along. */
export interface Track { e: Entity; hang: boolean; closed: boolean; length: number; lo: Vector3; hi: Vector3; points: Vector3[]; step: number; speed: number; at(s: number, out: Vector3): Vector3; along(s: number, out: Vector3): Vector3 }
const gear = new WeakMap<Game, { climb: Climbable[]; rails: Track[]; bars: Bar[]; woods: Woods[] }>()
export const gearOf = (g: Game) => { let x = gear.get(g); if (!x) gear.set(g, x = { climb: [], rails: [], bars: [], woods: [] }); return x }

/** Words of today, words that a side view leaves out of "everything" because its heights are made for plain jumps, and all words. */
const SIX = ['wall', 'ledge', 'glide', 'pound', 'slide', 'stomp'], DEEP = new Set(['tricks', 'dive', 'wallrun', 'swing']), ALL = Object.keys(WORDS).filter((w) => w !== 'go')
/** @internal Whoever makes the moves: lets go of what he holds, and dashes. */
export interface Maker {
  stop(): void; /** Ends what he does by name, or only that move, if it has no end of its own: a dance, a song, hands that wait to be stepped on. */ quits(move?: string): void; as(state: 'hook' | 'swing' | ''): void; darts(): boolean; again: number
  /** Something offers itself to his hands: a door, a load, what g.use has made usable. The move of that name begins if nothing is against it. */ offers(move: string, at: Entity, o?: Use): boolean
  /** What his hands are on, and what they do besides his move, by its name, or ''. */ readonly work?: Work; readonly job: string
  /** What [use] does now to what he has or is at, in a word for its button, or nothing; and whether it is for nothing else meanwhile. */ readonly says?: string; readonly alone: boolean; /** Has he such a move, with all that it shows? */ knows(move: string): boolean
  /** What he carries: metres from his middle ahead to its own, half its width, and the hands it takes. */ readonly carries?: { readonly ahead: number; readonly half: number; readonly limbs: readonly unknown[] }
  /** A crate before him that his hands reach: he takes hold of it with the button that uses things. */ readonly crate?: Entity
  /** Both begin a move that takes two, at once: what each of them makes, and what happens when they have hold of each other. False if they have no such moves. */ makes(at: Entity, lead: string, mate: string, does?: () => void): boolean; /** Are they still at it? */ readonly made: boolean; /** Has somebody else hold of him: is he carried, or at a move that takes two? */ readonly taken: boolean; /** What he does reaches somebody else, or a toy, and not only himself: nobody plays him on ahead of the world (net/hub/ahead.ts). */ readonly bound: boolean; /** Does he make one with this one, carry him, or go up to him for it? */ with(e: Entity): boolean
  /** Who carries him, or makes a move with him that takes two. */ readonly host?: Entity; /** Is he at something that hero.do has asked of him? */ readonly asked: boolean
}
/** @internal For the rules of before, skills that carry out their moves by themselves stand here (motion/skills-today.ts). */
export const before: { Skills?: new (e: Nimble, o: HeroOptions, where: string) => Skills } = {}
/** @internal Do the rules of motion/runner.ts move them? Only a tool says no. */
export const ruled = (g: Game) => renewed(g, 'rules')

export class Skills {
  declare wall: SkillValue; declare ledge: SkillValue; declare glide: SkillValue; declare pound: SkillValue; declare slide: SkillValue; declare stomp: SkillValue; declare tricks: SkillValue; declare dive: SkillValue; declare vault: SkillValue; declare wallrun: SkillValue; declare climb: SkillValue; declare swing: SkillValue; declare low: SkillValue; declare falls: SkillValue; declare swim: SkillValue; declare hands: SkillValue; declare attack: SkillValue
  /** Colour of the cloth it glides under. People have one by themselves (false: none); your own models get one when you set a colour. */ glider?: Tint | false
  /** Dashes before it must land again. */ dashes = 1
  /** The special move it is making, or nothing. */ state: Doing | '' = ''
  /** Seconds since that began. */ t = 0
  /** Seconds a pull-up or a dash takes. */ span = 0
  /** Which way it leans on a rail or a wall: -1 to 1. */ tilt = 0
  /** How fast it climbs or slides along. */ rate = 0
  /** @internal turns of the body for show, set when it flips */ flips = 0
  /** Set on a step by a rising wind: metres per second a glider goes up. */ lift = 0
  /** @internal */ tow?: Tow; /** @internal Seconds for which the speed he has goes on, in the air and running out on the ground, also by today's numbers: a rope has thrown him. */ keep = 0
  /** @internal */ by?: Maker; /** @internal The rope it hangs on. */ rope?: Climbable['swing']
  /** What the game has said, by word and by move, and whether it said "everything". */ private readonly said: Record<string, SkillValue> = {}; private every = false; private readonly crisp: boolean
  /** @internal Grows with every change, so that lists of moves are made anew. */ version = 0; /** @internal Moves of the game's own: they are asked before ours. */ readonly own: string[] = []
  constructor(readonly e: Nimble, o: HeroOptions, where: string) {
    if (new.target === Skills && before.Skills && !ruled(e.g)) return new before.Skills(e, o, where)
    const s = o.skills; this.crisp = o.handling === 'crisp'; if (Array.isArray(s)) for (const n of s) this.learn(n, true, where)
    else if (s === true) this.every = true; else if (s) for (const [n, v] of Object.entries(s)) if (n === 'all') this.every = !!v; else if (v !== undefined) this.learn(n, v, where)
    this.dashes = o.dashes ?? 1; const cam = typeof o.camera === 'string' ? o.camera : o.camera ? o.camera.mode : undefined
    this.plane = o.plane === undefined ? cam === 'side' ? 'x' : undefined : o.plane || undefined
    if (o.control && (this.pound || this.slide) && !this.plane && !this.has('crouch')) warn(`${where}: 'pound' and 'slide' are made with the crouch action, which this game does not have.`, "Add it: game({ controls: ['jump', 'crouch', … ] }).")
  }
  /** Switches a word or a move on or off, gives it numbers, or brings a move of your own: hero.skills.learn('cartwheel', { say, like, starts, beats, look }). For words, hero.skills.glide = true does the same. */
  learn(name: string, v: SkillValue | HeroMove = true, where = this.e.label) {
    if (typeof v === 'object' && ('look' in v || 'like' in v || 'say' in v)) { defineMove(name, { of: name, ...v } as HeroMove); if (!this.own.includes(name)) this.own.push(name); v = true }
    else if (!ALL.includes(name) && !NAMES.includes(name) && !this.own.includes(name)) fail(`${where}: there is no skill "${name}".`, `${suggest(String(name), [...ALL, ...NAMES])} Jumping, dashing and rolling need no skill: list them in controls.`)
    this.said[name] = v as SkillValue; this.version++; return this
  }
  /** @internal What was said of a word: "everything" is all of them, but in side views, and for whoever does not flow now, without what is made for open country, and today's six for whoever goes by today's numbers. */
  word(w: string, flows = true): SkillValue { return this.said[w] ?? (this.every && (SIX.includes(w) || !this.crisp && !((this._plane || !flows) && DEEP.has(w)))) }
  /** @internal What was said of a move, by its own name or by the word it belongs to. */
  tells(name: string, of: string, flows = true): SkillValue { return this.said[name] ?? (of === 'go' ? true : this.word(of, flows)) }
  protected _plane?: 'x' | 'z'
  /** Moves only along this axis. */
  get plane() { return this._plane } set plane(p: 'x' | 'z' | undefined) { if (p !== this._plane) this.version++; this._plane = p; if (this.e.mover) this.e.mover.plane = p }
  /** Does the game have this action? */ protected has(a: string) { return this.e.g.inputs.index.has(a) }
  /** Is it in the middle of a move that is not plain walking, jumping or falling? */
  get special() { return this.state !== '' }
  get doing(): Doing {
    const e = this.e; if (!e.alive) return 'dead'; if (this.state) return this.state; if (e.swimming) return 'swim'
    if (!e.grounded && (e.mover?.air ?? 0) > 0.05) return e.vel.y > 0.5 ? 'jump' : 'fall'
    const s = e.pacing; return e.crouching ? 'crouch' : s < 0.25 ? 'stand' : s > (e.walkSpeed + e.speed) / 2 ? 'run' : 'walk'
  }
  /** @internal Balls and those that hover have no use for walls and ledges. */ get floats() { const o = (this.e as any).walker?.o; return !!o && (o.ball || o.hover > 0) }
  /** @internal On the rope of its tow, flying or swinging, or off it. */ _as(state: 'hook' | 'swing' | '') { this.by?.as(state) }
  /** @internal The way up along the rope it hangs on, for show. */ _up(out: Vector3) { if (this.state === 'swing' && this.tow?.up) return this.tow.up(out); const w = this.rope; return w ? out.set(-Math.sin(w.x), Math.sqrt(Math.max(0.05, 1 - Math.sin(w.x) ** 2 - Math.sin(w.z) ** 2)), -Math.sin(w.z)) : out.set(0, 1, 0) }
  /** Lets go of whatever it holds on to. */
  stop() { this.by?.stop() }
  /** Dashes: along the ground, or in the air; in side-scrollers eight ways. */
  dash(): boolean { return this.by?.darts() ?? false }
  /** Turns the body to a direction. In side-scrollers it turns past the player's eyes, not away from them. */
  turn(x: number, z: number, dt: number, rate = 18) {
    const e = this.e; if (e.strafe || x * x + z * z < 1e-6) return; const to = yawOf(x, z), p = this.plane; if (!p || Math.abs(p === 'x' ? x : z) < 0.1) { e.yaw = dampAngle(e.yaw, to, rate, dt); return }
    let y = wrapAngle(e.yaw), t = p === 'x' ? to : z < 0 ? -Math.PI : 0; if (p === 'z' && y > Math.PI / 2) y -= Math.PI * 2; y += (t - y) * (1 - Math.exp(-rate * dt)); e.yaw = y
  }
}
// Seconds in which his hands take hold of nothing. A test sets it to 0, so that he grasps at once what he is put to.
Object.defineProperty(Skills.prototype, 'again', { get(this: Skills) { return this.by?.again ?? 0 }, set(this: Skills, s: number) { if (this.by) this.by.again = s }, configurable: true })
// hero.skills.glide = true: every word is a switch that is heard.
for (const w of ALL) Object.defineProperty(Skills.prototype, w, { get(this: Skills) { return this.word(w) }, set(this: Skills, v: SkillValue) { this.learn(w, v) }, configurable: true })
