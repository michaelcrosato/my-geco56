// Anything can be a hero: a model of one's own, a prop, a box. It gets legs of the same kind as characters and creatures, their moves
// and their events, and looks alive by itself.
import { Box3, Mesh, Object3D, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { shows, standing, type Entity, type EntityOptions, type Hurt } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, toSpeed, type Place } from '../core/math'
import { STEP } from '../core/time'
import type { CameraMode, CameraOptions } from '../render/camera'
import type { Player } from '../input/input'
import { Prop } from '../world/props'
import { underfoot } from '../world/underfoot'
import { Character } from './character'
import { Walker, waysOf } from './creature-walk'
import { Lively } from './lively'
import { hiddenTwins, showHidden } from './merge'
import { Veil } from './veil'
import { Round } from './motion/join'
import { Runner } from './motion/runner'
import type { SkillsToday } from './motion/skills-today'
import { gearOf, letsGo, ruled, Skills, type HeroOptions } from './skills'
import { cargoOf, loadsOf, makeCarry, stepLoads, type CarryOptions } from './carry'
import { makeBar, makeBars, makeLadder, makePole, makeRail, makeUpdraft, Rope, showGlider, showWheel, type BarOptions, type BarsOptions, type LadderOptions, type PoleOptions, type RailOptions, type RopeOptions, type UpdraftOptions } from './gear'
import { clearDrops, dropShadows } from './drop'
import { makeRun, runsOf, type Run, type RunOptions } from './run'
export { Rope } from './gear'
export { Run, clockText } from './run'
export { Skills } from './skills'
export type { CarryOptions } from './carry'
export type { BarOptions, BarsOptions, LadderOptions, PoleOptions, RailOptions, RopeOptions, UpdraftOptions } from './gear'
export type { RunOptions, RunResult } from './run'
export type { Doing, HeroOptions, Skill, SkillsOptions } from './skills'

const _s = new Vector3()

/** A model with legs of its own: what put({ control: true }) gives back. */
export class Hero extends Prop {
  override actor = true
  /** Metres from its feet to its top, and from its middle to its side. */ readonly height: number; readonly radius: number
  /** Running speed. */ speed: number; walkSpeed: number; sprintSpeed: number
  /** Metres it jumps, and how often before it must land. */ jumpHeight: number; jumps: number
  /** Multiplies its speed. */ pace = 1
  /** Seconds it cannot walk. */ rooted = 0
  strafe: boolean; turnRate: number; crouching = false; sprinting = false
  /** Who steers it. */ player?: Player
  /** Set false to stop the engine from steering it by the player's controls. */ steers = true
  /** Its moves of platform games: hero.skills.glide = true. */ readonly skills: Skills
  /** How hard it is to push aside. A grown person is 1. */ weight: number
  /** How much it squashes, stretches, leans and bobs by itself: 1 is normal, 0 leaves all of that to you. */ lively = 1
  /** @internal */ readonly wish = new Vector3(); readonly _reach = 1; readonly walker: Walker; readonly model: Object3D
  private run = true; private pivot = new Object3D(); private life2: Lively; /** What is left in the picture of a turn that the rules made at once. */ private readonly round = new Round(); private drawn = 0; private stepped = 0; private twins?: Mesh[]; private veil = new Veil(this); private gone = 0

  constructor(g: Game, o: EntityOptions & HeroOptions & { name?: string }, real: () => Object3D, where: string) {
    const model = real(); super(g, standing({ ...o, tag: o.tag }), 'hero', () => [], () => new Object3D())
    this.model = model; this.pivot.add(model); this._ob.add(this.pivot); model.traverse((x) => { const m = x as Mesh; if (m.isMesh) { m.castShadow = m.castShadow !== false; m.receiveShadow = true; m.frustumCulled = false } })
    const box = new Box3().setFromObject(model), size = box.getSize(new Vector3()); if (!(size.y > 0.02)) fail(`${where}: the model is only ${size.y.toFixed(3)} metres tall.`, 'A hero needs a height: make it 0.5 to 2 metres tall.')
    model.position.y -= box.min.y; this.height = size.y * this.scale.y; this.radius = o.radius ?? clamp(Math.min(size.x, size.z) * 0.42 * this.scale.x, 0.12, Math.max(0.2, this.height * 0.5)); if (this._rests) { this.pos = [this.pos.x, this.pos.z]; this._snap() } g.materials.own(this._ob)
    this.speed = o.speed ?? 5.5; this.walkSpeed = o.walk ?? Math.min(2, this.speed * 0.45); this.sprintSpeed = o.sprint ?? this.speed * 1.5; this.jumpHeight = o.jump ?? 1.5; this.jumps = o.jumps ?? 1; this.turnRate = o.turn ?? 14; this.strafe = !!o.strafe
    const kg = clamp(40 * this.height * this.radius * 4, 4, 900); this.weight = kg / 70; this.walker = new Walker(this, { radius: this.radius, height: Math.max(this.radius * 2.02, this.height), hover: 0, ball: false, mass: Math.max(60, kg), step: o.step ?? Math.min(0.42, this.height * 0.3) })
    this.skills = new Skills(this, o, where); this.life2 = new Lively(this.pivot, model, this.height / this.scale.y); this.on('hurt', () => this.life2.bump(-4)); this.on('jump', (how) => { if (how === 'air') this.skills.flips++ }); this.on('spring', shows(() => this.life2.bump(4)))
    if (ruled(g)) {
      this.runner = new Runner(this, waysOf(this, {
        want: (top) => { this.walker.want.copy(this.wish).multiplyScalar(top) }, eases: (asked) => !asked && !this.walker.held, leapt: () => this.sound('jump', 0.45), landed: (hard) => this.landed(hard), trod: (print) => this.trod(this.pacing, print),
        roll: () => this.tumbles(), rolls: () => { this.skills.flips++; this.sound('whoosh', 0.4) },
      }), o.handling); this.walker.left = (how) => this.runner!.flies(how)
    }
    if (o.control) this.steered(o.control === true ? g.player : o.control, o.camera)
  }
  /** @internal Its rules (motion/runner.ts). */ readonly runner?: Runner
  // By the names of the moves (motion/law.ts), as people have it. Hidden from the docs until these rules are everybody's.
  /** @internal Makes a move: true if it ran to its end. */ do(move: string, at?: Entity): Promise<boolean> { return this.runner?.do(move, at) ?? Promise.resolve(false) }
  /** @internal Why a move does not begin now, '' if it would. */ why(move: string) { return this.runner?.why(move) ?? 'these rules know no moves by name' }
  /** @internal Is it in that move, or was it within so many seconds? */ did(move: string, seconds = 0) { return this.runner?.did(move, seconds) ?? false }
  /** @internal The move it makes now. */ get motion(): { name: string; beat: string; t: number } | undefined { return this.runner?.motion }
  /** Its own three.js object. */ get object(): Object3D { return this._ob }
  /** Lets a player steer it, and points their camera at it. Whom they steered before stands still. */
  possess(p: Player, camera?: CameraMode | CameraOptions | false) { letsGo(p, this); return this.steered(p, camera) }
  private steered(p: Player, camera?: CameraMode | CameraOptions | false) {
    this.player = p; p.entity = this; this.addTag('player'); if (camera !== false) { const o: CameraOptions = typeof camera === 'string' ? { mode: camera } : camera ?? {}; p.camera.follow(this, (o.mode ?? 'third') === 'third' ? { distance: 2.6 + this.height * 1.7, ...o } : o); if (o.mode === 'first') { this.strafe = true; this.visible = false } } return this
  }
  /** What keeps it out of walls and on the ground. */ get mover() { return this.walker.mover }
  get grounded() { return this.walker.mover.grounded }
  get swimming() { return this.walker.swimming }
  /** Flat speed in metres per second. */ get pacing() { return Math.hypot(this.vel.x, this.vel.z) }
  /** Whom or what it carries just now: a friend on its back, a crate. hero.carries === friend; friend.carriedBy === hero. */ get carries(): Entity | undefined { return cargoOf(this) }
  /** What it is doing: 'stand', 'walk', 'run', 'jump', 'fall', 'dash', 'wall', 'hang', 'climb', 'glide' …. Animate your model by it. */ get doing() { return this.skills.doing }
  /** Middle of the body, for aiming and effects. */ get center() { const p = this.parent ? this.place : this.pos; return new Vector3(p.x, p.y + this.height * 0.5, p.z) }
  /** Where the eyes are. */ get eyes() { const p = this.parent ? this.place : this.pos; return new Vector3(p.x, p.y + this.eye, p.z) }
  get eye() { return this.height * 0.85 }
  /** Where it aims: along the view in first and third person, else ahead. */
  get aim() { return this.player && !this.player.bot && this.player.input.sight || this.forward }
  /** Runs in a direction, or stops with nothing. Call it on every step, or once; length 0..1 sets how fast, false walks. */
  move(dir?: { x: number; z: number } | null, run = true) { const x = dir?.x ?? 0, z = dir?.z ?? 0; if (Number.isNaN(x + z)) fail(`${this.label}.move() was given NaN.`, 'Pass a direction such as input.dir, or e.dirTo(target).'); this.wish.set(x, 0, z); if (this.wish.lengthSq() > 1) this.wish.normalize(); this.run = run; if (this.runner) this.runner.b.runs = run; return this }
  /** Jumps if it stands, or as soon as it lands within a moment. In the air it uses up a further jump. */
  jump() { return this.alive && this.walker.jump() }
  /** Leaps up at once, this many metres high. */
  jumpUp(height = this.jumpHeight, how = 'ground') { return this.alive && this.walker.leap(height, how) }
  /** @internal */ _level(x: number, z: number) { return this._swims(x, z, this.height, 0.66) }
  /** Dashes the way it goes. Returns false while it still recovers. */
  dash() { return this.skills.dash() }
  /** @internal */ _fresh() { this.walker.fresh(); this.runner?.fresh() }
  push(way: Vector3 | [number, number, number]) { const v = toSpeed(way, `${this.label}.push`, new Vector3()); super.push(v); if (v.x * v.x + v.z * v.z > 1) this.walker.knock(); if (v.y > 1) { this.mover.free = Math.max(this.mover.free, 0.1); this.mover.grounded = false } }
  /** Squashes it (below 0) or stretches it for a moment, like rubber: 3 is a hop, -6 a hard landing. */
  bump(v: number) { this.life2.bump(v); return this }

  private steer(p: Player) {
    const i = p.input, has = (n: string) => this.g.inputs.index.has(n), w = this.walker; if (this.strafe) this.yaw = i.yaw; this.wish.copy(i.dir); this.crouching = has('crouch') && i.down('crouch')
    const own = (this.skills as SkillsToday).read(p); this.run = this.wish.length() > 0.55; this.sprinting = has('sprint') && i.down('sprint') && this.run && !this.crouching; if (own || this.rooted > 0) return
    if (has('jump')) { w.held = i.down('jump'); w.boost = (this.skills as SkillsToday).spring; if (i.pressed('jump', 0.13)) { if (this.jump()) this.sound('jump', 0.45) } else if (w.held === false) w.ease() }
    if (has('roll') && i.pressed('roll', 0.15) && this.grounded) this.tumbles()
  }
  private tumbles() { this.skills.flips++; const d = this.wish.lengthSq() > 0.05 ? this.wish : this.forward, l = Math.hypot(d.x, d.z) || 1; this.walker.dash(d.x / l, d.z / l, Math.max(7.5, this.speed * 1.45), 0.42, 1.1); this.rooted = 0.42; this.safe = Math.max(this.safe, 0.35); this.sound('whoosh', 0.4); this.emit('dash') }
  private sound(name: string, volume: number) { this.g.sfx?.(name, { at: this, volume, pitch: clamp(1.25 / Math.sqrt(this.height), 0.7, 1.6) }) }
  /** @internal one step of the rules */
  _move(dt: number) {
    if (this.parent) return; const w = this.walker; this.rooted = Math.max(0, this.rooted - dt); if (this.runner) { this.runner.step(); return } if (this.player && this.steers && this.alive) this.steer(this.player); if (!this.alive) this.wish.set(0, 0, 0)
    if ((this as any)._route && this.alive) { w.mover.grounded = true; return }
    if ((this.skills as SkillsToday).step(dt)) return
    const still = this.rooted > 0, top = (this.crouching ? this.walkSpeed * 0.85 : this.sprinting ? this.sprintSpeed : this.run ? this.speed : this.walkSpeed) * this.pace * this._slow; w.top = Math.max(this.speed, top); w.want.copy(this.wish).multiplyScalar(still ? 0 : top); const wish = this.wish.lengthSq(), hard = w.step(dt)
    this.landed(hard)
    if (!this.strafe && !still && wish > 0.01) this.skills.turn(this.wish.x, this.wish.z, dt, this.turnRate)
    const s = this.pacing; if (this.grounded && s > 1) { this.stepped += s * dt; if (this.stepped > clamp(1 + s * 0.16, 1.1, 2.4) * Math.sqrt(this.height / 1.6)) { this.stepped = 0; this.trod(s) } }
  }
  private landed(hard: number) { if (hard <= 2.2) return; this.emit('land', hard); this.sound('land', clamp(hard / 18, 0.15, 0.8)); if (hard > 9) this.g.fx?.('land', this.pos, { scale: clamp(hard / 14, 0.5, 1.5) * this.height }) }
  /** A foot comes down. */ private trod(s: number, print?: unknown) { const g = this.g, on = underfoot(g, this.pos, this.mover.ground); this.emit('step', on, this, print); if (this.player) { this.sound('footstep_' + on, 0.3); if (s > 4) g.fx?.('step', this.pos, { amount: 0.6, scale: this.height * 0.7 }) } }
  /** @internal */ _place(alpha: number) {
    super._place(alpha); const M = this.walker?.mover; if (!M || !this.life2) return; if (!this.parent) this._ob.position.y += M.lift; const now = this.g.time + alpha * STEP, dt = clamp(now - this.drawn, 0, 0.1); this.drawn = now; if (this.runner) this.round.lay(this, this.runner.spun, this.height / 1.8, dt)
    if (this.lively > 0 && this.alive) { this.life2.update(dt, { vx: this.vel.x, vy: this.vel.y, vz: this.vel.z, yaw: this.yaw + this.round.off, grounded: M.grounded, doing: this.doing, move: this.motion?.name, top: this.speed, tilt: this.skills.tilt, rate: this.skills.rate, flips: this.skills.flips, swing: this.skills.state === 'swing' ? this.leans() : undefined }); if (this.lively !== 1) { const p = this.pivot, k = this.lively; p.scale.lerp(_s.set(1, 1, 1), 1 - k); p.rotation.x *= k; p.rotation.z *= k; p.position.y *= k } }
    else if (!this.alive) { this.gone = Math.min(1, this.gone + dt * 5); this.pivot.scale.set(1 + this.gone * 0.5, Math.max(0.04, 1 - this.gone), 1 + this.gone * 0.5) }
    const k = this.player ? this.veil.update(dt) : 0; if (k && !this.twins) this.twins = hiddenTwins(this.model); if (this.twins) showHidden(this.twins, k, this.veil.color)
  }
  /** How it leans with the rope it swings on. */
  private leans() { const u = this.skills._up(_s), s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { x: Math.asin(clamp(u.x * s + u.z * c, -1, 1)), z: -Math.asin(clamp(u.x * c - u.z * s, -1, 1)) } }
  /** @internal */ _afterHurt(info: Hurt) { this.g.flashEntity?.(this, info) }
  /** @internal */ _afterDeath() { this.addTag('corpse'); this.skills.stop(); this.wish.set(0, 0, 0); this.gone = 0; for (const c of this.body?.colliders ?? []) c.setEnabled(false); this.g.fx?.('puff', this.center, { scale: this.height }); const nth = this.deaths; this.g.after(4, () => { if (!this.alive && this.deaths === nth && !this.data.$stays) this.remove() }) }
  /** Brings it back to life. */
  revive(hp = this.maxHp) { this.removeTag('corpse'); this.alive = true; this.hp = hp; this.rooted = 0; this.gone = 0; this.vel.set(0, 0, 0); this.life2.bump(5); for (const c of this.body?.colliders ?? []) c.setEnabled(true); return this }
}

declare module '../game' {
  interface Game {
    /** A ladder. Whoever is steered by a player climbs it by walking up to it, or with up in a side-scroller. */
    ladder(o: LadderOptions): Entity
    /** A rope to swing on: jump at it, push with the swing, jump off. */
    rope(o: RopeOptions): Rope
    /** An upright pole: jump at it, climb, go round it, slide down, stand on its top. */
    pole(o: PoleOptions): Entity
    /** A ladder overhead, from one end to the other: jump up to it and go along it hand over hand. */
    bars(from: Place, to: Place, o?: BarsOptions): Entity
    /** One bar to swing round: jump at it, push with the swing, and jump off at the right moment. */
    bar(o: BarOptions): Entity
    /** A rail to grind along, or with hang a line to slide down on. Land on it, and jump off at any time. */
    rail(points: Place[], o?: RailOptions): Entity
    /** Rising air that lifts gliders. */
    updraft(o: UpdraftOptions): Entity
    /** Makes a loose thing one that can be lifted with interact, carried and thrown: interact again throws it, or puts it down with throw: 0, and crouch always puts it down. */
    carry(e: Entity, o?: CarryOptions): void
    /** A clock with split times that keeps the best run and shows its ghost: const run = g.run(hero, { name: 'meadow' }), run.split('Bridge'), run.finish(). */
    run(who: Entity, o?: RunOptions): Run
  }
}
export const heroPlugin: Plugin = {
  name: 'hero', order: 6,
  install(g) {
    g._hero = (o, real, where) => { const size = o.tall ? new Box3().setFromObject(real()).getSize(new Vector3()).y : 0; return g._make(() => new Hero(g, size ? { ...o, scale: o.tall! / size } : o, real, where)) }
    g.ladder = (o) => makeLadder(g, check(o, 'LadderOptions', 'g.ladder')); g.rope = (o) => { check(o, 'RopeOptions', 'g.rope'); const h = o.h ?? 5, r = new Rope(g, o, h); gearOf(g).climb.push({ e: r, kind: 'rope', h, out: new Vector3(0, 0, 1), w: 0.2, swing: r.swing, line: r.line, at: (s, out) => r.at(s, out) }); return r }
    g.pole = (o) => makePole(g, check(o, 'PoleOptions', 'g.pole')); g.bars = (from, to, o = {}) => makeBars(g, from, to, check(o, 'BarsOptions', 'g.bars')); g.bar = (o) => makeBar(g, check(o, 'BarOptions', 'g.bar'))
    g.rail = (points, o = {}) => makeRail(g, points, check(o, 'RailOptions', 'g.rail')); g.updraft = (o) => makeUpdraft(g, check(o, 'UpdraftOptions', 'g.updraft')); g.carry = (e, o = {}) => makeCarry(g, e, check(o, 'CarryOptions', 'g.carry')); g.run = (who, o = {}) => makeRun(g, who, check(o, 'RunOptions', 'g.run'))
  },
  sceneStart(g) { clearDrops(g); const x = gearOf(g); x.climb.length = x.rails.length = x.bars.length = x.woods.length = 0; loadsOf(g).length = runsOf(g).length = 0 },
  postTick(g, dt) { if (loadsOf(g).length) stepLoads(g, dt); for (const r of runsOf(g)) r.tick(dt) },
  frame(g, dt) { if (!g.paused) dropShadows(g); for (const p of g.players) if (p.entity && (p.entity as any).skills?.glide && (p.entity instanceof Character || (p.entity as Hero).skills.glider && p.entity instanceof Hero)) showGlider(g, p.entity, g.paused ? 0 : dt); for (const p of g.players) if (p.entity instanceof Character) showWheel(g, p.entity); for (const r of runsOf(g)) r.frame(g.paused ? 0 : dt) },
}
