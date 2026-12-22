// Creatures grown from a description: g.creature('panda', { pos: [2, 3] }). See creature-kinds.ts for what they can be,
// creature-grow.ts for how a description becomes a body, creature-moves.ts for what they can do.
import { BackSide, BufferGeometry, Color, Float32BufferAttribute, Frustum, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Quaternion, Sphere, SphereGeometry, Vector3, WebGLRenderTarget } from 'three'
import type { Game, Plugin } from '../game'
import { Entity, type EntityOptions, type Hurt } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { angleTo, clamp, dampAngle, EASES, fxRng, smooth, toColor, toVec, yawOf, type Place, type Tint } from '../core/math'
import { STEP } from '../core/time'
import type { CameraMode, CameraOptions } from '../render/camera'
import { GLOBALS } from '../render/chunks'
import type { Player } from '../input/input'
import { grow, type Plant } from './creature-grow'
import { mesh } from './creature-mesh'
import { Herd, SLOT, WIDTH, type Grown } from './creature-draw'
import { blush, KINDS, resolve, shift, unknown, type CreatureKind, type CreatureLookOptions, type Resolved } from './creature-kinds'
import { ALIAS, FACES, findMove, MOVES, type Face, type Move, type MoveDef } from './creature-moves'
import { cadence, Pose, type Drive, type Playing } from './creature-pose'
import { GROUPS } from '../physics/physics'
import { Walker } from './creature-walk'
export { KINDS, type CreatureKind, type CreatureLookOptions, type CreatureColorsOptions, type CreatureSizesOptions } from './creature-kinds'
export type { MoveDef } from './creature-moves'

export interface CreatureOptions extends EntityOptions, CreatureLookOptions {
  /** Metres from its feet to the top of its head. Every kind has a natural size. */
  tall?: number
  /** The same as tall. */
  size?: number
  /** Metres per second at a walk and at a run. */
  speed?: number
  run?: number
  /** Metres it can jump. */
  jump?: number
  /** Played by the person at this device (true) or by one player: walks, runs, jumps, dashes and attacks with whichever of those controls the game has, and the camera follows. */
  control?: boolean | Player
  /** How the camera follows it when it is played. False leaves the camera alone. */
  camera?: CameraMode | CameraOptions | false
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
  /** Moves of your own, by name. */
  moves?: Record<string, MoveDef>
}
export interface PlayOptions {
  /** 2 is twice as fast. */
  speed?: number
  /** Go on until stopped or replaced. Default: whatever suits the move. */
  loop?: boolean
  /** Only the upper body, so it can walk at the same time. */
  upper?: boolean
  /** Seconds to blend in. */
  fade?: number
  /** Things to do on the way: [[0.3, () => …]] with seconds from the start. */
  at?: [number, () => void][]
}
export interface StrikeOptions {
  /** The move to make. Default its own attack. */
  move?: string
  /** Health it takes. */
  power?: number
  /** Metres it reaches in front of its body. */
  range?: number
  /** Width of the blow in radians. Default 2. */
  arc?: number
  /** Metres per second it throws them back. */
  push?: number
  lift?: number
  /** Only hits things with this tag. Things on the same team are never hit. */
  tag?: string
  /** A name such as 'fire', for your own rules. */
  kind?: string
  speed?: number
  /** Turns to the nearest one it may hit, if one is close. Default true. */
  aim?: boolean
}
export type Expression = keyof typeof FACES | (string & {})

const plants = new Map<string, Plant>(), _m = new Matrix4(), _r = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), _a = new Vector3(), _sphere = new Sphere()
/** How fine the skin is at each level of detail, in heads-up units. */
const DETAIL: Record<string, number[]> = { low: [1 / 28, 1 / 18, 1 / 12], medium: [1 / 36, 1 / 22, 1 / 13], high: [1 / 42, 1 / 25, 1 / 14], ultra: [1 / 50, 1 / 28, 1 / 15] }
const MATERIALS: Record<string, [number, number, number]> = { soft: [0.72, 0.4, 0], smooth: [0.4, 0.15, 0], fuzzy: [0.95, 0.9, 1], slimy: [0.13, 0.1, 0], metal: [0.42, 0.05, 0], glow: [0.6, 0.6, 0], stone: [0.95, 0, 0] }
/** Moves the body makes by itself; playing one of these makes it act them out on the spot. */
const MIMED: Record<string, Partial<Drive>> = { idle: {}, walk: { ahead: 1.5 }, run: { ahead: 4, run: 1 }, sprint: { ahead: 5.5, run: 1 }, jump: { up: 5, grounded: false }, fall: { up: -9, grounded: false }, fly: { ahead: 3 }, back: { ahead: -1.4 } }
interface Act { play: Playing; t: number; marks: [number, () => void][]; next: number; done: (finished: boolean) => void; over: boolean }

/** A living thing. Everything an entity can do, and it walks, jumps, plays moves, looks at things and shows how it feels. */
export class Creature extends Entity {
  /** What it turned out to be: all choices made, all colours. */ made!: Resolved
  /** Metres from its feet to the top of its head. */ height = 1
  /** Metres from its middle to its side. */ r = 0.3
  /** Height of its eyes, for cameras and sight. */ eye = 0.8
  /** Metres per second at a walk and at a run. Change them at any time. */ speed: number; run: number
  /** Moves it about. */ walker?: Walker
  /** The person who plays it. */ player?: Player
  /** @internal */ _pose!: Pose; _row = -1; _phase = 0; _pp = 0
  private plant!: Plant; private grown!: Grown; private unit = 1; private look: CreatureLookOptions; private own?: Record<string, MoveDef>; private acts: Act[] = []; private odd = false
  private gazeAt: Place | null = null; private flash = 0; private paint = new Color(); private paintBy = 0; private sockets = new Map<string, Object3D>(); private aim: number | null = null; private mime: Partial<Drive> | null = null; private wait = 0; private tired = 0; private level = 0; private charging = 0; private tumble = 0; private spin = new Vector3()
  private drive: Drive = { side: 0, ahead: 0, turn: 0, up: 0, grounded: true, phase: 0, run: 0, sx: 0, sz: 0, yaw: 0, px: 0, py: 0, pz: 0, unit: 1, jumped: true, wet: false, gaze: null }; private lastYaw = 0

  constructor(g: Game, spec: CreatureKind | CreatureLookOptions, o: CreatureOptions) {
    // Settle what it is before it enters the world, so a mistake leaves nothing half made behind.
    const { pos, rot, scale, tag, name, hp, team, data, update, touch, hurt, death, life, size, tall = size, speed, run, jump, control, camera, physics, mass, bounce, hover, attack, moves, ...rest } = o, own = typeof spec === 'string' ? { kind: spec } : spec
    const look: CreatureLookOptions = { ...own, ...rest, colors: { ...own.colors, ...rest.colors }, sizes: { ...own.sizes, ...rest.sizes }, extra: [...own.extra ?? [], ...rest.extra ?? []] }, made = resolve(look)
    if (attack && !findMove(ALIAS[attack] ?? attack, false, moves)) fail(`g.creature(): attack cannot be '${attack}'.`, suggest(attack, Object.keys(MOVES))); if (tall !== undefined && !(tall > 0.02 && tall < 200)) fail(`g.creature(): tall is ${tall}.`, 'It is metres from the ground to the top of the head: 1.2 is a child, 3 is a giant.')
    super(g, { pos, rot, scale, tag, name, hp, team, data, update, touch, hurt, death, life })
    this.look = look; this.own = moves; this.become(made, tall); if (!this.name) this.name = this.made.kind === 'own' ? 'creature' : this.made.kind; if (attack) this.made.attack = attack
    const slow = this.made.look.plan === 'crawl' ? 0.8 : 1; this.speed = speed ?? 1.9 * Math.sqrt(this.height) * this.made.speed * slow; this.run = run ?? (speed !== undefined ? speed * 2 : 4.6 * Math.sqrt(this.height) * this.made.speed * slow)
    const kind = physics ?? 'walk'; if (kind !== 'none') this.walker = new Walker(this, { r: this.r, h: Math.max(this.r * 2.02, this.height), speed: this.speed, run: this.run, jump: jump ?? 1.1 * Math.sqrt(this.height), hover: hover ?? this.made.hover * this.height, ball: kind === 'ball', mass: mass ?? clamp(55 * this.height ** 2 * (this.made.look.sizes.width ?? 1), 4, 900), bounce, grip: 1 }); if (this.walker && this.walker.o.hover > 0 && o.pos && (o.pos as any).length === 2) { this.pos.y += this.walker.o.hover; this._snap() }
    if (kind === 'ball') this.on('impact', (i: { other?: Entity; speed: number }) => { if (i.speed < 1.5) return; this._pose.bump(-Math.min(7, i.speed)); this._pose.flick(1.5); if (!i.other) return; this.walker!.knock(clamp(i.speed * 0.07, 0.12, 0.7)); if (i.speed > 5 && !this.acting) this.play('hit') })
    this.on('hurt', (i: Hurt) => this.flinch(i)); if (control) this.obey(control === true ? g.player : control, camera)
    this.lastYaw = this.yaw
  }
  /** Grows its body, or takes one that was grown before. */
  private become(m: Resolved, tall = this.tall) {
    const herd = this.g.herd, { plant: p, grown: f } = grownFor(this.g, m); this.tall = tall; if (this._row >= 0) herd.leave(this._row, this.grown); this._row = herd.join(f); this.grown = f; this.plant = p; this.made = m
    this.height = (tall ?? m.tall) * this.scale.y; this.unit = (tall ?? m.tall) / p.rig.top; this.r = clamp(Math.max(p.rig.wide, p.rig.deep * (m.look.plan === 'quadruped' ? 0.8 : 1)) * 1.04, 0.12, 0.5) * this.unit * this.scale.x; this.eye = p.rig.eye * this.unit * this.scale.y
    const old = this._pose; this._pose = new Pose(p.rig, m.look); if (old) { this._pose.face = old.face; this._pose.faceName = old.faceName; this._pose.plays.push(...old.plays) } const l = m.look; this._pose.waddle = ['web', 'bird'].includes(l.feet) || l.head === 'none' ? 1.9 : 1 + ((l.sizes.width ?? 1) - 1) * 1.5; this._pose.wag = l.snout === 'short' && l.tail === 'stub' ? 0.55 : l.tail === 'cat' || l.tail === 'thin' ? 0.12 : 0.2
    const d = dress(herd, this._row, m, p, this.height); this.rosy = d.rosy; this.coat = d.coat; for (const n of this.sockets.keys()) this.sockets.get(n)!.userData.at = undefined
  }
  private tall?: number; private rosy = 0; /** @internal pixels it is tall, if it wants fur */ furry = 0; private coat = 0
  /** @internal */ _fur(herd: Herd, share: number) { herd.data[(this._row * WIDTH + SLOT.extra) * 4] = this.coat * share; herd.mesh.getMatrixAt(this._row, _m); herd.fur.wrap(this._row, this.grown.ids[this.furry > 330 ? 0 : 1], _m) }
  // ---- getting about ----
  /** Is it on the ground? */
  get grounded() { return this.walker?.grounded ?? true }
  /** Walks along a direction (length 0 to 1) until told otherwise. Call it on every step, or once with nothing to stop. It turns to where it is going. */
  move(dir?: { x: number; z: number } | null, run = false) {
    const x = dir?.x ?? 0, z = dir?.z ?? 0; if (Number.isNaN(x + z)) fail(`${this.label}.move() was given NaN.`, 'Pass a direction such as input.dir, or creature.dirTo(target).')
    if (!this.walker) { if (x || z) { const s = run ? this.run : this.speed; this.vel.x = x * s; this.vel.z = z * s; this.aim = yawOf(x, z) } else { this.vel.x = this.vel.z = 0 } return this }
    this.walker.move(x, z, run); if (x * x + z * z > 1e-4) this.aim = yawOf(x, z); return this
  }
  /** Turns to face a place while it moves another way. Pass nothing to look where it goes again. */
  facing: Place | null = null
  /** Jumps if it stands, or lands within a moment. */
  jump() { if (!this.alive || this.tumble > 0) return false; const ok = this.walker?.jump() ?? false; if (ok) this._pose.bump(3.4); return ok }
  /** Bursts forward, or along a direction. Cannot be hurt for the first moment. Returns false while it still recovers. */
  dash(dir?: { x: number; z: number } | null, o: { speed?: number; seconds?: number; rest?: number } = {}) {
    if (!this.alive || this.tired > 0 || !this.walker) return false
    const f = dir && dir.x * dir.x + dir.z * dir.z > 0.01 ? dir : { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; this.tired = o.rest ?? 0.55; this.safe = Math.max(this.safe, 0.18); this.yaw = yawOf(f.x, f.z); this.aim = this.yaw
    this.walker.dash(f.x, f.z, o.speed ?? this.run * 2.3, o.seconds ?? 0.2); this.play('dash', { fade: 0.03 }); this._pose.bump(2.5); this.emit('dash'); return true
  }
  push(v: Vector3) { super.push(v); if (this.walker && v.x * v.x + v.z * v.z > 1) this.walker.knock() }
  /** Sends it flying, tumbling head over heels until it has landed and got up again. */
  launch(v: { x: number; y: number; z: number }, seconds = 0.9) { this.vel.set(v.x, v.y, v.z); this.walker?.knock(seconds); if (this.walker) this.walker.grounded = false; this.tumble = seconds; const l = Math.hypot(v.x, v.z) || 1; this.spin.set(v.z / l * 9, 0, -v.x / l * 9); this.expression('dizzy', seconds + 0.6); return this }
  /** Goes limp and tumbles, then gets up. */
  ragdoll(seconds = 1.2) { return this.launch({ x: this.vel.x, y: Math.max(this.vel.y, 2.5), z: this.vel.z }, seconds) }
  /** Grows or shrinks to a new height in metres, for power-ups and curses. Its weight, reach and jump follow. */
  resize(tall: number, seconds = 0.35) {
    if (!(tall > 0.02 && tall < 200)) fail(`${this.label}.resize(${tall}) is not possible.`, 'Pass its new height in metres: creature.resize(3).')
    const w = this.walker, k = tall / this.height; this.grow = { from: this.unit, to: this.unit * k, t: 0, s: Math.max(0.02, seconds) }; this.tall = tall / this.scale.y; this.height = tall; this.r *= k; this.eye *= k; this._pose.bump(k > 1 ? 5 : -5)
    if (w) { const n = new Walker(this, { ...w.o, r: w.o.r * k, h: w.o.h * k, jump: w.o.jump * Math.sqrt(k), hover: w.o.hover * k, mass: w.o.mass! * k ** 2 }); n.want.copy(w.want); n.fast = w.fast; n.grounded = w.grounded; this.walker = n } return this
  }
  private grow?: { from: number; to: number; t: number; s: number }
  /** Lets a person play it. */
  obey(p: Player, camera?: CameraMode | CameraOptions | false) { this.player = p; p.entity = this; this.addTag('player'); if (camera !== false) { const o: CameraOptions = typeof camera === 'string' ? { mode: camera } : camera ?? {}; p.camera.follow(this, (o.mode ?? 'third') === 'third' ? { distance: 2.6 + this.height * 2.3, ...o } : o) } return this }

  // ---- doing things ----
  /** Every move it can play. */
  get moves(): string[] { return [...Object.keys(this.own ?? {}), 'attack', ...Object.keys(MOVES), ...Object.keys(ALIAS)] }
  /** The move it is making now, or nothing. */
  get acting(): string | undefined { const a = this.acts[this.acts.length - 1]; return a && !a.over ? a.play.move.name : undefined }
  /**
   * Plays a move: await creature.play('wave'). Resolves to true when it is over, false if something else took its place.
   * Walking, jumping, falling and standing happen by themselves; playing 'walk' or 'run' acts them out on the spot.
   */
  play(name: string, o: PlayOptions = {}): Promise<boolean> {
    check(o, 'PlayOptions', `${this.label}.play('${name}')`)
    if (name in MIMED && !this.own?.[name]) { this.stop(); this.mime = name === 'idle' ? null : MIMED[name]; return Promise.resolve(true) }
    const real = name === 'attack' && !this.own?.attack ? this.made.attack : ALIAS[name] && !this.own?.[name] && !(name in MOVES) ? ALIAS[name] : name, quad = this.made.look.plan === 'quadruped'; let mv: Move | undefined = findMove(real, quad, this.own)
    if (!mv) fail(`${this.label}.play('${name}'): there is no such move.`, `${suggest(name, this.moves)} Or add your own: g.creature(…, { moves: { ${name}: { dur: 0.6, c: { y: '0 0 .5 .3 1 0' } } } }).`)
    if (mv.both && mv.twin && (this.odd = !this.odd)) mv = mv.twin
    const upper = !!o.upper, fade = o.fade ?? (mv.loop ? 0.18 : 0.07); for (const a of [...this.acts]) if (a.play.upper === upper || !upper) this.end(a, false)
    const p: Playing = { move: mv, t: 0, speed: o.speed ?? 1, w: fade <= 0 ? 1 : 0, ending: false, upper, fade: Math.max(0.001, fade), loop: o.loop ?? mv.loop }, list = this._pose.plays; list.push(p); if (list.length > 8) list.shift() // one that is never drawn never fades
    return new Promise((r) => { this.acts.push({ play: p, t: 0, marks: [...o.at ?? []].sort((a, b) => a[0] - b[0]), next: 0, done: r, over: false }) })
  }
  /** Ends what it is doing: everything, or one move by name. */
  stop(name?: string) { this.mime = null; for (const a of [...this.acts]) if (!name || a.play.move.name === name || ALIAS[name] === a.play.move.name) this.end(a, false); return this }
  private end(a: Act, finished: boolean) { if (a.over) return; a.over = true; const i = this.acts.indexOf(a); if (i >= 0) this.acts.splice(i, 1); if (!finished || a.play.loop) a.play.ending = true; else if (!a.play.move.hold) { const l = this._pose.plays, k = l.indexOf(a.play); if (k >= 0) l.splice(k, 1) } if (!finished) a.play.fade = Math.min(a.play.fade, 0.12) || 0.12; this.g.clock.woke = true; a.done(finished) }
  /** Seconds into a move at which it strikes. */
  hitTime(name = 'attack') { const m = findMove(name === 'attack' ? this.made.attack : ALIAS[name] ?? name, this.made.look.plan === 'quadruped', this.own); return m && m.hit >= 0 ? m.hit * m.dur : 0 }
  /** Attacks what is in front of it: plays its attack and, at the moment it lands, hurts everything within reach that is not on its team. Resolves to what it hit. */
  async strike(o: StrikeOptions = {}): Promise<Entity[]> {
    check(o, 'StrikeOptions', `${this.label}.strike`); const hits: Entity[] = [], name = o.move ?? 'attack', speed = o.speed ?? 1, range = (o.range ?? 0.75 * this.height) + this.r, arc = Math.cos((o.arc ?? 2) / 2)
    const may = (e: Entity) => e !== this && e.alive && e.maxHp > 0 && !(o.tag && !e.is(o.tag)) && !(this.team && e.team === this.team) && Math.abs(e.pos.y - this.pos.y) < this.height + 0.6
    if (o.aim !== false) { let best: Entity | undefined, near = range * 1.7 + 0.5; for (const e of this.g.entities) if (may(e)) { const d = this.dist(e) - ((e as any).r ?? 0.4); if (d < near && (!this.player || Math.abs(angleTo(this.yaw, yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z))) < 1.9)) { near = d; best = e } } if (best) this.quarry = best }
    await this.play(name, { speed, at: [[this.hitTime(name) / speed, () => {
      this.quarry = undefined; if (!this.alive) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw)
      for (const e of [...this.g.entities]) if (may(e)) {
        const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1e-3, er = (e as any).r ?? 0.4; if (d - er > range || d > er + this.r && (dx * fx + dz * fz) / d < arc) continue
        if (e.hurt(o.power ?? 10, { from: this, push: o.push ?? 5, lift: o.lift, kind: o.kind, point: new Vector3(e.pos.x - dx / d * er, e.pos.y + Math.min(this.height, (e as any).height ?? 1) * 0.6, e.pos.z - dz / d * er) })) hits.push(e)
      }
      this.emit('strike', hits)
    }]] }); this.quarry = undefined; return hits
  }
  private quarry?: Entity; private glance = 0; private curious = false; private eyes = { x: 0, y: 0, z: 1 }
  /** Winds up: 0 is relaxed, 1 is ready to burst. It crouches and trembles. Let go with 0, then dash or strike. */
  charge(amount: number) { const a = clamp(amount); if (a > 0 && this.charging <= 0) this.play('charge'); else if (a <= 0 && this.charging > 0) this.stop('charge'); this.charging = a; return this }

  // ---- showing how it feels ----
  /** Looks at a place or an entity with head and eyes for as long as you like. Pass nothing to let it look about by itself. */
  lookAt(target?: Place | null) { this.gazeAt = target ?? null; if (target) toVec(target); return this }
  /** Puts a feeling on its face: 'happy', 'sad', 'angry', 'surprised', 'scared', 'sleepy', 'love', 'dizzy', 'smug', 'worried' …, for some seconds or until you change it. */
  expression(name: Expression, seconds?: number) {
    if (!(name in FACES)) fail(`${this.label}.expression('${name}'): there is no such expression.`, suggest(name, Object.keys(FACES))); this._pose.face = FACES[name] as Face; this._pose.faceName = name; this.mood++
    if (seconds) { const m = this.mood; this.g.after(seconds, () => { if (m === this.mood) this.expression('neutral') }) } return this
  }
  private mood = 0
  /** Shows a feeling with face and body: 'cheer', 'sad', 'angry', 'love', 'laugh', 'scared', 'surprised' …. */
  emote(name: string, seconds = 1.6) { const face = { cheer: 'joy', laugh: 'joy', dance: 'joy', wave: 'happy', clap: 'happy', cry: 'sad', roar: 'furious' }[name] ?? name; if (face in FACES) this.expression(face, seconds); else if (!this.moves.includes(name)) fail(`${this.label}.emote('${name}'): there is no such feeling.`, suggest(name, [...Object.keys(FACES), ...this.moves])); if (findMove(ALIAS[name] ?? name, false, this.own)) { this.play(name); const a = this.acts[this.acts.length - 1]; this.g.after(seconds, () => { if (this.acts.includes(a)) this.end(a, false) }) } return this }
  /** Moves its mouth for some seconds, as if talking. */
  talk(seconds = 1.5) { this._pose.talking = seconds; return this }
  /** Says something in a speech box (see docs: ui) and moves its mouth. */
  say(text: string, o?: any): Promise<any> { this.talk(clamp(text.length * 0.045, 0.6, 6)); const g = this.g as any; return g.say ? Promise.resolve(g.say(this, text, o)) : this.g.wait(clamp(text.length * 0.06, 1, 6)) }
  tint(c: Tint | null, amount = 1) { if (c === null) this.paintBy = 0; else { toColor(c, this.paint); this.paintBy = amount } return this }
  /** Changes its looks at any time: creature.restyle({ color: 'gold', hat: 'crown' }). */
  restyle(look: CreatureLookOptions) { check(look, 'CreatureLookOptions', `${this.label}.restyle`); this.look = { ...this.look, ...look, colors: { ...(look.color !== undefined ? {} : this.look.colors), ...look.colors }, sizes: { ...this.look.sizes, ...look.sizes } }; const attack = this.made.attack; this.become(resolve(this.look)); this.made.attack = attack; return this }

  // ---- things it carries ----
  /** A place on its body that follows every move: 'hat', 'right', 'left', 'back', 'face', 'neck', or a bone such as 'head'. Add three.js objects to it. */
  socket(name: string): Object3D {
    let o = this.sockets.get(name); if (!o) { const R = this.plant.rig; if (!R.sockets[name] && !R.name.includes(name)) fail(`${this.label}.socket('${name}'): it has no such place.`, suggest(name, [...Object.keys(R.sockets), ...R.name])); o = new Object3D(); o.name = name; this.sockets.set(name, o); this._ob.add(o) } return o
  }
  /** Puts on a hat: creature.wear('crown'). wear('crown', false) or wear('none') takes it off. */
  wear(hat: NonNullable<CreatureLookOptions['hat']>, on = true) { return this.restyle({ hat: on ? hat : 'none' }) }
  /** Puts a library model, an entity or a three.js object in its hand (or on another place). Pass nothing to let go. */
  hold(slot: 'right' | 'left' | 'back' | 'hat' | (string & {}), what?: string | Object3D | Entity | null, o: { scale?: number; rot?: [number, number, number]; pos?: [number, number, number] } = {}) {
    const s = this.socket(slot), old = s.userData.held as Entity | undefined; s.clear(); s.userData.held = undefined
    if (old?.alive) { old.parent = undefined; const i = this.children.indexOf(old); if (i >= 0) this.children.splice(i, 1); this.g.scene.add(old._ob); s.getWorldPosition(old.pos); old._snap() }
    if (!what) return this; const ob = typeof what === 'string' ? this.g.assets.model(what, `${this.label}.hold`).root.clone(true) : what instanceof Entity ? what.object : what
    if (what instanceof Entity) { what.parent = this; this.children.push(what); s.userData.held = what; what.body?.remove(); what.body = undefined }
    ob.position.fromArray(o.pos ?? [0, 0, 0]); ob.rotation.set(...o.rot ?? [0, 0, 0]); ob.scale.multiplyScalar(o.scale ?? 1); s.add(ob); return this
  }

  // ---- in the engine ----
  private flinch(i: Hurt) { this.flash = 0.13; this._pose.bump(-4.5); this._pose.flick(1.5); const a = this.acting; if (this.alive && this.hp > 0 && (!a || a === 'hit')) this.play(i.amount > this.maxHp * 0.34 ? 'hit_big' : 'hit') }
  _afterDeath() {
    this.addTag('corpse'); this.stop(); this.expression('dead'); this.play('die', { fade: 0.05 }); this.walker?.move(0, 0, false); for (const c of this.body?.colliders ?? []) c.setCollisionGroups(GROUPS.ghost)
    this.g.after(1.7, () => { this.play('vanish'); this.g.after(0.36, () => this.remove()) })
  }
  /** @internal one step of the rules */
  _move(dt: number) {
    const w = this.walker, plan = this.made.look.plan; this.tired = Math.max(0, this.tired - dt); if (this.flash > 0) this.flash -= dt; if (this.tumble > 0 && (this.tumble -= dt, w?.grounded && this.tumble < 0.5)) { this.tumble = 0; this.play('hit') }
    if (this.player && this.alive) this.steer(this.player)
    const G = this.grow; if (G) { G.t += dt; const u = Math.min(1, G.t / G.s); this.unit = G.from + (G.to - G.from) * EASES.back(u); if (u >= 1) { this.unit = G.to; this.grow = undefined } }
    // Hoppers cover ground only while they are in the air.
    const v0 = Math.hypot(this.vel.x, this.vel.z), hop = plan === 'hop', share = hop ? (this._phase < 0.3 ? 0.35 : 1.28) : 1; if (w) { const was = w.grounded; w.o.speed = this.speed; w.o.run = this.run; w.pace = this.charging > 0 ? 0.35 : 1; w.step(dt, share); if (!was && w.grounded) this._pose.bump(-Math.min(9, w.impact * 0.75)) } else this.pos.addScaledVector(this.vel, dt)
    const v = v0 / this.unit / this.scale.x, m = this.mime?.ahead ? Math.abs(this.mime.ahead) : 0, speed = m || (hop ? Math.max(v, (w?.want.length() ?? 0) * (w?.fast ? this.run : this.speed) / this.unit) : v), old = this._phase; this._pp = old
    if (speed > 0.12 && (this.grounded || w && (w.o.hover > 0 || w.swimming)) || hop && old > 0.02) { this._phase += cadence(speed, plan) * dt * Math.sign(this.mime?.ahead ?? 1); const p = this._phase; if (p >= 1 || p < 0) { this._phase = hop && speed <= 0.12 ? 0 : p - Math.floor(p); this._pp = this._phase - (p - old); if (this.grounded) this.emit('step', { run: speed > 2.6, foot: 0 }) } else if (old < 0.5 && p >= 0.5 && !hop && this.grounded) this.emit('step', { run: speed > 2.6, foot: 1 }) } else if (!hop && speed <= 0.12) this._pp = this._phase
    // Turn towards where it goes, or what it faces.
    if (this.alive && this.tumble <= 0) { const at = this.quarry ?? this.facing, want = at ? (toVec(at, _a), yawOf(_a.x - this.pos.x, _a.z - this.pos.z)) : (this.walker ? this.walker.want.lengthSq() > 1e-4 : this.vel.x * this.vel.x + this.vel.z * this.vel.z > 0.01) ? this.aim : null; if (want !== null) this.yaw = dampAngle(this.yaw, want, plan === 'crawl' ? 9 : 13, dt) }
    for (let i = this.acts.length - 1; i >= 0; i--) { const a = this.acts[i]; if (!a) continue; a.play.t = a.t += dt * a.play.speed; while (a.next < a.marks.length && a.marks[a.next][0] * a.play.speed <= a.t + 1e-6 && !a.over) { const f = a.marks[a.next++][1]; f() } if (!a.play.loop && a.t >= a.play.move.dur) this.end(a, true) }
    if (this._pose.talking > 0) this._pose.talking -= dt
  }
  private steer(p: Player) {
    const i = p.input, has = (n: string) => this.g.inputs.index.has(n); this.move(i.dir, has('sprint') ? i.down('sprint') : true)
    if (has('jump')) { if (i.pressed('jump')) this.jump(); if (i.released('jump')) this.walker?.ease() }
    if (has('dash') && i.pressed('dash')) this.dash(i.dir); if (has('attack') && i.pressed('attack') && (!this.acting || this.acting === 'hit')) this.strike(); if (has('heavy') && i.pressed('heavy') && !this.acting) this.strike({ move: 'heavy', power: 22, push: 9 })
  }
  /** @internal drawn once per frame */
  _show(dt: number, alpha: number, turn: number) {
    const herd = this.g.herd, ob = this._ob, P = this._pose, R = this.plant.rig; if (this.parent) ob.updateWorldMatrix(true, false); else ob.updateMatrix(); let seen = ob.visible; for (let x = ob.parent; seen && x && this.parent; x = x.parent) seen = x.visible
    _m.copy(this.parent ? ob.matrixWorld : ob.matrix); const views = this.g.render.rigs; let inView = false, px = 0
    if (seen) { _sphere.center.setFromMatrixPosition(_m); _sphere.center.y += this.height * 0.5; _sphere.radius = Math.max(this.height * 1.15, this.r * 2.6); for (let i = 0; i < views.length; i++) { const cam = views[i].three, d = Math.max(0.1, cam.position.distanceTo(_sphere.center)); px = Math.max(px, this.height / d / Math.tan(cam.fov * 0.00873) * 0.5 * this.g.render.height / (views.length > 2 ? 2 : 1)); if (d < this.height * 2 || frusta[i]?.intersectsSphere(_sphere)) inView = true } if (px < 2.5) seen = false }
    herd.place(this._row, _m, seen); if (!seen) return
    // Those out of sight or far away move less often.
    this.wait += dt; const pace = !inView ? 5 : px < 26 ? 3 : px < 60 ? 2 : 1; if (P.out && (turn + this._row) % pace) { this.put(herd, P, false); return } dt = Math.min(0.12, this.wait); this.wait = 0
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), u = this.unit * this.scale.x, d = this.drive, mi = this.mime, vx = this.vel.x / u, vz = this.vel.z / u, w = this.walker
    d.side = mi?.side ?? vx * c - vz * s; d.ahead = mi?.ahead ?? vx * s + vz * c; d.turn = dt > 0 ? clamp(angleTo(this.lastYaw, this.yaw) / dt, -8, 8) : 0; this.lastYaw = this.yaw; d.up = mi?.up ?? this.vel.y; d.grounded = mi?.grounded ?? (this.grounded || !w); d.run = mi?.run ?? clamp((Math.hypot(d.side, d.ahead) - 2.1) / 1.9); d.phase = this._pp + (this._phase - this._pp) * alpha; if (d.phase < 0) d.phase += 1
    const n = w?.normal; if (n && d.grounded && n.y > 0.4) { const nx = n.x * c - n.z * s, nz = n.x * s + n.z * c; d.sx = -nx / n.y; d.sz = -nz / n.y } else d.sx = d.sz = 0
    d.yaw = this.yaw; d.px = ob.position.x; d.py = ob.position.y; d.pz = ob.position.z; d.unit = u; d.jumped = this._jump; d.wet = w?.swimming ?? false
    // With nothing else to look at, it takes an interest in whoever comes near.
    if ((this.glance -= dt) < 0) { this.curious = !this.curious && fxRng.next() < 0.7; this.glance = 1.2 + fxRng.next() * 2.4 } const who = this.curious && !this.player ? this.g.player?.entity : undefined, look = this.gazeAt ?? (who && who !== this && who.alive && this.alive && who.pos.distanceTo(this.pos) < 3.5 + this.height * 2 ? who : null)
    if (look) { toVec(look, _a); if ((look as any).eye) _a.y += (look as any).eye; _a.sub(ob.position); _a.y -= this.eye; const e = this.eyes; e.x = _a.x * c - _a.z * s; e.y = _a.y; e.z = _a.x * s + _a.z * c; d.gaze = e } else d.gaze = null
    for (const a of this.acts) a.play.t = a.t + alpha * STEP * a.play.speed * (this.g.paused ? 0 : 1)
    P.update(dt, d); if (this.tumble > 0) { const r = P.root, a = (1 - this.tumble) * 9; _q.setFromAxisAngle(_a.set(this.spin.x * c - this.spin.z * s, 0, this.spin.x * s + this.spin.z * c).normalize(), a); r.qx = _q.x; r.qy = _q.y; r.qz = _q.z; r.qw = _q.w; const H = R.top * 0.5; _a.set(0, H, 0).applyQuaternion(_q); r.x = -_a.x; r.y = H - _a.y; r.z = -_a.z }
    const fl = this.flash > 0 ? 0.75 : 0; if (fl) herd.put(this._row, SLOT.tint, 1.4, 1.4, 1.4, fl); else herd.put(this._row, SLOT.tint, this.paint.r, this.paint.g, this.paint.b, this.paintBy); if (P.paint.blush > 0 || this.made.look.cheeks > 0) herd.data[(this._row * WIDTH + SLOT.cheekColor) * 4 + 3] = Math.min(0.9, this.rosy + P.paint.blush)
    const k = this.g.render.quality.view, l = this.level; this.level = px * k > (l ? 126 : 112) ? 0 : px * k > (l > 1 ? 46 : 39) ? 1 : 2; herd.level(this._row, this.grown, this.level); this.put(herd, P, true); this.furry = inView && this.made.look.material === 'fuzzy' ? px : 0
  }
  private put(herd: Herd, P: Pose, all: boolean) {
    const o = P.root, u = this.unit; if (all) P.send(herd.data, this._row); _r.compose(_p.set(o.x * u, o.y * u, o.z * u), _q.set(o.qx, o.qy, o.qz, o.qw), _s.set(o.sx * u, o.sy * u, o.sz * u)); herd.place(this._row, _m.multiply(_r), true)
    for (const [n, s] of this.sockets) {
      let a = s.userData.at as { bone: number; at: number[] } | undefined; const R = this.plant.rig; if (!a) a = s.userData.at = R.sockets[n] ?? { bone: R.name.indexOf(n), at: R.at[R.name.indexOf(n)] }; if (a!.bone < 0) continue; const b = a!.bone * 4, r = R.at[a!.bone], q = P.q, p = P.p
      _q.set(q[b], q[b + 1], q[b + 2], q[b + 3]); s.position.set(a!.at[0] - r[0], a!.at[1] - r[1], a!.at[2] - r[2]).applyQuaternion(_q); s.position.x += p[a!.bone * 3]; s.position.y += p[a!.bone * 3 + 1]; s.position.z += p[a!.bone * 3 + 2]; s.position.applyMatrix4(_r); s.quaternion.set(o.qx, o.qy, o.qz, o.qw).multiply(_q)
    }
  }
  /** @internal */ _dispose() { if (this._row >= 0) { this.g.herd.leave(this._row, this.grown); this._row = -1 } for (const a of this.acts) a.over = true; this.acts = [] }
  /** A still copy as a plain three.js mesh, in the pose and place it has now: for after-images, statues and trophies. */
  still(material?: MeshStandardMaterial | any): Mesh {
    if (!this._pose.out) this._pose.update(0.02, this.drive)
    const src = this.g.herd.shape(this.grown, 1), out = this._pose.out, pos = src.pos, n = pos.length / 3, P = new Float32Array(n * 3), C = new Float32Array(n * 3), o = this._pose.root; _r.compose(_p.set(o.x, o.y, o.z), _q.set(o.qx, o.qy, o.qz, o.qw), _s.set(o.sx, o.sy, o.sz)); const col = this.made.colors, list = [col.main, col.second, col.belly, col.accent, col.dark, col.horn, col.iris, col.white, col.pupil, col.hat, col.hat2, col.glow]
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = src.wei[i * 4 + k] / 255; if (!w) continue; const b = src.bone[i * 4 + k] * 12, a = pos[i * 3], c = pos[i * 3 + 1], d = pos[i * 3 + 2]; x += w * (out[b] * a + out[b + 1] * c + out[b + 2] * d + out[b + 3]); y += w * (out[b + 4] * a + out[b + 5] * c + out[b + 6] * d + out[b + 7]); z += w * (out[b + 8] * a + out[b + 9] * c + out[b + 10] * d + out[b + 11]) } _a.set(x, y, z).applyMatrix4(_r).multiplyScalar(this.unit).toArray(P, i * 3); const kind = src.part[i * 4], L = src.paint, cc = kind === 2 ? list[src.part[i * 4 + 1]] : kind === 1 ? col.pupil : L[i * 4 + 2] > 0 ? col.accent : L[i * 4 + 1] > 0 ? col.second : L[i * 4] > 0 ? col.belly : col.main; C[i * 3] = cc.r; C[i * 3 + 1] = cc.g; C[i * 3 + 2] = cc.b }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setAttribute('color', new Float32BufferAttribute(C, 3)); g.setIndex([...src.idx]); g.computeVertexNormals(); const m = new Mesh(g, material ?? new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); m.castShadow = true; m.position.copy(this._ob.position); m.quaternion.copy(this._ob.quaternion); m.scale.copy(this._ob.scale); return m
  }
}
const _c = new Color(), frusta: Frustum[] = []
/** Writes colours, materials and face into a creature's row. */
function dress(h: Herd, r: number, made: Resolved, plant: Plant, height: number) {
  const c = made.colors, l = made.look, f = plant.rig.face, [rough, sheen, fuzz] = MATERIALS[l.material] ?? MATERIALS.soft, eye = l.eyes, style = eye === 'big' || eye === 'slit' ? 1 : eye === 'glow' ? 2 : eye === 'led' ? 3 : 0, marked = !['plain', 'socks', 'eyes'].includes(l.pattern), soft = l.material === 'fuzzy' ? 0.05 : 0
  h.color(r, SLOT.main, c.main, soft); h.color(r, SLOT.second, c.second, marked && !l.extra.includes('cap') && l.spikes !== 'shell' ? SLOT.second : SLOT.main); h.color(r, SLOT.belly, c.belly, 0.8); h.color(r, SLOT.accent, c.accent, sheen); h.color(r, SLOT.dark, c.dark, rough); h.color(r, SLOT.horn, c.horn, l.material === 'metal' ? 0.35 : 0)
  h.color(r, SLOT.iris, c.iris, [0.8, 0.62, 0.8, 0.34][style]); h.color(r, SLOT.white, c.white, 0.34); h.color(r, SLOT.pupil, c.pupil, eye === 'slit' ? 0.34 : 1); h.color(r, SLOT.hat, c.hat, style); h.color(r, SLOT.hat2, c.hat2, 1); h.color(r, SLOT.glow, c.glow, 1.4)
  const skin = c[f.under], dim = skin.r * 0.3 + skin.g * 0.6 + skin.b * 0.1 < 0.06; h.color(r, SLOT.lid, _c.copy(skin).multiplyScalar(0.93), 1); h.color(r, SLOT.lash, dim ? _c.copy(skin).lerp(c.main, 0.8) : c.pupil)
  const [rosy, much] = blush(skin), cheeks = l.cheeks * 1.1 * much; h.color(r, SLOT.cheekColor, rosy, Math.min(0.9, cheeks)); h.color(r, SLOT.inner, l.snout === 'jaws' ? _c.set('#c8323c') : c.accent, 0); h.put(r, SLOT.tint, 0, 0, 0, 0); h.put(r, SLOT.mouth, ...f.mouth); h.put(r, SLOT.jaw, 0, 1, { none: 0, flat: 1, fangs: 2, sharp: 3 }[l.teeth] ?? 0, 0); h.put(r, SLOT.cheek, ...f.cheek)
  h.put(r, SLOT.skin, l.material === 'stone' ? 1 : 0, l.material === 'slimy' ? 1 : l.material === 'glow' ? 0.45 : 0, 0, fuzz); h.put(r, SLOT.size, plant.rig.top, 0, 0, height); h.put(r, SLOT.extra, 0, ...f.eyes)
  return { rosy: cheeks, coat: fuzz * 0.0185 * (l.sizes.fur ?? 1) }
}
const grownFor = (g: Game, m: Resolved) => { const key = JSON.stringify(m.look), q = g.render.quality.name; let p = plants.get(key); if (!p) plants.set(key, p = grow(m.look)); const plant = p; return { plant, grown: g.herd.form(`${key}/${q}`, () => (DETAIL[q] ?? DETAIL.high).map((h, i) => mesh(plant.shape, h, i))) } }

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
const pictures = new Map<string, string>()
/** Takes a creature's picture with the game's own light. It is only a picture: nothing is added to the world. */
function portrait(g: Game, of: Creature | CreatureKind | CreatureLookOptions, o: PortraitOptions): string {
  const { size = 256, view = 'face', background, expression = 'happy', move, turn = 0.42, ...look } = o, m = of instanceof Creature ? of.made : resolve(of, look), key = JSON.stringify([m.look, m.colors, size, view, String(background), expression, move, turn, g.render.lookName]); const had = pictures.get(key); if (had) return had
  if (!(expression in FACES)) fail(`g.portrait(): there is no expression '${expression}'.`, suggest(expression, Object.keys(FACES)))
  const h = g.herd, { plant, grown } = grownFor(g, m), R = plant.rig, row = h.join(grown), r = g.render, gl = r.gl, scene = g.scene, { coat } = dress(h, row, m, plant, 1), pose = new Pose(R, m.look), mv = move ? findMove(ALIAS[move] ?? move, m.look.plan === 'quadruped') : undefined
  pose.face = FACES[expression]; if (mv) pose.plays.push({ move: mv, t: mv.dur * (mv.hit > 0 ? mv.hit : 0.42), speed: 1, w: 1, ending: false, upper: false, fade: 1, loop: false }); pose.still = true
  const drive: Drive = { side: 0, ahead: 0, turn: 0, up: 0, grounded: true, phase: 0, run: 0, sx: 0, sz: 0, yaw: 0, px: 0, py: 0, pz: 0, unit: 1, jumped: true, wet: false, gaze: { x: Math.sin(-turn) * 4, y: 0.1, z: Math.cos(turn) * 4 } }; for (let i = 0; i < 40; i++) { pose.update(1 / 30, drive); drive.jumped = false } pose.send(h.data, row)
  // Everything else steps aside for a moment.
  const info = (h.mesh as any)._instanceInfo as { visible: boolean }[], seen = info.map((x) => x.visible), kids = scene.children.map((x) => x.visible), Q = pose.root, far = -900; scene.children.forEach((x) => { x.visible = (x as any).isLight || x === h.mesh || x === h.fur }); r.pipeline.late.visible = false; info.forEach((x) => { x.visible = false })
  _m.compose(_p.set(Q.x, far + Q.y, Q.z), _q.set(Q.qx, Q.qy, Q.qz, Q.qw), _s.set(Q.sx, Q.sy, Q.sz)); h.place(row, _m, true); h.level(row, grown, 0); h.fur.begin(); if (coat && r.quality.msaa >= 4 && !r.pipeline.post.ink) { h.data[(row * WIDTH + SLOT.extra) * 4] = coat; h.fur.wrap(row, grown.ids[0], _m) } h.fur.end(); h.mesh.visible = true; h.upload()
  const back = new Mesh(new SphereGeometry(30, 16, 8), new MeshBasicMaterial({ side: BackSide, color: background !== undefined ? toColor(background, new Color()) : shift(m.colors.main, 0.1, 0.55, 0.5).lerp(new Color('#ffffff'), 0.25), fog: false })); back.position.y = far; back.castShadow = false; scene.add(back)
  const face = view === 'face' && m.look.plan !== 'swim', mid = face ? (R.face.mid[1] + (m.look.head === 'none' ? 0.02 : 0)) : R.top * 0.5, tall = face ? (m.look.head === 'none' ? R.top * 1.12 : R.top - R.face.mid[1]) * (m.look.head === 'none' ? 1 : 3.1) : R.top * 1.35, cam = new PerspectiveCamera(22, 1, 0.1, 100), away = Math.max(tall, face ? 0 : R.wide * 3) / 2 / Math.tan(0.192), z = face ? R.face.mid[2] : 0
  cam.position.set(Math.sin(-turn) * away, far + mid + tall * 0.12, z + Math.cos(turn) * away); cam.lookAt(0, far + mid, z); cam.updateMatrixWorld()
  const post = r.pipeline.post, keep = { auto: post.auto, dof: post.dof, rays: post.rays, vignette: post.vignette, flash: post.flash, rush: post.rush, grain: post.grain }, fog = GLOBALS.gFog.value.x, out = new WebGLRenderTarget(size, size, { depthBuffer: false }), bytes = new Uint8Array(size * size * 4), side = size / gl.getPixelRatio(), sun = r.sun.position.clone(), power = r.sun.intensity; Object.assign(post, { auto: 0, dof: 0, rays: 0, vignette: 0.08, flash: [0, 0, 0, 0], rush: 0, grain: 0 }); GLOBALS.gFog.value.x = 0
  r.sun.position.set(-0.55, 0.75, 0.75); r.sun.intensity = Math.max(1.4, Math.min(3, power)); GLOBALS.gSunDir.value.copy(r.sun.position).normalize()
  try { r.pipeline.render(scene, { camera: cam, x: 0, y: 0, w: side, h: side }, 0.016, 0, out); gl.readRenderTargetPixels(out, 0, 0, size, size, bytes) }
  finally { gl.setRenderTarget(null); r.pipeline.late.visible = true; Object.assign(post, keep); GLOBALS.gFog.value.x = fog; r.sun.position.copy(sun); r.sun.intensity = power; GLOBALS.gSunDir.value.copy(sun).normalize(); r.pipeline.cut(); scene.remove(back); back.geometry.dispose(); (back.material as MeshBasicMaterial).dispose(); out.dispose(); scene.children.forEach((x, i) => { x.visible = kids[i] }); info.forEach((x, i) => { x.visible = seen[i] ?? false }); h.leave(row, grown); h.fur.begin(); h.fur.end() }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const g2 = canvas.getContext('2d')!, img = g2.createImageData(size, size); for (let y = 0; y < size; y++) img.data.set(bytes.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; g2.putImageData(img, 0, 0)
  const url = canvas.toDataURL('image/webp', 0.92); pictures.set(key, url); return url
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
  install(g) { g.herd = new Herd(g); g.creature = (spec, o = {}) => {
    if (typeof spec === 'string') { if (!(spec in KINDS)) unknown(spec) } else if (spec && typeof spec === 'object') check(spec, 'CreatureLookOptions', 'g.creature'); else fail('g.creature() needs a kind or a description first.', "Example: g.creature('panda', { pos: [0, 3] }).")
    check(o, 'CreatureOptions', typeof spec === 'string' ? `g.creature('${spec}')` : 'g.creature'); return new Creature(g, spec, o)
  }; g.portrait = (of, o = {}) => { if (typeof of === 'string' && !(of in KINDS)) unknown(of); check(o, 'PortraitOptions', 'g.portrait'); return portrait(g, of, o) } },
  sceneStart(g) { g.scene.add(g.herd.mesh, g.herd.fur) },
  /** Creatures give way to each other. */
  postTick(g) {
    const l = crowd; l.length = 0; for (const e of g.entities) if (e instanceof Creature && e.alive && e.walker && !e.walker.o.ball) l.push(e)
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, r = a.r + b.r; if (dx > r || dx < -r || dz > r || dz < -r) continue; const d2 = dx * dx + dz * dz; if (d2 >= r * r || Math.abs(a.pos.y - b.pos.y) > (a.height + b.height) / 2) continue; const d = Math.sqrt(d2) || 0.01, ma = a.walker!.o.mass!, mb = b.walker!.o.mass!, k = (r - d) * 0.35 / d, s = ma / (ma + mb); a.pos.x -= dx * k * (1 - s); a.pos.z -= dz * k * (1 - s); b.pos.x += dx * k * s; b.pos.z += dz * k * s }
  },
  frame(g, dt, alpha) {
    const rigs = g.render.rigs; frusta.length = rigs.length; rigs.forEach((r, i) => { r.three.updateMatrixWorld(); (frusta[i] ??= new Frustum()).setFromProjectionMatrix(_m.multiplyMatrices(r.three.projectionMatrix, r.three.matrixWorldInverse)) })
    const turn = ++count; let any = false; for (const e of g.entities) if (e instanceof Creature) { e.furry = 0; e._show(g.paused ? 0 : dt * g.speed, alpha, turn); any = true; if (e.furry > 105) coats.push(e) } g.herd.mesh.visible = any; if (any) g.herd.upload()
    // Real fur for the nearest few, where the device can afford it.
    const f = g.herd.fur, post = g.render.pipeline.post; f.begin(); if (g.render.quality.msaa >= 4 && !post.ink && !post.pixel) { coats.sort((a, b) => b.furry - a.furry); const from = Math.max(105, coats[f.most]?.furry ?? 0); for (const e of coats) if (e.furry > from) e._fur(g.herd, smooth(from, from * 1.4, e.furry)) } f.end(); coats.length = 0
  },
}
let count = 0; const coats: Creature[] = [], crowd: Creature[] = []
