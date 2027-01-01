import { Object3D, Quaternion, Vector3, Euler, type Matrix4 } from 'three'
import type { Game } from '../game'
import { clamp, dampAngle, toVec, yawOf, type Place, type Tint, toSpeed } from './math'
import { fail, guard, warn } from './errors'
import type { Body } from '../physics/physics'
import type { VoiceName } from '../audio/lines'
import type { CastOptions, VoiceKind } from '../audio/voice'

const UP = new Vector3(0, 1, 0), _e = new Euler(), _v = new Vector3()

/** What you can say about anything you put in the world. */
export interface EntityOptions {
  /** [x, y, z], or [x, z] to rest it on the ground. Models and characters stand on this point; plain shapes are centred on it. Left out: characters, creatures, vehicles and library props rest on the ground at the origin, shapes and models of your own sit at 0, 0, 0. */
  pos?: Place
  /** Turn around the up axis in radians, or [x, y, z] in radians. Use deg(90) for degrees. */
  rot?: number | [number, number, number]
  /** One number, or [x, y, z]. */
  scale?: number | [number, number, number]
  /** Names to find it by: g.all('enemy'). One name or a list. */
  tag?: string | string[]
  /** Shown to players, in prompts and boss bars. */
  name?: string
  /** How it speaks: a recorded voice by first name ('nova', 'george' …), or { voice, as, pace, pitch } (docs: story). */
  voice?: VoiceName | VoiceKind | (string & {}) | CastOptions | false
  /** Health. Things with health can be hurt and die. */
  hp?: number
  /** No blow kills it: it stays at 1 health and tells 'beaten' once. For a boss who has something to say at the end, and for training dummies. e.die() still ends it. */
  lasts?: boolean
  /** Things on the same team do not hurt each other. */
  team?: string
  /** Your own values, reachable as entity.data. */
  data?: Record<string, any>
  /** Runs on every step (60 per second) while it is alive. */
  update?: (dt: number, self: any) => void
  /** Another entity began touching this one. */
  touch?: (other: any, self: any) => void
  /** It lost health. */
  hurt?: (info: Hurt, self: any) => void
  /** Its health ran out. Runs once, just before it is removed or falls. */
  death?: (info: Hurt, self: any) => void
  /** Seconds until it removes itself. */
  life?: number
  /** false: it goes on although every player is more than 400 m away. In a world of over 1200 m people, creatures and parked cars rest then until somebody comes. */
  sleeps?: boolean
}

export interface Hurt { amount: number; from?: Entity; dir?: Vector3; point?: Vector3; kind?: string; /** The move of a blow, such as 'heavy'. */ move?: string; /** What it leaves behind, such as 'burn'. */ leaves?: string; /** How hard it pushes, in metres per second. */ push?: number; crit?: boolean; blocked?: boolean; soft?: boolean; weight?: number }
export interface HurtOptions {
  /** Who did it. */
  from?: any
  /** Push away from the attacker, in metres per second. */
  push?: number
  /** Lift added to the push. */
  lift?: number
  /** Where it was hit, for effects. */
  point?: Vector3
  /** A name such as 'fire', for your own rules. */
  kind?: string
  /** The move it was struck with, such as 'heavy'. */
  move?: string
  /** What the blow leaves behind, such as 'burn': shells that only fire breaks ask for it. */
  leaves?: string
  crit?: boolean
  /** Hurt it even while it is protected or on the same team. */
  force?: boolean
  /** Takes health without a flinch, a flash or a sound, as fire and poison do. */
  soft?: boolean
  /** How hard it is for whoever has the skill 'falls', 0 to 1: above 0.45 he staggers, above 0.85 he is thrown off his feet, also by a blow that takes no health: hurt(0, { weight: 1, push: 9, lift: 6 }). Default: the share of all his health that it takes. */
  weight?: number
}
/** Any other word is fine as well, for events of your own. */
export type EntityEvent = 'incoming' | 'beaten' | 'touch' | 'untouch' | 'impact' | 'hurt' | 'heal' | 'death' | 'remove' | 'land' | 'jump' | 'step' | 'dash' | 'strike' | 'attack' | 'stun' | 'splash' | 'interact' | 'click' | 'pause' | 'unpause' | (string & {})

/** Events people often expect under another name. Events of your own may be called anything else. */
const EVENT_ALSO: Record<string, string> = { dead: 'death', die: 'death', died: 'death', dying: 'death', kill: 'death', killed: 'death', destroyed: 'remove', destroy: 'remove', removed: 'remove', hit: 'hurt', damage: 'hurt', damaged: 'hurt', hitted: 'hurt', collide: 'touch', collision: 'touch', collisionstart: 'touch', contact: 'touch', overlap: 'touch', trigger: 'touch', enter: 'touch', touchend: 'untouch', leave: 'untouch', tap: 'click', press: 'click', landed: 'land', jumped: 'jump', use: 'interact', used: 'interact', healed: 'heal' }
/** @internal says so when an event will never come under this name. two: it is about two things that meet. */
export function misheard(event: string, where: string, two = false) { let to = EVENT_ALSO[String(event).toLowerCase()]; if (two && to === 'hurt') to = 'touch'; if (to) warn(`${where}('${event}'): the engine sends no event called "${event}".`, `It is called "${to}". (If it is an event of your own, give it another name.)`) }
/** @internal A listener that only shows or sounds what has happened says so: el.on('land', shows(() => …)). Online such things come at once, and the rules when the world has come to it. */
export interface Shows { shows?: boolean }
/** @internal */ export const shows = <T extends (...a: any[]) => unknown>(fn: T): T => Object.assign(fn, { shows: true })
let nextId = 1
/** @internal Every scene counts from 1, so that the same thing has the same number on every machine. */
export const resetIds = () => { nextId = 1 }
/** @internal Runs what makes things and takes them away again, and gives their numbers back: for copies that only one machine makes. */
export const unnumbered = <T>(make: () => T): T => { const n = nextId; try { return make() } finally { nextId = n } }
/** @internal What stands rests on the ground at the origin if it is given no place. */
export const standing = <T extends EntityOptions>(o: T): T => o.pos === undefined ? { ...o, pos: [0, 0] } : o
/** Anything in the world. Change pos, yaw, vel or scale at any time and the engine keeps the model and physics in step. */
export class Entity {
  readonly id = nextId++
  /** Shown when it speaks, on health bars and in messages. */ name: string
  /** Change them with addTag and removeTag. */ readonly tags = new Set<string>()
  /** @internal */ readonly _pos = new Vector3(); /** @internal */ readonly _vel = new Vector3(); /** @internal */ readonly _scale = new Vector3(1, 1, 1)
  /** Where it is. Write to it to move it: e.pos.x += 1, e.pos = [0, 5]. */
  get pos(): Vector3 { return this._pos } set pos(to: Place) { toVec(to, this._pos, (x, z) => this._level(x, z), 'pos') }
  /** @internal How high it is where only x and z are given: on the ground, and what is loose or has been told to float on the water over that. */
  _level(x: number, z: number): number { const y = this.g.groundAt(x, z); return this._afloat || this.body?.kind === 'dynamic' && !this.tags.has('sinks') ? Math.max(y, this.g.water?.height(x, z) ?? -Infinity) : y }
  /** @internal The same for somebody so tall: where it is too deep to stand he swims, with that share of him under the surface. */
  protected _swims(x: number, z: number, tall: number, share: number) { const y = this.g.groundAt(x, z), top = this.g.water?.height(x, z) ?? -Infinity; return top - y > tall * 0.75 ? top - tall * share : y }
  readonly quat = new Quaternion()
  /** How large it is: e.scale = 2. */
  get scale(): Vector3 { return this._scale } set scale(to: number | [number, number, number] | Vector3) {
    const [x, y, z] = typeof to === 'number' ? [to, to, to] : Array.isArray(to) ? to : [to?.x, to?.y, to?.z]; if (![x, y, z].every(Number.isFinite)) fail(`scale: got ${JSON.stringify(to)}.`, 'Give one number, 2 is twice as large, or one for each direction: [1, 2, 1].'); this._scale.set(x, y, z)
  }
  /** How it speaks in g.say and g.speak: a recorded voice by first name, or { voice, as, pace, pitch }. */ voice?: EntityOptions['voice']
  /** Metres per second. Moves anything with a body; you may set it. */
  get vel(): Vector3 { return this._vel } set vel(to: [number, number, number] | Vector3) { toSpeed(to, 'vel', this._vel) }
  /** @internal the drawn object; read e.object instead */
  _ob: Object3D
  body?: Body
  /** Health now, and when it is full. 0 of 0: it cannot be hurt. */ hp = 0; /** Full health. */ maxHp = 0
  /** Tells 'beaten' at 1 health instead of dying. */ lasts = false; private _beaten = false
  /** Nobody hurts their own team, and minds hunt the others. */ team?: string
  /** Your own values. */ data: Record<string, any>
  /** False once it has died or was removed. */ alive = true; /** How often it has died: more than once if it was brought back. */ deaths = 0
  /** False keeps it going more than 400 m from every player, where people and creatures of a large land rest. */ sleeps = true; /** Does it rest there now? */ asleep = false; /** @internal Was it to be seen before? */ _hid = false
  /** @internal walks, looks and fights by itself: a character or a creature */ actor = false
  /** @internal No actor, and yet cameras look past it, and through it where it stands before the hero: one of a crowd, a car that goes by. */ get _soft() { return false }
  /** Seconds during which it cannot be hurt. */
  safe = 0
  /** @internal a round shadow straight below it while it is in the air: see char/drop.ts */
  dropShadow = false
  /** Seconds since it appeared. */
  age = 0
  /** Seconds after which it goes away by itself. */ life = Infinity
  /** Runs on every step while it lives: e.update = (dt) => { … }. */ update?: (dt: number, self: any) => void
  /** What carries it. */ parent?: Entity
  /** What it carries. */ readonly children: Entity[] = []
  /** @internal For things that are neither upright nor small: how far along a line a shot of radius r meets it, -1 for not at all, 0 to let the shape of its body decide. */ _struck?(from: Vector3, dir: Vector3, dist: number, r: number): number
  /** @internal previous step, for smooth drawing between steps */
  readonly _p0 = new Vector3(); readonly _q0 = new Quaternion(); _jump = true; _yaw: number | null = null
  /** @internal its speed before it does anything on this step: what has changed since is its own doing, the rest was done to it */ readonly _v0 = new Vector3()
  /** @internal the colour the game gave it, share of its speed that cold and frost leave it, and whether it is frozen stiff */ _hue?: [Tint, number]; _slow = 1; _ice = false
  /** @internal Events it really sends, though people often mean another one by their names. */ _says?: readonly string[]
  private handlers = new Map<string, ((a: any, b: any, c?: any) => void)[]>()
  /** @internal The game has said which way it looks at first. */ _turned = false
  /** @internal Its height came from the ground, so land that is made later lifts it. */ _rests = false

  constructor(readonly g: Game, o: EntityOptions = {}, object?: Object3D) {
    this._ob = object ?? new Object3D(); this._ob.rotation.reorder('YXZ') // so that x and z of its rotation are pitch and roll whichever way it looks
    this.name = o.name ?? ''; this.voice = o.voice
    this.data = o.data ?? {}
    if (o.pos !== undefined) { toVec(o.pos, this.pos, (x, z) => g.groundAt(x, z), 'pos'); this._rests = Array.isArray(o.pos) && o.pos.length === 2 }
    if (o.rot !== undefined) { this._big = NaN /* check() has looked at it */; this.setRot(o.rot); this._turned = true }
    if (o.scale !== undefined) typeof o.scale === 'number' ? this.scale.setScalar(o.scale) : this.scale.fromArray(o.scale)
    for (const t of typeof o.tag === 'string' ? [o.tag] : o.tag ?? []) this.tags.add(t)
    if (o.hp !== undefined) this.hp = this.maxHp = o.hp; this.lasts = !!o.lasts
    this.team = o.team; this.update = o.update
    if (o.life !== undefined) this.life = o.life; if (o.sleeps === false) this.sleeps = false
    if (o.touch) this.on('touch', o.touch)
    if (o.hurt) this.on('hurt', o.hurt)
    if (o.death) this.on('death', o.death)
    this._snap()
    g._add(this)
  }

  /** The three.js object that shows it. Yours to change: add children, swap materials, anything. */
  get object(): Object3D { return this._ob }

  // ---- facing ----
  /** Heading in radians. 0 looks along +Z. */
  get yaw() { if (this._yaw !== null) return this._yaw; _v.set(0, 0, 1).applyQuaternion(this.quat); return yawOf(_v.x, _v.z) }
  set yaw(v: number) { if (Number.isNaN(v)) fail(`${this.label}.yaw was set to NaN.`, 'Check the values you pass to Math.atan2, or use e.face(target).'); this._yaw = v; this.quat.setFromAxisAngle(UP, v) }
  private _big = 0
  setRot(r: number | [number, number, number]) {
    const big = typeof r === 'number' ? Math.abs(r) : Math.max(...r.map(Math.abs))
    // Degrees are round numbers that come at once. Things that keep turning get there by small steps, or by time * speed.
    if (big > 9 && Math.abs(big - this._big) > 6.4 && (typeof r === 'number' ? [r] : r).every((v) => Math.abs(v / 15 - Math.round(v / 15)) < 1e-9)) warn(`rot ${JSON.stringify(r)} looks like degrees.`, 'Angles are radians: use deg(90) or Math.PI / 2.')
    this._big = big; if (typeof r === 'number') this.yaw = r
    else { this._yaw = null; this.quat.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')) }
    return this
  }
  /** The way it looks in the world, as a unit vector. */
  get forward() { return this._abroad(new Vector3(0, 0, 1)) }
  get right() { return this._abroad(new Vector3(-1, 0, 0)) }
  /** @internal its own direction as the world sees it: whatever carries it turns it as well */
  _abroad(v: Vector3) { v.applyQuaternion(this.quat); for (let p = this.parent; p; p = p.parent) v.applyQuaternion(p.quat); return v }
  /** @internal The yaw with which it looks at a place, also when carried; null where there is no telling. */
  _yawTo(target: Place) {
    toVec(target, _v); const at = this.parent ? this.place : this.pos, dx = _v.x - at.x, dz = _v.z - at.z; if (dx * dx + dz * dz < 1e-8) return null
    let a = yawOf(dx, dz); for (let p = this.parent; p; p = p.parent) a -= p.yaw; return a
  }
  /** Turns to look at a place. With a rate it turns smoothly; call it every step (10 is quick, 3 is slow). */
  face(target: Place, rate = 0, dt = 1 / 60) {
    const want = this._yawTo(target); if (want === null) return this
    this.yaw = rate ? dampAngle(this.yaw, want, rate, dt) : want
    return this
  }

  // ---- distances ----
  /** Where it is in the world, also when carried: pos counts from its carrier then. A copy. */
  get place(): Vector3 { return this.local(0, 0, 0) }
  /** @internal Where it is drawn now, in the world: between two steps, and also when it is carried. For whatever is drawn beside it, never for rules, and not to be kept or changed. */
  get drawnAt(): Vector3 { return this.parent ? this._ob.getWorldPosition(this._drawnAt ??= new Vector3()) : this._ob.position }
  private _drawnAt?: Vector3
  /** Metres to a place, ignoring height unless full is true. */
  dist(target: Place, full = false) { toVec(target, _v); const p = this.parent ? this.place : this.pos; return full ? _v.distanceTo(p) : Math.hypot(_v.x - p.x, _v.z - p.z) }
  /** Flat unit vector towards a place. */
  dirTo(target: Place, full = false) { const d = toVec(target).sub(this.parent ? this.place : this.pos); if (!full) d.y = 0; return d.lengthSq() > 1e-10 ? d.normalize() : d.set(0, 0, 0) }
  /** True when target is within the cone in front (angle is the full width, in radians). */
  sees(target: Place, range = 12, angle = 2) { return this.dist(target) <= range && this.forward.dot(this.dirTo(target)) >= Math.cos(angle / 2) }

  // ---- events ----
  /** Runs fn whenever the event happens to this entity. Returns a function that stops it. */
  on(event: EntityEvent, fn: (a: any, b: any, c?: any) => void) {
    if (typeof fn !== 'function') fail(`${this.label}.on('${event}') was given no function.`, `Example: e.on('${event}', (info) => …).`)
    if (!this._says?.includes(event)) misheard(event, `${this.label}.on`); let l = this.handlers.get(event); if (!l) this.handlers.set(event, l = []); l.push(fn)
    return () => { const i = l!.indexOf(fn); if (i >= 0) l!.splice(i, 1) }
  }
  emit(event: EntityEvent, a?: any, b: any = this, c?: any) {
    const l = this.handlers.get(event), { _echo: echo } = this.g
    if (l) for (const fn of [...l]) { const run = () => this.g.clock.own(() => guard(`${this.label} on '${event}'`, () => fn(a, b, c)), false); if (echo) echo(event, this, !!(fn as Shows).shows, run); else run() }
    this.g._emit(event, this, a, c)
  }
  /** @internal */ _has(event: string) { return this.handlers.has(event) }
  /** @internal its listeners, a list for each event */ get _ears() { return this.handlers.values() }

  // ---- health ----
  /** Takes health away, with knock-back and effects. Returns the damage done. */
  hurt(amount: number, o: HurtOptions = {}): number {
    if (typeof amount !== 'number' || Number.isNaN(amount)) fail(`${this.label}.hurt(${amount}) needs a number.`, 'Example: enemy.hurt(10, { from: hero, push: 6 }).')
    if (!this.alive || this.maxHp <= 0 && !this._has('hurt') && !o.weight || this.g._alone) return 0
    if (!o.force && (this.safe > 0 || (o.from?.team && o.from.team === this.team))) return 0
    const dir = o.from ? _v.copy(this.parent ? this.place : this.pos).sub(toVec(o.from)).setY(0).clone().normalize() : undefined
    const info: Hurt = { amount, from: o.from, dir, point: o.point, kind: o.kind, move: o.move, leaves: o.leaves, push: o.push, crit: o.crit, soft: o.soft, weight: o.weight }
    this._beforeHurt(info); this.emit('incoming', info)
    if (info.amount <= 0 && !info.blocked && !info.weight) return 0
    const last = this.lasts && this.hp - info.amount < 1; if (last) info.amount = Math.max(0, this.hp - 1)
    this.hp = Math.max(0, this.hp - info.amount)
    if (dir && info.push && ((this as any)._move || this.body?.kind === 'dynamic')) this.push(dir.multiplyScalar(info.push).setY(o.lift ?? Math.min(3, info.push * 0.3)))
    this.emit('hurt', info); this._afterHurt(info)
    if (last && !this._beaten) { this._beaten = true; this.emit('beaten', info) }
    if (this.hp <= 0 && this.maxHp > 0 && this.alive) this.die(info)
    return info.amount
  }
  /** @internal overridden by characters for blocking */ _beforeHurt(_info: Hurt) {}
  /** @internal what a hit looks like */ _afterHurt(info: Hurt) { this.g.flashEntity?.(this, info) }
  heal(amount: number) { if (!this.alive || this.g._alone) return; this.hp = clamp(this.hp + amount, 0, this.maxHp); if (this.hp > 1) this._beaten = false; this.emit('heal', amount) }
  /** Ends its life: runs death handlers, then removes it. Characters fall first. */
  die(info: Hurt = { amount: 0 }) { if (!this.alive || this.g._alone) return; this.alive = false; this.deaths++; this.emit('death', info); this.g.clock.own(() => this._afterDeath()) }
  /** @internal */ _afterDeath() { this.remove() }
  /** Adds speed: e.push([0, 8, 0]). */
  push(v: Vector3 | [number, number, number]) { this.vel.add(toSpeed(v, `${this.label}.push`, _v)) }

  // ---- family ----
  /** Carries another entity along with this one. */
  attach<T extends Entity>(child: T, offset: [number, number, number] = [0, 0, 0]): T {
    child.parent = this; this.children.push(child); this.object.add(child.object); child.pos.fromArray(offset); child._snap(); child._ob.position.copy(child.pos); return child
  }
  addTag(...t: string[]) { for (const x of t) { this.tags.add(x); this.g._retag(this) } return this }
  removeTag(...t: string[]) { for (const x of t) { this.tags.delete(x); this.g._retag(this) } return this }
  is(tag: string) { return this.tags.has(tag) }
  /** Gives its surface another colour: light, shade, texture and night stay as they are. Pass null to undo. */
  tint(c: Tint | null, amount = 1) { this._hue = c === null ? undefined : [c, amount]; this._dye(c, amount); return this }
  /** @internal */ _dye(c: Tint | null, amount: number) { this.g._tint(this, c, amount) }
  /** Lights it up for a moment, as when it is hit. Infinity holds it, null ends it. */
  flash(c: Tint | null = '#ffffff', amount = 0.85, seconds = 0.12) { this.g._flash(this, c, amount, seconds); return this }
  /** How old and neglected it looks: 0 new, 0.5 weathered, 1 a ruin with flaking paint, dirt, moss, rust. */
  wear(amount: number) { this.g._wear(this, amount); return this }
  /** Shows or hides it. */
  get visible() { return this._ob.visible }
  set visible(v: boolean) { this._ob.visible = v }
  /** Takes it out of the world at once. */
  remove() { this.g._remove(this) }
  /** World position of a point given relative to it. */
  local(x: number, y: number, z: number) { const v = new Vector3(x, y, z).applyQuaternion(this.quat).add(this.pos); for (let p = this.parent; p; p = p.parent) v.multiply(p.scale).applyQuaternion(p.quat).add(p.pos); return v }
  get label() { return `${this.constructor.name} "${this.name || [...this.tags][0] || '#' + this.id}"` }

  /** @internal It is there only in a glass, see Mirror.shows: nobody runs into it, nothing hits it. */ bodiless = false
  /** @internal */ _part(on: boolean) {
    if (on === this.bodiless) return; this.bodiless = on; const e = this as { weight?: number; _weight?: number }; if (e.weight !== undefined) if (on) { e._weight = e.weight; e.weight = 0 } else e.weight = e._weight ?? 1
    for (const c of this.body?.colliders ?? []) c.setEnabled(!on); this.g.physics.dirty = true
  }
  /** @internal the ground it rests on lies higher by so much */
  _raise(by: number) { this.pos.y += by; this._snap() }
  /** @internal jump to the current place without smoothing */
  _snap() { this._p0.copy(this.pos); this._q0.copy(this.quat); this._jump = true; if (this.body) this.body._put = true }
  /** @internal What a blow against something does to its own body, whoever listens to 'impact': speed in metres per second. */ _met?(i: { other?: Entity; speed: number }): void
  /** @internal A step begins: from here to where it is at the end of it it is drawn. */ _keep() { const p = this._p0, at = this._pos, q = this._q0 as any, turn = this.quat as any; p.x = at.x; p.y = at.y; p.z = at.z; q._x = turn._x; q._y = turn._y; q._z = turn._z; q._w = turn._w /* there may be thousands of them */ }
  /** @internal Was it put somewhere else for this picture than for the last one? What rests costs nothing. */ _moved = true
  /** @internal A batch draws it, so its own object is empty: nobody walks past that in the scene until something hangs on it, or until it has its shape back. */
  _aside() { const ob = this._ob, all = this.g.scene.children; ob.matrixAutoUpdate = false; if (all[all.length - 1] !== ob) return; all.pop(); ob.addEventListener('childadded', this._back) }
  /** @internal */ readonly _back = () => { const ob = this._ob, { scene } = this.g; ob.removeEventListener('childadded', this._back); ob.matrixAutoUpdate = true; if (ob.parent === scene && !scene.children.includes(ob)) scene.children.push(ob) }
  /** @internal For whoever wants to see or measure what a batch draws: one like it, as it was made, in its own axes and without its scale. Nothing if its own object shows it. */ _alone(): Object3D | undefined { return undefined }
  /** @internal A batch shows it there in the next picture, and where it is again in the one after that. */ _lend(_to: Matrix4) {}
  /** @internal draws between the last two steps */
  _place(alpha: number) {
    const { _ob: ob, _pos: pos, _scale: scale, quat } = this, rests = this._jump || this._p0.equals(pos) && this._q0.equals(quat); this._moved = !(rests && ob.position.equals(pos) && ob.quaternion.equals(quat) && ob.scale.equals(scale)); if (!this._moved) return
    // What has come to rest gets the very numbers of the rules: half way between two that are the same they are rounded, and it would count as moved for ever.
    if (rests || this._p0.distanceToSquared(pos) > 25) ob.position.copy(pos), ob.quaternion.copy(quat)
    else ob.position.lerpVectors(this._p0, pos, alpha), ob.quaternion.slerpQuaternions(this._q0, quat, alpha)
    ob.scale.copy(scale)
  }
  /** Where each part of it was when it was made. */ private _parts?: Map<Object3D, Matrix4>
  /** @internal All of it is there, as it was made: the step is over that brought it into the world, and no picture has shown it yet. */
  _whole() { const { _ob: ob } = this; if (this.actor || !ob.children.length) return; const all = this._parts = new Map<Object3D, Matrix4>(); ob.traverse((o) => { if (o === ob) return; if (o.matrixAutoUpdate) o.updateMatrix(); all.set(o, o.matrix.clone()) }) }
  /** @internal For a rule that measures what is drawn: while look runs it is where the rules have it, with its parts as they were made and without whoever rides on it. A picture shows it between two steps, has turned its sails or its wheels and moves the riders: on every machine otherwise. */
  _true<T>(look: (ob: Object3D) => T): T {
    const back: (() => void)[] = []; let r: Entity = this; while (r.parent) r = r.parent; const { _ob: root } = r
    this._parts?.forEach((made, o) => { const { matrix, matrixAutoUpdate: auto } = o; o.matrix = made; o.matrixAutoUpdate = false; back.push(() => { o.matrix = matrix; o.matrixAutoUpdate = auto }) })
    for (const { actor, _ob: o } of this.children) if (actor && o.parent) { const seat = o.parent, { children } = seat; seat.children = children.filter((x) => x !== o); back.push(() => { seat.children = children }) }
    root.position.copy(r.pos); root.quaternion.copy(r.quat); root.scale.copy(r.scale); root.updateMatrixWorld(true); const got = look(this._ob)
    if (back.length) { while (back.length) back.pop()!(); root.updateMatrixWorld(true) } return got
  }
}
