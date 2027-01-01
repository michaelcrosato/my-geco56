// Something the game's own code moves: a sledge, a glider, a marble, a ship with rules of its own. The game writes its speed or its place on every step, and the
// engine does the rest: walls stop it, the camera follows, the computer can steer it, and signs, sounds, races, ghosts, replays and online play know it.
import { Box3, Euler, Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity, standing, type EntityOptions } from '../core/entity'
import { check, fail, guard, warn } from '../core/errors'
import { clamp, damp, smooth, toVec, wrapAngle, yawOf, type Place } from '../core/math'
import { STEP } from '../core/time'
import { FRAME_BYTES, Input, type InputSetOptions, type Player } from '../input/input'
import { Body } from '../physics/physics'
import { Sculpture } from '../render/sculpt'
import { KINDS } from '../char/creature-kinds'
import type { CameraMode, CameraOptions, CameraRig } from '../render/camera'
import { GLOBALS } from '../gpu/globals'
import type { Engine, EngineKind } from '../audio/engines'
import type { TrackNear } from '../world/track'
import { figure, lives, type Figure } from './figure'
import { seatOf } from './person'
import { letGo, soilAt, type Vehicle } from './vehicle'

/** What a frame function sees: the actor itself, or its ghost with what was written down. */
export interface Shown {
  pos: Vector3; vel: Vector3; quat: Quaternion; yaw: number; pitch: number; roll: number
  /** Metres per second straight ahead. */ speed: number
  /** Its own numbers. */ n: Record<string, number>
  /** A part of its model by name. */ part(name: string): Object3D
}
export interface ActorOptions extends EntityOptions {
  /** Its rules, on every step: (dt, input, me) => { … }. Write me.vel and it is moved, or move me.pos yourself; me.yaw, me.pitch and me.roll turn it. input holds the buttons of whoever steers: a person, the computer, somebody online. */
  step?: (dt: number, input: Input, me: Actor) => void
  /** How it looks, once a picture: (dt, me) => { me.part('ski').rotation.y = me.n.steer }. Ghosts and replays run it too, so read only me.n, me.vel, me.speed and the way it is turned. */
  frame?: (dt: number, me: Shown) => void
  /** A few numbers of its own, kept in me.n and written down in recordings: { steer: 0, charge: 0 }. */
  numbers?: Record<string, number>
  /** Who steers it: true for the person at this device, or a Player. Left out, nobody does until a race, me.control(player) or me.drive({ … }) says so. */
  control?: boolean | Player
  /** How the player's camera follows. Default 'chase', from a distance that suits its size. false leaves the camera alone. */
  camera?: CameraMode | CameraOptions | false
  /** Its top speed in metres per second: camera, sound and computer drivers go by it, and me.top. Default: the fastest it has been. */
  speed?: number
  /** Radians per second it can turn, for computer drivers. Default: what they find out while they drive. */
  turn?: number
  /** true: left and right turn it, and gas or the stick pushed ahead drives it on. false: it goes where the stick points. Default true, unless its camera looks from above or from the side. */
  wheel?: boolean
  /** Holds the action 'gas' by itself. Default 'touch': only for players on a touch screen. */
  auto?: boolean | 'touch'
  /** Walls, rocks and others stop it, and tell 'bump'. Default true. */
  solid?: boolean
  /** Makes it a ball of this radius for that, in metres. Default a box as large as the model. */
  r?: number
  /** Kilograms: the heavier one wins a shove. Default 250. */
  weight?: number
  /** It belongs on water: shores stop it, and computer drivers keep to it. Default: true if it begins on water. */
  floats?: boolean
  /** It belongs in the air: gates count by their height as well, and pilots steer up and down. */
  flies?: boolean
  /** Somebody on it: a kind of creature ('crab'), { kind: 'crab', color: 'teal' }, a character of the library, or an entity. */
  rider?: Figure
  /** Where a rider sits, [x, y, z] in its own metres. Default: the part of the model called 'seat', or on top. */
  seat?: [number, number, number]
  /** How a rider sits: 'ride', 'drive', 'sit', 'board' or any other move. Default 'ride'. */
  pose?: string
  /** Hums like this kind of motor, by its speed. */
  sound?: EngineKind
  /** Says that step remembers nothing but me.n and me.data, and changes nobody else. In a round of 52in1 with one world for all it then answers its own player at once, not when the host has heard of it. */
  ahead?: boolean
  /** Tracks, dust, snow or a wake behind it, by what it goes over, as vehicles have them. Default true for what me.settle() keeps on the ground. */
  tracks?: boolean
}
/** What lies under an actor. */
export interface Under {
  /** Height of the ground, or of the water over it. -Infinity where there is neither. */ y: number
  /** How it rises ahead and leans to the right: what me.pitch and me.roll should be to lie on it. */ pitch: number; roll: number
  /** Metres from there up to the actor. Below 0 it is in it. */ gap: number
  /** 'water', 'snow', 'grass', 'road' … */ kind: string
  /** Metres of water, 0 on land. */ deep: number
}

const _a = new Vector3(), _b = new Vector3(), _e = new Euler(), _box = new Box3(), AXES = ['x', 'y', 'z'] as const
/** Everything but the land: how high it goes over that is up to the game. Those that fly crash into it. */
const MEETS = (land: boolean) => ((2 << 16) | (land ? 0xffff : 0xffff & ~64)) >>> 0
/** Somebody who holds the controls of what no person steers. */
const nobody = () => ({ index: -1, name: '', local: false, bot: true, device: 'bot', camera: { mode: 'free', yaw: 0, pitch: 0 } }) as unknown as Player

/** Made with g.actor(): an entity like any other, moved by your own rules. */
export class Actor extends Entity {
  /** What is seen of it. Move or turn it inside the actor as you like. */ readonly model: Object3D
  /** Its own numbers. Recordings, ghosts and replays keep them. */ readonly n: Record<string, number>
  /** What the camera, sounds and computer drivers go by: its top speed, and how fast it turns. */ readonly tune: { speed: number; turn: number; accel: number; brake: number; circle: number; drift: number; nitro: number; boost: number; charge: number }
  /** Who steers it. */ player?: Player
  /** Set false to stop the player's buttons from reaching it. */ steers = true
  /** Turned by left and right, as cars are, or going where the stick points. */ readonly wheel: boolean
  readonly floats: boolean; readonly flies: boolean
  /** Its steps get no buttons, and it stays where it is, as before a race. */ held = false
  /** What a race makes of its top speed: part of me.top. */ pace = 1
  /** Seconds a boost still lasts, and seconds it still spins after a blow. */ boosting = 0; spinning = 0
  /** Seconds since it left the ground, as me.under() finds it. The camera goes by it. */ airTime = 0; grounded = true
  /** The camera looks backwards while this is true. */ lookBack = false
  /** Who sits on it. */ rider?: Entity
  /** Half its size, in metres. */ readonly half = new Vector3(0.5, 0.5, 0.5)
  /** The creature it is, if it was made of one: it walks as fast as it is moved, and play('wave') works. */ readonly who?: Entity
  /** Where it is on the way of a race. */ readonly near: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }
  /** @internal words of a vehicle that a race knows it by */ readonly kind = 'actor'; /** @internal */ readonly look: { color?: string } = {}; /** @internal */ through = 0; /** @internal */ readonly charge = 0; /** @internal */ readonly drifting = 0; /** @internal */ readonly level = 0; /** @internal */ readonly nitro = 0; _hint = -1; readonly _rev = 0; readonly _accF = 0
  /** @internal where its two tracks run */ readonly rig: { wheels: { x: number; z: number; r: number; drop: number }[]; exhausts: Vector3[]; head?: undefined } = { wheels: [], exhausts: [] }
  /** What it goes over: 'water', 'snow', 'grass', 'road' …, as me.settle() or me.under() found it last. */ surface = 'road'
  /** @internal what computer drivers ask for, or a person presses */ readonly controls = { gas: 0, brake: 0, steer: 0, drift: false, boost: false, pitch: 0, lift: 0 }
  /** @internal */ steer = 0; _show?: ActorOptions['frame']
  private rules?: ActorOptions['step']; private hands: Input; private rest: Input; private eased?: Input; private auto: boolean | 'touch'; private asked: ActorOptions
  private h = 0; private p = 0; private l = 0; private made = new Quaternion(); private body3 = new Object3D(); private mid = new Vector3()
  private own = new Vector3(); private sent = new Vector3(); private was = new Vector3(); private hand = [false, false, false]; private hit?: Entity; private calm = 0; private put = false
  private burst = 0; private spun = 1; private stuck = 0; private inside = 0; private yawWas = 0; private learns: boolean; private learnsTurn: boolean; private motor?: Engine; private seat = new Object3D(); private lost = false; private floor = NaN; private flown = 0; private trace?: Vehicle; private thin = false

  constructor(g: Game, of: Figure, o: ActorOptions) {
    const { rot, ...rest } = o; super(g, standing(rest), new Object3D()); this.asked = o; this.rules = o.step; this._show = o.frame; this.n = { ...o.numbers }; for (const k in this.n) if (!Number.isFinite(this.n[k])) fail(`g.actor: numbers.${k} is ${this.n[k]}.`, 'Give each its value at the start: numbers: { charge: 0 }. Words and lists belong in data.')
    const cam = typeof o.camera === 'object' ? o.camera.mode : o.camera || undefined; this.wheel = o.wheel ?? !(cam && ['top', 'iso', 'side', 'third', 'first', 'group'].includes(cam)); this.auto = o.auto ?? 'touch'; this.flies = !!o.flies
    this.hands = new Input(g, nobody()); this.rest = new Input(g, nobody()); this.addTag('sinks') /* the water leaves it to its own rules */
    // What it looks like. A creature goes along as its body and walks by itself.
    let seen: Object3D; const like = typeof of === 'function' ? (of as () => Figure)() : of
    if (like instanceof Entity) fail('g.actor() needs a look, not something that is already in the world.', "Give the model itself: g.actor(model, { … }), g.actor('crab', { … }). For a person who walks: g.character('ranger_f', { control: true }).")
    if (like instanceof Sculpture) seen = like.copy(); else if ((like as Object3D)?.isObject3D) seen = like as Object3D
    else if (typeof like === 'string' && !(like in KINDS)) { const md = g.assets.model(like, 'g.actor'); if (md.meta.rig) fail(`g.actor('${like}'): people have legs of their own, and go by them.`, `For somebody who walks: g.character('${like}', { control: true }), moved with move(dir), jump() and push(speed). For a craft with them on it: g.actor(model, { rider: '${like}' }).`); seen = md.root.clone(true); for (const c of [...seen.children]) if (/_lod\d$/.test(c.name)) c.removeFromParent() }
    else { this.who = figure(g, like, 'g.actor', { pos: [0, 0, 0] }); seen = this.who._ob; this.join(this.who, this.body3) }
    this.model = seen; if (!this.who) { this.body3.add(seen); seen.traverse((x: any) => { if (x.isMesh) { x.castShadow = !x.material?.transparent; x.receiveShadow = true } }) } this._ob.add(this.body3)
    const w = this.who as any; if (w) this.half.set(w.radius ?? 0.4, (w.height ?? 1) / 2, w.radius ?? 0.4), this.mid.set(0, this.half.y, 0); else { _box.setFromObject(seen); if (!_box.isEmpty()) { _box.getSize(this.half).multiplyScalar(0.5); _box.getCenter(this.mid) } } this.half.multiply(this.scale); this.mid.multiply(this.scale)
    this.floats = o.floats ?? (!o.flies && this.deep(this.pos.x, this.pos.z) > 0.4)
    this.learns = o.speed === undefined; this.learnsTurn = o.turn === undefined; if (o.speed !== undefined && !(o.speed > 0)) fail(`g.actor: speed is ${o.speed}.`, 'Its top speed in metres per second, such as 25.'); const speed = o.speed ?? 12; this.tune = { speed, turn: o.turn ?? 1.4, accel: 2.5, brake: speed * 0.8, circle: 0, drift: 0, nitro: 0, boost: 0.35, charge: 0 }
    if (rot !== undefined) { this.setRot(rot); this._turned = true } this.turned(); this.yawWas = this.yaw; if (o.solid !== false && g.config.physics !== false) this.harden(o); this._snap()
    actorsOf(g).push(this); this.on('remove', () => { if ((this.rider as any)?.player) this.leave() /* it takes no player with it */ }); this.input = this.rest
    g.materials.paint(this._ob).there = 1 // its shaders know from the start how to be seen through
    if (o.rider !== undefined) { const r = figure(g, o.rider, 'g.actor rider', { pos: [this.pos.x, this.pos.y, this.pos.z], tall: clamp(this.half.z * 1.05, 0.7, 1.7) }); this.enter(r, false) }
    if (o.control) this.control(o.control, o.camera)
  }
  /** Gives it something that walls can stop: a box with round edges a little above its feet, or a ball. */
  private harden(o: ActorOptions) {
    const P = this.g.physics, { half: h, mid } = this, lift = this.flies ? 0 : Math.min(0.3, h.y * 0.5), r = Math.max(0.02, Math.min(0.3, h.x * 0.5, h.y * 0.45, h.z * 0.5)), C = P.R.ColliderDesc
    const d = o.r ? C.ball(o.r).setTranslation(0, Math.max(mid.y, o.r * 1.02), 0) : C.roundCuboid(Math.max(0.02, h.x * 0.94 - r), Math.max(0.02, h.y - lift / 2 - r), Math.max(0.02, h.z * 0.95 - r), r).setTranslation(mid.x, mid.y + lift / 2, mid.z); if (o.r) this.half.setScalar(o.r)
    d.setFrictionCombineRule(P.R.CoefficientCombineRule.Min).setRestitutionCombineRule(P.R.CoefficientCombineRule.Max); this.body = new Body(P, this, { body: 'dynamic', upright: true, gravity: 0, friction: 0, bounce: 0.15, drag: 0, spinDrag: 0, mass: o.weight ?? 250, fast: true }, [d]); for (const c of this.body.colliders) c.setCollisionGroups(MEETS(this.flies))
  }

  // ---- how it is turned ----
  /** Somebody has turned it by its quaternion: what that means in angles. */
  private turned() { if (this.quat.equals(this.made)) return; _e.setFromQuaternion(this.quat, 'YXZ'); this.h = _e.y; this.p = -_e.x; this.l = _e.z; this.made.copy(this.quat) }
  private turnTo(h: number, p: number, l: number) { if (Number.isNaN(h + p + l)) fail(`${this.label}: ${Number.isNaN(h) ? 'yaw' : Number.isNaN(p) ? 'pitch' : 'roll'} was set to NaN.`, 'A calculation before this went wrong, often undefined + number or 0 / 0.'); this.h = h; this.p = p; this.l = l; this.quat.copy(this.made.setFromEuler(_e.set(-p, h, l, 'YXZ'))) }
  /** Heading in radians. 0 looks along +Z. */
  override get yaw() { this.turned(); return this.h }
  override set yaw(v: number) { this.turned(); this.turnTo(v, this.p, this.l) }
  /** Nose up, in radians. */
  get pitch() { this.turned(); return this.p } set pitch(v: number) { this.turned(); this.turnTo(this.h, v, this.l) }
  /** Lean to the right, in radians. */
  get roll() { this.turned(); return this.l } set roll(v: number) { this.turned(); this.turnTo(this.h, this.p, v) }

  // ---- what its rules ask ----
  /** What its step reads: the buttons of whoever steers it. At rest while it is held or spins. */ input: Input
  /** Which way is ahead: along its nose for what flies, over the ground for the rest. */
  private ahead() { return this.flies ? _a.set(0, 0, 1).applyQuaternion(this.quat) : _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }
  /** Metres per second straight ahead, below 0 backwards. Hills do not count: it is the speed over the ground, unless it flies. */
  get speed() { return this.vel.dot(this.ahead()) }
  /** Goes ahead at this speed, whichever way it is turned now: me.go(v). With a grip it slides through its bends: me.go(v, 5) lets what goes aside fade by 5 a second; 2 is ice, 12 rails. */
  go(speed: number, grip = Infinity) { const { vel } = this, y = vel.y, f = this.ahead(), keep = grip < Infinity ? Math.exp(-grip * STEP) : 0; vel.addScaledVector(f, -vel.dot(f)).multiplyScalar(keep).addScaledVector(f, speed); if (!this.flies) vel.y = y; return this }
  get kmh() { return Math.round(Math.abs(this.speed) * 3.6) }
  /** The top speed it should have just now: tune.speed with what a boost, a race or cold makes of it. Read it in your step in place of a number of your own. */
  get top() { return this.tune.speed * this.pace * this._slow * (this.boosting > 0 ? 1 + this.burst : 1) }
  private deep(x: number, z: number): number { return this.g.water?.depth?.(x, z) ?? 0 }
  /** What lies under it, measured at its bow, its stern and both sides: { y, pitch, roll, gap, kind, deep }. A craft that lies on the ground or the water: me.pos.y = f.y; me.pitch = f.pitch; me.roll = f.roll. */
  under(): Under {
    const { g, pos, half } = this, s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = Math.max(0.2, half.z * 0.85), w = Math.max(0.15, half.x * 0.85), top = pos.y + Math.max(1.2, half.y * 2), kinds: (Entity | undefined)[] = []
    const at = (x: number, z: number) => { const h = g.physics.world ? g.physics.ground(x, z, top, this) : undefined; kinds.push(h?.entity); return Math.max(h?.y ?? g.terrainHeight?.(x, z) ?? -Infinity, g.water?.height?.(x, z) ?? -Infinity) }
    const mid = at(pos.x, pos.z), bow = at(pos.x + s * l, pos.z + c * l), stern = at(pos.x - s * l, pos.z - c * l), left = at(pos.x + c * w, pos.z - s * w), right = at(pos.x - c * w, pos.z + s * w), ok = Number.isFinite(mid + bow + stern + left + right), y = ok ? (mid * 2 + bow + stern + left + right) / 6 : mid
    const gap = pos.y - y, deep = this.deep(pos.x, pos.z), kind = this.surface = deep > 0.1 ? 'water' : (kinds[0]?.data.surface as string) ?? g.surfaceAt?.(pos.x, pos.z) ?? 'road'; this.grounded = gap < 0.35; if (this.lies && this.grounded && this.asked.tracks !== false) g.prints._rolls(this, 'sled', kind, this.half.x * 1.6)
    return { y, gap, deep, pitch: ok ? Math.atan2(bow - stern, l * 2) : 0, roll: ok ? Math.atan2(left - right, w * 2) : 0, kind }
  }

  /**
   * Keeps it on the ground or the water, for crafts that lie on them: height, pitch and roll follow what is below, over a crest it takes off, and gravity brings it back ('land' tells how hard).
   * Gives the same as me.under(). Your step then only turns it and says how fast: me.go(v). gravity: metres per second squared, default 20.
   */
  settle(dt: number, gravity = 20): Under {
    this.lies = true; const f = this.under(), { pos, vel } = this; if (this.held || !Number.isFinite(f.y)) { if (!this.held) vel.y -= gravity * dt; else if (Number.isFinite(f.y)) { pos.y = f.y; this.pitch = f.pitch; this.roll = f.roll } this.floor = f.y; return f }
    vel.y -= gravity * dt; const wet = f.deep > 0.1, fast = Math.hypot(vel.x, vel.z), next = pos.y + vel.y * dt, on = next <= f.y + (this.flown > 0 ? 0 : 0.03 + fast * 0.004), rise = Number.isFinite(this.floor) ? clamp((f.y - this.floor) / dt, -30, 30) : 0; this.floor = f.y
    if (!on) { this.flown += dt; const k = 1 - Math.exp(-1.5 * dt); this.pitch += (Math.atan2(vel.y, Math.max(6, fast)) - this.pitch) * k; this.roll -= this.roll * k; return f }
    if (this.flown > 0.25) this.emit('land', { speed: Math.max(0, rise - vel.y) }); this.flown = 0; const k = wet ? 1 - Math.exp(-9 * dt) : 1, lean = 1 - Math.exp(-(wet ? 6 : 14) * dt); pos.y += (f.y - pos.y) * (pos.y > f.y - 0.6 ? k : 1); vel.y = rise; this.pitch += wrapAngle(f.pitch - this.pitch) * lean; this.roll += wrapAngle(f.roll - this.roll) * lean; return f
  }

  private lies = false
  /** @internal how far aside it slides, in radians */ get slip() { return Math.hypot(this.vel.x, this.vel.z) < 2 ? 0 : clamp(wrapAngle(yawOf(this.vel.x, this.vel.z) - this.yaw), -1.2, 1.2) }

  // ---- what others do with it ----
  /** The game itself has given it the tag 'player': it keeps that, whoever steers. */ private named?: boolean
  /** Hands it to a player (true for the one at this device), or takes it away (false). */
  control(p: Player | boolean, camera?: CameraMode | CameraOptions | false) {
    const old = this.player; this.player = p === true ? this.g.player : p || undefined; if (old && old !== this.player && old.entity === this) old.entity = undefined; this.eased = undefined
    if (this.player) { this.player.entity = this; this.named ??= this.is('player'); this.addTag('player'); if (camera !== false && this.player.local && !this.player.bot) this.view(camera) } else if (!this.named) this.removeTag('player'); return this
  }
  /** Points its player's camera at it. */
  view(camera?: CameraMode | CameraOptions) {
    const { half: s, asked } = this, own = camera ?? (asked.camera || {}), o: CameraOptions = typeof own === 'string' ? { mode: own } : own, size = Math.max(s.z, s.x * 1.2)
    this.player?.camera.follow(this, { ...((o.mode ?? 'chase') === 'chase' ? { mode: 'chase', distance: 2.6 + size * 2.1, height: 0.7 + s.y * 1.05 } as CameraOptions : o.mode === 'third' ? { distance: 3 + size * 2.4 } : {}), ...o }); return this
  }
  /** Presses its controls by code, until told otherwise, while no person steers it: me.drive({ move: [0.4, 1], hold: ['gas'] }). */
  drive(o: InputSetOptions) { this.hands.set(o); return this }
  /** A burst of speed, through me.top: seconds long, power is the extra speed (0.3 is 30 % more). */
  boost(seconds = 1, power = 0.35) { this.burst = this.boosting > 0 ? Math.max(this.burst, power) : power; this.boosting = Math.max(this.boosting, seconds); this.emit('boost', { seconds, power }); return this }
  /** @internal */ override get label() { const t = [...this.tags].find((x) => x !== 'sinks'); return `${this.constructor.name} "${this.name || t || '#' + this.id}"` }
  /** Loses control for a moment, as when something hits it: it spins, and its step gets no buttons. Returns whether it worked. */
  spinOut(seconds = 1.1, o: { from?: Entity; keep?: number; toss?: number } = {}) { if (this.safe > 0 || this.spinning > 0 || !this.alive) return false; this.spinning = this.spun = seconds; this.boosting = 0; this.vel.multiplyScalar(o.keep ?? 0.35); if (o.toss) this.vel.y += o.toss; this.safe = seconds + 1.2; this.emit('spinout', { from: o.from }); return true }
  /** Puts it somewhere, at rest: me.reset([0, 5], 0). Tells 'reset', for what your own rules have to forget. */
  reset(at: Place = this.pos, yaw = this.yaw) { toVec(at, this.pos, (x, z) => this.g.groundAt(x, z), `${this.label}.reset`); this.turnTo(yaw, 0, 0); this.yawWas = yaw; this.vel.set(0, 0, 0); this.hand.fill(false); this.boosting = this.spinning = this.stuck = this.flown = 0; this.floor = NaN; this.safe = Math.max(this.safe, 1.2); this._snap(); this.emit('reset'); return this }
  /** A part of its model by name: me.part('flap').rotation.x = 0.3. */
  part(name: string): Object3D { const names: string[] = [], p = this.model.getObjectByName(name); if (p) return p; this.model.traverse((x) => { if (x.name) names.push(x.name) }); return fail(`${this.label} has no part called "${name}".`, `Its parts: ${[...new Set(names)].join(', ') || 'none'}. In a model they are made with m.part(name, hinge, () => { … }).`) }
  /** Plays a move, if it was made of a creature: me.play('wave'). */
  play(move: string, o?: any): Promise<unknown> { const w = this.who as any; if (!w?.play) fail(`${this.label}.play('${move}'): a model has no moves.`, 'Move its parts in frame: (dt, me) => { me.part(…) }. Creatures have moves: g.actor(\'crab\', { … }).'); return w.play(move, o) }
  /** Can it do this move? */
  can(move: string): boolean { return !!(this.who as any)?.can?.(move) }

  // ---- in and out ----
  /** It goes along: carried, not walking. */
  private join(who: Entity, seat: Object3D) { who.body?.rb.setEnabled(false); who.pos.set(0, 0, 0); who.yaw = 0; who.vel.set(0, 0, 0); who.parent = this; if (!this.children.includes(who)) this.children.push(who); seat.add(who._ob); who._ob.position.set(0, 0, 0); who._ob.quaternion.identity() }
  /** Puts somebody on it: boat.enter(hero). If a player steers them, that player now steers this, and the interact button lets them off again. false as player: they only ride along. */
  enter(who: Entity, player?: Player | false) {
    if (!lives(who)) fail(`${this.label}.enter(): ${who?.label ?? String(who)} cannot sit on anything.`, 'Give a character or a creature.'); seatOf(who)?.leave(); this.leave(); this.rider = who; const x = who as any, p = player ?? this.g.players.find((q) => q.entity === who), { seat, asked } = this, own = asked.seat, named = own ? undefined : this.model.getObjectByName('seat')
    if (named) named.add(seat); else { this.body3.add(seat); own ? seat.position.set(...own) : seat.position.set(0, (this.mid.y + this.half.y) / this.scale.y, 0) } x._move = (dt: number) => x.anim?.advance?.(dt, 0); this.join(who, seat); const pose = asked.pose ?? 'ride'; if (x.can?.(pose)) guard('a rider', () => x.play(pose, { loop: true })); else if (asked.pose) x.play(pose, { loop: true })
    this.inside = 0; if (p) this.control(p); this.emit('enter', who); return this
  }
  /** Lets its rider off beside it, back under their player's control. Returns who it was. */
  leave() {
    const who = this.rider, x = who as any, p = this.player; if (!who) return; this.rider = undefined; const i = this.children.indexOf(who); if (i >= 0) this.children.splice(i, 1); who.parent = undefined; delete x._move; who.body?.rb.setEnabled(true); who.pos.copy(this.local(this.half.x + 0.7, 0.2, 0)); who.yaw = this.yaw; this.g.scene.add(who._ob); who._snap(); guard('a rider', () => x.stop?.(this.asked.pose ?? 'ride'))
    if (p) { this.control(false); if (typeof x.possess === 'function') x.possess(p) } this.emit('exit', who); return who
  }

  // ---- one step ----
  /** What its person asks for, in the words of a vehicle: races and computer players go by it. */
  private pressed(i: Input) { const { controls: c } = this, has = this.g.inputs.index; c.steer = i.move.x; c.gas = has.has('gas') ? i.value('gas') : this.wheel ? Math.max(0, i.move.y) : Math.min(1, Math.hypot(i.move.x, i.move.y)); c.brake = has.has('brake') ? i.value('brake') : this.wheel ? Math.max(0, -i.move.y) : 0 }
  /** Does it hold the gas by itself? */ get automatic() { return this.g.inputs.index.has('gas') && (this.auto === true || this.auto === 'touch' && this.player?.device === 'touch') }
  /** The buttons that count just now. */
  private listen(): Input {
    const { g, player: p, hands, rest } = this; if (this.held || this.spinning > 0) { rest.yaw = this.yaw; return rest }
    if (p && this.steers) { if (!this.automatic) return p.input; if (!this.eased) { const i = p.input, stop = () => g.inputs.index.has('brake') && i.down('brake') || i.move.y < -0.6, e = this.eased = Object.create(i) as Input; e.down = (a) => a === 'gas' ? !stop() : i.down(a); e.value = (a) => a === 'gas' ? +!stop() : i.value(a) } return this.eased }
    bytes.fill(0); hands.set({ yaw: this.yaw }); hands._force(view); hands._apply(view); return hands
  }
  /** @internal Its step is code of the game that may remember things elsewhere, so it runs once for every step of the world and never ahead of it. */ get _blind() { return !!this.rules && !this.asked.ahead }
  /** @internal its rules run, and what they did to its place or its speed is handed to the physics */
  _move(dt: number) {
    const { pos, vel, was, own, sent, hand, g } = this; if (this.boosting > 0) this.boosting = Math.max(0, this.boosting - dt); if (this.spinning > 0) this.spinning = Math.max(0, this.spinning - dt); if (this.calm > 0) this.calm -= dt; this.airTime = this.grounded ? 0 : this.airTime + dt; this.inside += dt; if (this.rider && !this.rider.alive) letGo(this)
    const input = this.input = this.listen(), before = _b.copy(vel), P = this.player; was.copy(pos); this.lookBack = !!P && g.inputs.index.has('lookback') && P.input.down('lookback'); if (P) this.pressed(P.input)
    if (this.rider && P && this.inside > 0.4 && g.inputs.index.has('interact') && !this.asked.rider && P.input.pressed('interact', 0.05)) { this.leave(); return }
    if (this.rules) { if (P) P.input._own = false; guard(`${this.label} step`, () => this.rules!(dt, input, this)); if (P) P.input._own = true } this.steer = input.move.x; if (Number.isNaN(pos.x + pos.y + pos.z + vel.x + vel.y + vel.z)) { pos.copy(was); vel.set(0, 0, 0); warn(`${this.label}: its step made its place or its speed NaN.`, 'A calculation in step went wrong, often undefined + number or 0 / 0. It was put back.') }
    if (this.held) { pos.x = was.x; pos.z = was.z; vel.x = vel.z = 0; if (this.flies) { pos.y = was.y; vel.y = 0 } }
    // It goes as fast as the game says, or as far as the game has moved it: each way by itself. Whoever moves it by hand and stops doing so has stopped it.
    for (let i = 0; i < 3; i++) { const k = AXES[i], by = pos[k] !== was[k], wrote = vel[k] !== before[k]; if (!by && hand[i] && !wrote) vel[k] = 0; sent[k] = by ? (pos[k] - was[k]) / dt : vel[k]; own[k] = by && !wrote ? sent[k] : vel[k]; hand[i] = by }
    this.put = sent.length() > 60 + this.tune.speed * 4; if (this.put) { sent.set(0, 0, 0); own.copy(vel); hand.fill(false); this._snap() } else if (this.floats && !this.held) this.shore(dt)
    if (this.body) { if (!this.put) pos.copy(was); vel.copy(sent) } else { if (!this.put) pos.copy(was).addScaledVector(sent, dt); vel.copy(own) } this.hit = undefined
    // What it is made of walks along. How well it turns is seen while it does.
    if (this.who) { const s = Math.sin(-this.yaw), c = Math.cos(-this.yaw); this.who.vel.set(own.x * c + own.z * s, own.y, -own.x * s + own.z * c) }
    if (this.learns) { const T = this.tune; T.speed = Math.max(T.speed, Math.hypot(own.x, own.z) / Math.max(1, this.pace * (this.boosting > 0 ? 1 + this.burst : 1))); T.brake = T.speed * 0.8 } const turn = Math.abs(wrapAngle(this.yaw - this.yawWas)) / dt; this.yawWas = this.yaw; if (this.learnsTurn && Math.abs(this.steer) > 0.5 && own.lengthSq() > 9 && turn < 9) this.tune.turn = clamp(damp(this.tune.turn, turn / Math.abs(this.steer), 1.5, dt), 0.3, 5)
    if (!this.lost && own.y < -9 && !this.flies && pos.y < (g.terrainHeight?.(pos.x, pos.z) ?? -Infinity) - 4) { this.lost = true; warn(`${this.label} has fallen through the ground.`, 'Your step decides how high it is. me.settle(dt) keeps it on the ground and the water: call it first.') }
  }
  /** Out of its water it does not go: what would carry it ashore is turned along the shore. */
  private shore(dt: number) {
    const { pos, sent, own } = this, x = pos.x + sent.x * dt * 3, z = pos.z + sent.z * dt * 3, d = this.deep(x, z); if (d > 0.3) return; _a.set(this.deep(x + 1.5, z) - this.deep(x - 1.5, z), 0, this.deep(x, z + 1.5) - this.deep(x, z - 1.5)); if (_a.lengthSq() < 1e-8) _a.copy(this.was).sub(pos).setY(0); if (_a.lengthSq() < 1e-8) return; _a.normalize()
    const into = -(sent.x * _a.x + sent.z * _a.z), add = Math.max(0, into) * 1.15 + (d < 0.05 ? 2 : 0); sent.addScaledVector(_a, add); own.addScaledVector(_a, add); if (into > 2.5 && this.calm <= 0) { this.calm = 0.3; this.emit('bump', { speed: into, normal: _a.clone() }) }
  }
  /** @internal */ _met(i: { other?: Entity }) { this.hit = i.other }
  /** @internal after the physics: what others did to it is added to the speed its rules gave it */
  _after() {
    const { vel, own, sent, body } = this; if (!body || this.parent) return; _a.copy(vel).sub(sent); const hard = _a.length(); vel.copy(own); this.quat.copy(this.made); this._yaw = null; if (hard < 1e-3) return; vel.add(_a)
    if (hard > 1.5 && this.calm <= 0) { this.calm = 0.2; this.emit('bump', { other: this.hit, speed: hard, normal: _a.clone().divideScalar(hard) }) }
  }
  /** @internal seconds it has been going nowhere though it is told to */
  _idle(dt: number) { this.stuck = !this.held && this.spinning <= 0 && this.vel.lengthSq() < 4 && Math.max(this.controls.gas, this.controls.brake) > 0.3 ? this.stuck + dt : 0; return this.stuck }
  /** @internal what a hand presses to have it go to a place: along the wheel, or straight there with the stick. Half the gas is gas half the time. */
  _press(to: Vector3, gas = 1): InputSetOptions {
    const { pos, vel, g } = this, dx = to.x - pos.x, dz = to.z - pos.z, flat = Math.hypot(dx, dz), v = Math.hypot(vel.x, vel.z), off = wrapAngle(yawOf(dx, dz) - this.yaw), up = this.flies ? clamp((Math.atan2(to.y - pos.y, flat) - this.pitch) * 2.5, -1, 1) : 0, has = (a: string) => g.inputs.index.has(a)
    // Too near to turn towards it at this speed: slower first.
    if (this.wheel && gas > 0 && Math.abs(off) > 1 && v > 3 && flat < 2 * v / this.tune.turn) gas = 0
    if (gas > 0 && gas < 0.95 && has('gas')) gas = g.clock.tick % 12 < gas * 12 ? 1 : 0; const hold = gas > 0.3 && has('gas') ? ['gas'] : gas < -0.3 && has('brake') ? ['brake'] : []
    if (!this.wheel) return { dir: flat > 0.05 ? { x: dx / flat * clamp(gas), z: dz / flat * clamp(gas) } : { x: 0, z: 0 }, hold }
    return { move: [clamp(-off * 2, -1, 1), this.flies ? up : has('gas') ? 0 : clamp(gas, -1, 1)], hold }
  }
  // ---- pictures ----
  /** @internal */ _frame(dt: number) {
    if (this.spinning > 0) this.body3.rotation.y = (1 - this.spinning / this.spun) * Math.PI * 2 * Math.max(1, Math.round(this.spun * 1.7)); else if (this.body3.rotation.y) this.body3.rotation.y = 0
    if (this._show) guard(`${this.label} frame`, () => this._show!(dt, this))
    // What lies on the ground leaves the tracks of a vehicle, on water the wake of a boat.
    if (this.lies && this.asked.tracks !== false && this.visible && !this.g.prints._keeps(this.surface)) {
      if (!this.trace) { const { half: h, scale: s } = this; for (const m of [1, -1]) this.rig.wheels.push({ x: m * h.x * 0.8 / s.x, z: -h.z * 0.55 / s.z, r: Math.min(0.3, h.x * 0.24), drop: 0 }); this.trace = Object.create(this, { kind: { get: () => this.surface === 'water' ? 'boat' : 'buggy' } }) as Vehicle }
      (this.g as any)._wheelFx.emit(this.trace, dt, soilAt(this.g, this.surface))
    }
    const kind = this.asked.sound; if (!kind || typeof this.g.audio?.engine !== 'function') return
    this.motor ??= this.g.audio.engine(kind, { at: this, volume: this.player ? 0.4 : 0.16, pitch: 0.95 + (this.id * 37 % 11) * 0.011 }); const i = this.input, load = !i ? 0 : clamp(Math.max(i.move.y, this.g.inputs.index.has('gas') ? i.value('gas') : 0)); this.motor.set(clamp(Math.abs(this.speed) / this.tune.speed, 0, 1.1), load)
  }
  /** @internal Before each eye looks: whoever comes between a chase camera and its own craft is seen through, with all who sit on it. By night it has a little light of its own, more if it is the one that this eye follows. */
  _seen(rig: CameraRig) {
    const r = Math.max(this.half.x, this.half.z), k = rig.mode === 'chase' && rig.target !== this ? smooth(r + 0.8, r + 3.2, rig.three.position.distanceTo(this._ob.position)) : 1, { rider } = this, coat = this.g.materials.paint(this._ob)
    coat.there = k; coat.fill = (1 - GLOBALS.gWhite.value) * (rig.target === this ? 0.2 : 0.08); if (rider && (k < 1 || this.thin)) this.g.materials.paint(rider._ob).there = k; this.thin = k < 1
  }
  /** @internal */ _dispose() { this.motor?.stop(0.3); this.motor = undefined; const l = actorsOf(this.g), i = l.indexOf(this); if (i >= 0) l.splice(i, 1) }
}
const bytes = new Uint8Array(FRAME_BYTES), view = new DataView(bytes.buffer), lists = new WeakMap<Game, Actor[]>()
const actorsOf = (g: Game) => { let l = lists.get(g); if (!l) lists.set(g, l = []); return l }

declare module '../game' {
  interface Game {
    /** Something that your own code moves, known to everything else: g.actor(model, { control: true, step(dt, input, me) { me.vel.z = 9 } }). Walls stop it, the camera follows, computer players steer it; races, ghosts, replays and online play take it as it is. */
    actor(look: Figure, o?: ActorOptions): Actor
  }
}
export const actorPlugin: Plugin = {
  name: 'actor', order: 6,
  install(g) { g.actor = (look, o = {}) => { if (look === undefined || look === null) fail('g.actor() needs something to look at first.', 'Example: g.actor(g.model((m) => { … }), { control: true, step(dt, input, me) { … } }).'); check(o, 'ActorOptions', 'g.actor'); return g._make(() => new Actor(g, look, o)) } },
  sceneStart(g) { g.on('view', (rig: CameraRig) => { for (const a of actorsOf(g)) a._seen(rig) }) },
  sceneReady(g) { if (actorsOf(g).some((a) => !a.flies && !a.who)) (g as any)._wheelFx.ready() },
  postTick(g) { for (const a of actorsOf(g)) a._after() },
  frame(g, dt) { if (!g.paused) for (const a of actorsOf(g)) a._frame(dt) },
  sceneEnd(g) { for (const a of [...actorsOf(g)]) a._dispose(); actorsOf(g).length = 0 },
}
