// The moves of platform games, the same for characters, creatures and heroes of one's own: sliding down walls and jumping off them,
// hanging on ledges, gliding, pounding, sliding, dashing, and getting about on ladders, ropes and rails. It runs in steps and reads
// nothing but the player's input, so it is the same on every machine. How a body looks while it does this is up to the body.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import type { CameraMode, CameraOptions } from '../render/camera'
import { fail, suggest, warn } from '../core/errors'
import { clamp, dampAngle, wrapAngle, yawOf, type Tint } from '../core/math'
import { GROUPS } from '../physics/physics'
import type { Mover } from './controller'
/** Leaps that came from the player's button: let go early and they end lower. Whoever is thrown by the game or a spring gets all of it. */
export const PRESSED = new Set(['air', 'wall', 'slide', 'rail', 'rope', 'ladder'])

/** Views in which walls may stand between the camera and the hero. */
export const ABOVE = new Set(['top', 'iso', 'group', 'side'])
export type Skill = 'wall' | 'ledge' | 'glide' | 'pound' | 'slide' | 'stomp'
/** What a hero is doing now. */
export type Doing = 'stand' | 'walk' | 'run' | 'crouch' | 'jump' | 'fall' | 'swim' | 'dash' | 'wall' | 'hang' | 'pull' | 'climb' | 'rope' | 'rail' | 'zip' | 'hook' | 'swing' | 'glide' | 'pound' | 'slide' | 'dead'
/** @internal What takes a body along in a way of its own, as the rope of a hook does (kit/hook.ts). It is asked before any move that stands here. */
export interface Tow {
  /** Reads the player's buttons for this step. True: jumping, rolling and dashing are taken care of. */ read(p: Player): boolean
  /** One step. True: the body has been moved. */ step(dt: number): boolean
  /** Lets go of the body, which has died, sits down, or does something else. */ drop(): void
  /** The way up along the rope it hangs on, for show. */ up?(out: Vector3): Vector3
}
export interface SkillsOptions {
  /** Slides down walls it leans on, and jumps off them. */
  wall?: boolean
  /** Hangs on edges, pulls itself up, moves along them. */
  ledge?: boolean
  /** Press jump again in the air and hold it: sails down slowly. A number is the most seconds for each flight. */
  glide?: boolean | number
  /** Crouch in the air: crashes down. A number is the damage it does around it (true: 20). */
  pound?: boolean | number
  /** Crouch while running: slides under low things and on into a long jump. */
  slide?: boolean
  /** Landing on enemies hurts them and bounces it up. A number is the damage (true: 20). */
  stomp?: boolean | number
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
  /** Moves of platform games: ['wall', 'ledge', 'glide', 'pound', 'slide', 'stomp'], or true for all. Change them while playing: hero.skills.glide = true. */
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
/** What the moves need to know about a body. Characters, creatures and heroes have it. */
export interface Nimble extends Entity {
  readonly mover?: Mover; readonly height: number; readonly radius: number
  speed: number; walkSpeed: number; sprintSpeed: number; jumpHeight: number; jumps: number; pace: number; rooted: number; strafe: boolean
  player?: Player; readonly grounded: boolean; readonly pacing: number; crouching?: boolean; readonly swimming?: boolean; blocking?: boolean
  readonly skills: Skills; readonly steers?: boolean
  /** Where it wants to go, length 0..1. */ readonly wish: Vector3
  /** Leaves the ground. */ jumpUp(height?: number, how?: string): boolean
  /** Has all its jumps again. */ _fresh(): void
  /** How high its hands reach, in body heights. */ readonly _reach: number
  /** The same for a line it hangs from by a strap, where its arms are shorter than its head. */ readonly _strap?: number
}
/** Something to climb: a ladder or a rope. */
export interface Climbable { e: Entity; kind: 'climb' | 'rope'; /** Metres of it. */ h: number; /** The way it faces. */ out: Vector3; w: number; /** A place on it, so far from its foot (ladder) or its top (rope). */ at(s: number, out: Vector3): Vector3; swing?: { x: number; z: number; vx: number; vz: number; rider?: Entity; pushX: number; pushZ: number } }
/** Something to grind along. */
export interface Track { e: Entity; hang: boolean; closed: boolean; length: number; lo: Vector3; hi: Vector3; points: Vector3[]; step: number; speed: number; at(s: number, out: Vector3): Vector3; along(s: number, out: Vector3): Vector3 }
const gear = new WeakMap<Game, { climb: Climbable[]; rails: Track[] }>()
export const gearOf = (g: Game) => { let x = gear.get(g); if (!x) gear.set(g, x = { climb: [], rails: [] }); return x }

const NAMES: Skill[] = ['wall', 'ledge', 'glide', 'pound', 'slide', 'stomp']
const _a = new Vector3(), _b = new Vector3(), _n = new Vector3(), _t = new Vector3()

export class Skills implements SkillsOptions {
  wall = false; ledge = false; glide: boolean | number = false; pound: boolean | number = false; slide = false; stomp: boolean | number = false
  /** Colour of the cloth it glides under. People have one by themselves (false: none); your own models get one when you set a colour. */ glider?: Tint | false
  /** Dashes before it must land again. */ dashes = 1
  /** The special move it is making, or nothing. */ state: Doing | '' = ''
  /** Seconds since that began. */ t = 0
  /** Seconds a pull-up or a dash takes. */ span = 0
  /** Which way it leans on a rail or a wall: -1 to 1. */ tilt = 0
  /** How fast it climbs or slides along. */ rate = 0
  /** @internal turns of the body for show, set when it flips */ flips = 0
  /** @internal */ tow?: Tow; /** @internal Seconds for which a flight keeps the speed it began with: the stick bends its way and hardly brakes it. */ keep = 0
  private left = 1; private cool = 0; private again = 0; private stick = 0; private lock = 0; private air = 0; private armed = false; private leap = 0; private same = new Vector3(); private wallAt = -9; private pressed = 0; private dust = 0
  private n = new Vector3(); private from = new Vector3(); private to = new Vector3(); private v = new Vector3(); private host?: Entity; private hostAt = new Vector3(); private s = 0; private climb?: Climbable; private rail?: Track; private mx = 0; private my = 0; private hold = false; private low = false; private tall = 0; private was = new Vector3()
  constructor(readonly e: Nimble, o: HeroOptions, where: string) {
    const s = o.skills; if (Array.isArray(s)) for (const n of s) { if (!NAMES.includes(n)) fail(`${where}: there is no skill "${n}".`, `${suggest(String(n), NAMES)} Jumping, dashing and rolling need no skill: list them in controls.`); this[n] = true as never }
    else if (s === true) for (const n of NAMES) this[n] = true as never; else if (s) Object.assign(this, s)
    this.dashes = this.left = o.dashes ?? 1; const cam = typeof o.camera === 'string' ? o.camera : o.camera ? o.camera.mode : undefined
    this.plane = o.plane === undefined ? cam === 'side' ? 'x' : undefined : o.plane || undefined
    if (o.control && (this.pound || this.slide) && !this.plane && !this.has('crouch')) warn(`${where}: 'pound' and 'slide' are made with the crouch action, which this game does not have.`, "Add it: game({ controls: ['jump', 'crouch', … ] }).")
  }
  private _plane?: 'x' | 'z'
  /** Moves only along this axis. */
  get plane() { return this._plane } set plane(p: 'x' | 'z' | undefined) { this._plane = p; if (this.e.mover) this.e.mover.plane = p }
  private has(a: string) { return this.e.g.inputs.index.has(a) }
  /** Is it in the middle of a move that is not plain walking, jumping or falling? */
  get special() { return this.state !== '' }
  get doing(): Doing {
    const e = this.e; if (!e.alive) return 'dead'; if (this.state) return this.state; if (e.swimming) return 'swim'
    if (!e.grounded && (e.mover?.air ?? 0) > 0.05) return e.vel.y > 0.5 ? 'jump' : 'fall'
    const s = e.pacing; return e.crouching ? 'crouch' : s < 0.25 ? 'stand' : s > (e.walkSpeed + e.speed) / 2 ? 'run' : 'walk'
  }
  /** @internal Balls and those that hover have no use for walls and ledges. */ get floats() { const o = (this.e as any).walker?.o; return !!o && (o.ball || o.hover > 0) }
  /** @internal The way up along the rope it hangs on, for show. */ _up(out: Vector3) { if (this.state === 'swing' && this.tow?.up) return this.tow.up(out); const w = this.climb?.swing; return w ? out.set(-Math.sin(w.x), Math.sqrt(Math.max(0.05, 1 - Math.sin(w.x) ** 2 - Math.sin(w.z) ** 2)), -Math.sin(w.z)) : out.set(0, 1, 0) }
  /** Lets go of whatever it holds on to. */
  stop() { if (this.state) this.set('') }
  private set(s: Doing | '') {
    if (s === this.state) return; const was = this.state, m = this.e.mover; this.state = s; this.t = 0; this.rate = 0; if ((was === 'hook' || was === 'swing') && s !== 'hook' && s !== 'swing') this.tow?.drop()
    if (was === 'climb' || was === 'rope') { if (this.climb?.swing?.rider === this.e) this.climb.swing.rider = undefined; this.climb = undefined; this.again = 0.35 }
    if (was === 'rail' || was === 'zip') { this.rail = undefined; this.again = 0.3 } if (was === 'hang') this.again = 0.28
    if (m && s) m.carry.set(0, 0, 0); if (was === 'glide' && !s) this.e.emit('glide', false); if (s && s !== 'pull' && s !== 'hook' /* that one is told with what it holds on to */) this.e.emit(s, s === 'glide' ? true : undefined)
  }

  /** @internal What takes it along says what it is doing now; '' lets it go, with all its jumps and dashes. */
  _as(s: Doing | '') { if (s && !this.state) this.up(); this.set(s); this.e._fresh(); this.left = this.dashes; this.air = 0; this.armed = false; this.same.set(0, 0, 0) }

  /** Reads the player's wishes for this step. Returns true if jumping, rolling and dashing are taken care of. */
  read(p: Player): boolean {
    const e = this.e, i = p.input, w = e.wish; this.mx = i.move.x; this.my = i.move.y; this.hold = this.has('jump') && i.down('jump')
    if (this.plane) { const k = this.plane; w[k === 'x' ? 'z' : 'x'] = 0; const v = w[k]; w[k] = Math.abs(v) < 0.2 ? 0 : clamp(v * 1.35, -1, 1) }
    const crouch = this.has('crouch'), low = crouch && i.down('crouch') || !crouch && !!this.plane && this.my < -0.6, fell = low && !this.low; this.low = low
    if (this.floats) return false; if (this.tow?.read(p)) return true; if (e.rooted > 0 && !this.state) return false
    const jump = () => this.has('jump') && e.jumpHeight > 0 && i.pressed('jump', 0.13), m = e.mover; if (!m) return false
    if (this.has('dash') && this.state !== 'pull' && this.state !== 'pound' && i.pressed('dash', 0.12)) this.dash()
    switch (this.state) {
      case 'wall': if (jump()) this.kick(); else if (fell) { this.set(''); this.again = 0.3 } return true
      case 'hang': {
        const to = w.dot(this.n); this.stick = to < -0.4 || this.my > 0.6 && Math.abs(this.mx) < 0.6 ? this.stick + 1 / 60 : 0
        if (this.t > 0.1 && i.pressed('jump', 0.13)) { if (to > 0.4) this.kick(); else this.pull() } else if (this.t > 0.1 && (fell || this.my < -0.7 && this.t > 0.25)) this.set(''); else if (this.stick > 0.2) this.pull()
        return true
      }
      case 'climb': case 'rope': if (jump()) this.off(); else if (fell && this.t > 0.2) this.set(''); return true
      case 'rail': case 'zip': if (jump()) { const v = this.v.clone(); this.set(''); e.vel.copy(v); e.jumpUp(e.jumpHeight, 'rail'); e.vel.y += Math.max(0, v.y) } else if (fell && this.t > 0.2 && this.rail?.hang) this.set(''); return true
      case 'slide': if (this.has('jump') && !this.roof() && i.pressed('jump', 0.13)) { const k = Math.max(1, Math.min(1.35, e.pacing / e.speed)), x = e.vel.x, z = e.vel.z; this.set(''); this.up(); e.jumpUp(e.jumpHeight * 0.9, 'slide'); e.vel.x = x * k; e.vel.z = z * k; this.lock = 0.35 } return true
      case 'pull': case 'pound': case 'dash': return true
      case 'glide': if (!this.hold) this.set(''); else if (fell) { this.set(''); if (this.pound) this.crash() } return true
    }
    if (e.swimming) return false
    if (m.grounded) {
      if (this.plane && this.hold && this.my < -0.6 && m.ground?.data.through !== undefined && i.pressed('jump', 0.13)) { m.drop = 0.22; m.grounded = false; m.free = 0.05; e.pos.y -= 0.03; return true }
      if (fell && this.slide && e.pacing > e.speed * 0.7 && !(this.plane && m.ground?.data.through !== undefined && !crouch)) { const k = Math.max(e.pacing, Math.min(e.pacing * 1.45, e.sprintSpeed * 1.25)) / e.pacing; e.vel.x *= k; e.vel.z *= k; this.set('slide'); e.g.sfx?.('skid', { at: e, volume: 0.3 }); return true }
    } else if (m.air > 0.1 || m.free > 0) {
      if (fell && this.pound && m.air > 0.08) { this.crash(); return true }
      // A wall within reach counts for a moment, also before and after touching it.
      if (this.wall && this.again <= 0 && m.air > 0.1 && i.pressed('jump')) { if (this.beside()) { i.pressed('jump', 1); this.kick(); return true } this.pressed = 0.12 }
      if (this.wall && this.pressed > 0) { this.pressed -= 1 / 60; if (this.beside()) { this.pressed = 0; this.kick(); return true } }
      if (this.glide && i.pressed('jump')) this.armed = true
    }
    if (this.again <= 0 && (this.my > 0.5 || !m.grounded || this.my < -0.5) && this.grab()) return true
    return false
  }

  /** Is there a wall to jump off beside it? Its direction goes to n. */
  private beside(): boolean {
    const { e, was } = this, m = e.mover!; if (e.g.time - this.wallAt < 0.13) { this.n.copy(was); return true }
    const y = e.pos.y + e.height * 0.45, r = e.radius + 0.22, dirs: [number, number][] = this.plane === 'z' ? [[0, 1], [0, -1]] : this.plane ? [[1, 0], [-1, 0]] : e.wish.lengthSq() > 0.1 ? [[e.wish.x, e.wish.z], [-e.wish.x, -e.wish.z]] : [[Math.sin(e.yaw), Math.cos(e.yaw)]]
    for (const [x, z] of dirs) { const l = Math.hypot(x, z), h = this.cast(e.pos.x, y, e.pos.z, x / l, 0, z / l, r); if (h && Math.abs(h.normal.y) < 0.3) { this.n.set(h.normal.x, 0, h.normal.z).normalize(); return true } }
    void m; return false
  }
  private cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
    const { e } = this, P = e.g.physics, R = P.R; P.flush()
    return P.world.castRayAndGetNormal(new R.Ray({ x, y, z }, { x: dx, y: dy, z: dz }), max, true, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, e.body?.rb, (c) => { const o = P.owners.get(c.handle); return !o || o.body?.kind !== 'dynamic' && !(o as any).actor && o.data.through === undefined })
  }
  /** Height of the floor near a height at x, z, one-way platforms included. */
  private floor(x: number, y: number, z: number) { const { e } = this, P = e.g.physics, R = P.R, h = P.world.castRay(new R.Ray({ x, y: y + 0.55, z }, { x: 0, y: -1, z: 0 }), 1, true, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, e.body?.rb); return h && h.timeOfImpact > 0.01 ? y + 0.55 - h.timeOfImpact + 0.005 : undefined }
  private owner(h: { collider: { handle: number } }) { return this.e.g.physics.owners.get(h.collider.handle) }
  /** Jumps off a wall. */
  private kick() {
    const e = this.e, n = this.n, g = e.g, again = this.same.dot(n) > 0.9; this.set(''); this.same.copy(n); e._fresh(); this.left = this.dashes; this.air = 0
    e.jumpUp(e.jumpHeight * (again ? 0.5 : 0.95), 'wall'); const v = Math.max(6, e.speed * 1.12); e.vel.x = n.x * v; e.vel.z = n.z * v; if (!e.strafe) e.yaw = yawOf(n.x, n.z); this.lock = 0.25; this.again = 0.1; this.wallAt = -9
    g.fx?.('step', _a.set(e.pos.x - n.x * e.radius, e.pos.y + e.height * 0.2, e.pos.z - n.z * e.radius), { amount: 1.5 })
  }
  /** Looks for an edge at the height of its hands and takes hold of it. */
  private edge(): boolean {
    const e = this.e, m = e.mover!, w = e.wish; if (e.vel.y > 2) return false
    if (m.wall) _n.copy(m.wallNormal); else if (w.lengthSq() > 0.1) _n.copy(w).normalize().negate(); else return false
    if (w.dot(_n) > (this.state === 'wall' ? 0.3 : -0.25)) return false
    const H = e.height, top = this.top(_n, H * 1.2); if (top === undefined) return false; const rel = top - e.pos.y
    if (rel < H * 0.55 || rel > H * 1.12) return false
    const face = this.cast(e.pos.x, top - 0.12, e.pos.z, -_n.x, 0, -_n.z, e.radius + 0.35); if (!face || Math.abs(face.normal.y) > 0.3) return false
    this.n.set(face.normal.x, 0, face.normal.z).normalize(); this.host = this.owner(face); if (this.host) this.hostAt.copy(this.host.pos)
    const gap = face.timeOfImpact - e.radius * 0.96, y = top - H * e._reach, was = e.pos.y; e.pos.x -= _n.x * gap; e.pos.z -= _n.z * gap; e.pos.y = y; m.lift = clamp(was - y, -0.7, 0.7); this.s = top; this.set('hang'); this.stick = 0; e.vel.set(0, 0, 0); e._fresh(); this.left = this.dashes; this.air = 0; this.armed = false; this.same.set(0, 0, 0)
    e.g.sfx?.('land', { at: e, volume: 0.25 }); return true
  }
  /** Height of the top of the wall in front, if it ends within reach and there is room above it. n points away from the wall. */
  private top(n: Vector3, reach: number, room = 0.75): number | undefined {
    const e = this.e, k = e.radius + 0.2, x = e.pos.x - n.x * k, z = e.pos.z - n.z * k, y = e.pos.y + reach, h = this.cast(x, y, z, 0, -1, 0, reach - 0.04); if (!h || h.timeOfImpact < 1e-3 || h.normal.y < 0.7) return undefined
    const t = y - h.timeOfImpact; return this.cast(e.pos.x, t + 0.12, e.pos.z, -n.x, 0, -n.z, k + e.radius) || this.cast(x, t + 0.05, z, 0, 1, 0, e.height * room) ? undefined : t
  }
  /** Up over the edge. */
  private pull() { const e = this.e, n = this.n, k = e.radius * 2 + 0.12; this.from.copy(e.pos); this.to.set(e.pos.x - n.x * k, this.s + 0.01, e.pos.z - n.z * k); this.set('pull'); this.span = clamp((this.to.y - e.pos.y) * 0.24, 0.16, 0.42); e.emit('pull'); e.g.sfx?.('footstep_' + (this.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 }) }
  /** Off a ladder or a rope with a jump. */
  private off() {
    const e = this.e, c = this.climb!, w = c.swing, side = e.wish.lengthSq() > 0.1; if (w) { const L = this.s, top = e.speed * 1.7, x = clamp(w.vx * L, -top, top), z = clamp(w.vz * L, -top, top); this.set(''); e.jumpUp(e.jumpHeight * 0.75, 'rope'); e.vel.x = x + e.wish.x * 2; e.vel.z = z + e.wish.z * 2; if (this.plane) e.vel[this.plane === 'x' ? 'z' : 'x'] = 0; this.lock = 0.45 }
    else { const o = c.out; this.set(''); e.jumpUp(e.jumpHeight * (side ? 0.75 : 0.55), 'ladder'); const x = side ? e.wish.x : this.plane ? 0 : o.x, z = side ? e.wish.z : this.plane ? 0 : o.z; e.vel.x = x * e.speed * 0.9; e.vel.z = z * e.speed * 0.9; if (side || !this.plane) e.yaw = yawOf(x, z); this.lock = 0.15 }
  }
  /** Takes hold of a ladder or a rope it is at. */
  private grab(): boolean {
    const e = this.e, g = e.g, m = e.mover!, list = gearOf(g).climb; if (!list.length || e.vel.y > 7 && !this.my) return false
    for (const c of list) {
      if (!c.e.alive) continue; const mid = e.pos.y + e.height * 0.62, p = c.e.pos
      if (c.kind === 'rope') {
        const s = clamp(p.y - mid, 0.3, c.h), at = c.at(s, _a); if (Math.abs(p.y - mid - s) > 0.75 || m.grounded && this.my < 0.5) continue; const dx = e.pos.x - at.x, dz = e.pos.z - at.z; if (dx * dx + dz * dz > (e.radius + 0.4) ** 2) continue
        const w = c.swing!; if (w.rider?.alive) continue; w.rider = e; this.s = clamp(c.h > s ? s : c.h, 0.4, c.h - 0.1); w.vx += e.vel.x / Math.max(1.5, this.s) * 0.85; w.vz += e.vel.z / Math.max(1.5, this.s) * 0.85; this.climb = c; this.set('rope'); this.climb = c
      } else {
        const up = e.pos.y - p.y; if (up < -0.6 || up > c.h + 0.12) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, o = c.out, d = dx * o.x + dz * o.z, side = Math.abs(dx * o.z - dz * o.x); if (side > c.w / 2 + e.radius * 0.6 || Math.abs(d) > e.radius + 0.75) continue
        const towards = this.plane ? this.my > 0.5 : -e.wish.dot(o), atTop = up > c.h - 0.4; if (!this.plane && !m.grounded && d < -0.1) continue
        if (m.grounded ? !(atTop ? this.my < -0.5 && (this.plane || e.wish.dot(o) > 0.4) : this.plane ? this.my > 0.5 : (towards as number) > 0.5 && d > 0) : !(this.plane ? this.my > 0.4 || this.my < -0.4 && up > 0.8 : (towards as number) > 0.3 || atTop && e.vel.y < 0 && up > 0.5)) continue
        this.s = clamp(up, 0, c.h - 0.05); this.climb = c; this.set('climb'); this.climb = c; if (atTop && m.grounded) this.s = c.h - 0.35
      }
      e.vel.set(0, 0, 0); m.free = 0.1; m.grounded = false; e._fresh(); this.left = this.dashes; this.air = 0; this.armed = false; this.same.set(0, 0, 0); g.sfx?.('land', { at: e, volume: 0.2 }); return true
    }
    return false
  }
  /** Lands on a rail under its feet, or catches a line over its head. */
  private mount(): boolean {
    const e = this.e, m0 = e.mover!, list = gearOf(e.g).rails, p = e.pos; if (!list.length || this.again > 0) return false
    for (const r of list) {
      if (!r.e.alive) continue; const y = p.y + (r.hang ? e.height * (e._strap ?? e._reach) : 0); if (p.x < r.lo.x - 1 || p.x > r.hi.x + 1 || p.z < r.lo.z - 1 || p.z > r.hi.z + 1 || y < r.lo.y - 1 || p.y > r.hi.y + 1 || !r.hang && e.vel.y > 1) continue
      let best = 0.75, k = -1; const near = 0.42 + e.radius * 0.5; for (let i = 0; i < r.points.length; i++) { const q = r.points[i], dy = r.hang ? q.y - clamp(q.y, p.y + e.height * 0.4, y) : q.y - y, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near + r.step && Math.abs(dy) < 0.5 + Math.max(0, -e.vel.y / 60) && d + Math.abs(dy) < best + r.step) { best = d + Math.abs(dy) - r.step; k = i } }
      if (k < 0) continue; this.s = k * r.step; r.along(this.s, _t); let v = e.vel.x * _t.x + e.vel.z * _t.z; if (Math.abs(v) < 1) v = (e.wish.x * _t.x + e.wish.z * _t.z || Math.sin(e.yaw) * _t.x + Math.cos(e.yaw) * _t.z) >= 0 ? 1 : -1
      // Nobody means to leave by the end they have just come on at.
      if (!r.closed && (v < 0 ? this.s < 2.5 : this.s > r.length - 2.5) && r.length > 5) { if (Math.abs(v) > r.speed * 1.2) continue; v = -v }
      this.rail = r; this.rate = 0; this.set(r.hang ? 'zip' : 'rail'); this.rail = r; if (r.hang) m0.lift = clamp(p.y - (r.points[k].y - e.height * (e._strap ?? e._reach)), -0.7, 0.7); this.rate = Math.sign(v) * Math.max(Math.abs(v), r.speed * 0.75); this.v.copy(_t).multiplyScalar(this.rate); e._fresh(); this.left = this.dashes; this.air = 0; this.armed = false; this.same.set(0, 0, 0); e.g.sfx?.('clank', { at: e, volume: 0.35 }); return true
    }
    return false
  }
  /** Dashes: along the ground, or in the air; in side-scrollers eight ways. */
  dash(): boolean {
    const e = this.e, g = e.g, m = e.mover; if (this.cool > 0 || !m || !e.alive) return false; const air = !m.grounded && !this.state; if (air && this.left <= 0) return false
    const d = this.v.set(e.wish.x, 0, e.wish.z); if (this.plane && (Math.abs(this.my) > 0.4 && !m.grounded || this.my > 0.4)) d.set(this.plane === 'x' ? Math.sign(Math.abs(e.wish.x) > 0.3 ? e.wish.x : 0) : 0, Math.sign(this.my), this.plane === 'z' ? Math.sign(Math.abs(e.wish.z) > 0.3 ? e.wish.z : 0) : 0)
    if (d.lengthSq() < 0.05) { if (this.state === 'wall' || this.state === 'hang') d.copy(this.n); else d.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)) } d.normalize(); if (!m.grounded) this.left--
    this.up(); this.set(''); this.span = 0.17; this.cool = 0.42; this.set('dash'); this.v.copy(d); this.lock = 0; e.safe = Math.max(e.safe, 0.2); if (!e.strafe && Math.abs(d.x) + Math.abs(d.z) > 0.1) e.yaw = yawOf(d.x, d.z)
    g.sfx?.('dash', { at: e, volume: 0.5 }); (g as any).ghost?.(e, { count: 4, every: 0.045, seconds: 0.28, color: e.player?.color ?? '#9fd8ff' }); if (m.grounded) g.fx?.('dash', e.pos, { scale: e.height * 0.6, sfx: false }); m.free = 0.05; return true
  }
  private crash() { this.set('pound'); this.span = 0.2; this.flips++; this.e.vel.set(0, 0, 0); this.e.g.sfx?.('whoosh', { at: this.e, volume: 0.5 }) }
  /** Something right above its head? Then it stays down. */
  private roof() { const e = this.e, h = this.tall || e.height; return !!this.cast(e.pos.x, e.pos.y + 0.3, e.pos.z, 0, 1, 0, h - 0.3) }
  /** Makes itself small, or stands up again if there is room. Returns whether it is small. */
  duck(on: boolean) { const m = this.e.mover; if (!m) return on; if (on) { if (!this.tall) { this.tall = m.s.height; m.s.height = Math.max(m.s.radius * 2.02, this.tall * 0.52) } } else if (this.tall && !this.roof()) this.up(); return !!this.tall }
  private up() { const m = this.e.mover; if (this.tall && m) m.s.height = this.tall; this.tall = 0 }

  /** One step. Returns true when the body has been moved here, false when it walks, jumps and falls as usual. */
  step(dt: number): boolean {
    const e = this.e, m = e.mover, v = e.vel; if (!m) return false; this.t += dt; this.cool -= dt; this.again -= dt; this.lock -= dt; this.leap -= dt; if (this._plane !== m.plane) m.plane = this._plane
    if (this.tow && e.alive && !e.parent && !this.floats && this.tow.step(dt)) return true
    if (!e.alive || e.parent || e.swimming || this.floats) { if (this.state) this.set(''); this.up(); this.keep = 0; return false }
    if (m.grounded) { this.left = this.dashes; this.air = 0; this.armed = false; this.same.set(0, 0, 0) }
    if (this.state && this.state !== 'dash' && this.state !== 'pull' && e.rooted > 0.3 && e.player) this.set('')
    switch (this.state) {
      case 'wall': {
        const n = this.n, h = this.cast(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, -n.x, 0, -n.z, e.radius + 0.3), press = e.wish.dot(n); this.stick = press < -0.2 ? 0 : this.stick + dt
        if (!h || this.stick > 0.14 || m.grounded || this.edge()) { if (this.doing !== 'hang') { this.wallAt = e.g.time; this.was.copy(n); this.set(''); return false } return true }
        n.set(h.normal.x, 0, h.normal.z).normalize(); const top = this.my < -0.5 ? 8 : 2.7; v.x = -n.x * 1.5; v.z = -n.z * 1.5; v.y = v.y > 0 ? v.y - e.g.physics.gravity * m.heavy * dt : Math.max(-top, v.y - 14 * dt); if (v.y < -top) v.y = Math.min(-top, v.y + 60 * dt)
        this.rate = -v.y; m.free = 0; m.move(dt); this.turn(-n.x, -n.z, dt); if ((this.dust -= dt) < 0 && v.y < -1) { this.dust = 0.1; e.g.fx?.('step', _a.set(e.pos.x - n.x * e.radius, e.pos.y + e.height * 0.75, e.pos.z - n.z * e.radius), { amount: 0.5, scale: 0.6 }) } this.was.copy(n); this.wallAt = e.g.time; return true
      }
      case 'hang': {
        const n = this.n, h = this.host; if (h) { if (!h.alive) { this.set(''); return false } const x = h.pos.x - this.hostAt.x, y = h.pos.y - this.hostAt.y, z = h.pos.z - this.hostAt.z; e.pos.x += x; e.pos.y += y; e.pos.z += z; this.s += y; this.hostAt.copy(h.pos) }
        v.set(0, 0, 0); this.rate = 0; const along = this.plane ? 0 : e.wish.x * n.z - e.wish.z * n.x
        if (Math.abs(along) > 0.4 && this.t > 0.15) { const d = Math.sign(along) * 1.5 * dt, x = n.z * d, z = -n.x * d; e.pos.x += x * 14; e.pos.z += z * 14; const t = this.top(n, e.height * (e._reach + 0.25), 0); e.pos.x -= x * 13; e.pos.z -= z * 13; if (t === undefined || Math.abs(t - this.s) > 0.12) { e.pos.x -= x; e.pos.z -= z } else this.rate = Math.sign(along) }
        m.grounded = false; m.air = 0.2; this.settle(dt); this.turn(-n.x, -n.z, dt, 30); return true
      }
      case 'pull': {
        const h = this.host; if (h?.alive) { _a.copy(h.pos).sub(this.hostAt); this.from.add(_a); this.to.add(_a); this.hostAt.copy(h.pos) }
        const k = clamp(this.t / this.span), y = clamp(k / 0.72), f = clamp((k - 0.4) / 0.6); e.pos.set(this.from.x + (this.to.x - this.from.x) * f * f, this.from.y + (this.to.y - this.from.y) * (1 - (1 - y) ** 2), this.from.z + (this.to.z - this.from.z) * f * f); v.set(0, 0, 0); m.air = 0; m.grounded = k >= 1; if (k >= 1) { m.free = 0; e.pos.copy(this.to); this.set(''); v.copy(e.wish).multiplyScalar(e.speed * 0.5) } return true
      }
      case 'climb': {
        const c = this.climb!, o = c.out; if (!c.e.alive) { this.set(''); return false } let go = Math.abs(this.my) > 0.3 ? this.my : this.plane ? 0 : -e.wish.dot(o); if (Math.abs(go) < 0.25) go = 0; const rate = go * (go > 0 ? 3.4 : 4.6); this.rate = rate; this.s += rate * dt
        if (this.s >= c.h) { // over the top: on to what is there, or it stays on the last rung
          const up = this.to.set(c.e.pos.x, c.e.pos.y + c.h, c.e.pos.z); if (this.plane) up.set(e.pos.x, up.y, e.pos.z); else up.addScaledVector(o, -(e.radius + 0.3)); const f = this.floor(up.x, up.y, up.z)
          if (f !== undefined) { this.from.copy(e.pos); this.to.y = f; this.host = undefined; this.set('pull'); this.span = this.plane ? 0.14 : 0.3; return true } this.s = c.h; this.rate = 0
        }
        if (this.plane && this.t > 0.15 && Math.abs(this.my) < 0.4 && e.wish.lengthSq() > 0.2) { // a floor beside it, at about this height
          const k = c.w / 2 + e.radius + 0.35, x = e.pos.x + e.wish.x * k, z = e.pos.z + e.wish.z * k, f = this.floor(x, e.pos.y, z); if (f !== undefined && !this.cast(x, f + 0.1, z, 0, 1, 0, e.height * 0.9)) { this.from.copy(e.pos); this.to.set(x, f, z); this.host = undefined; this.set('pull'); this.span = 0.2; this.turn(e.wish.x, e.wish.z, 1); return true }
        }
        if (this.s <= 0 && go < 0) { this.set(''); return false } this.s = Math.max(0, this.s)
        const k = 1 - Math.exp(-18 * dt), tx = c.e.pos.x + (this.plane ? 0 : o.x * (e.radius * 0.9 + 0.05)), tz = c.e.pos.z + (this.plane ? 0 : o.z * (e.radius * 0.9 + 0.05)); if (this.plane !== 'z') e.pos.x += (tx - e.pos.x) * k; if (this.plane !== 'x') e.pos.z += (tz - e.pos.z) * k; e.pos.y = c.e.pos.y + this.s; v.set(0, rate, 0); m.grounded = false; m.air = 0.2; this.settle(dt)
        this.turn(-o.x, -o.z, dt, 16); if (Math.abs(rate) > 0.5 && Math.floor(this.s / 0.55) !== Math.floor((this.s - rate * dt) / 0.55)) e.g.sfx?.('footstep_' + (c.e.data.surface ?? 'wood'), { at: e, volume: 0.22 }); return true
      }
      case 'rope': {
        const c = this.climb!, w = c.swing!; if (!c.e.alive) { this.set(''); return false } this.rate = Math.abs(this.my) > 0.4 ? this.my * 2.6 : 0; this.s = clamp(this.s - this.rate * dt, 0.5, c.h - 0.1); w.pushX = e.wish.x; w.pushZ = e.wish.z; const p = c.at(this.s, _a), k = 1 - Math.exp(-22 * dt), y = p.y - e.height * 0.62
        _b.copy(e.pos); e.pos.x += (p.x - e.pos.x) * k; e.pos.y += (y - e.pos.y) * k; e.pos.z += (p.z - e.pos.z) * k; if (this.plane === 'x') e.pos.z = _b.z; else if (this.plane) e.pos.x = _b.x; v.copy(e.pos).sub(_b).divideScalar(dt); this.tilt = clamp(this.plane === 'z' ? w.z : w.x, -1, 1); m.grounded = false; m.air = 0.2; this.settle(dt); const q = Math.hypot(w.vx, w.vz) * this.s; if (q > 1.2) this.turn(w.vx, w.vz, dt, 6); return true
      }
      case 'rail': case 'zip': {
        const r = this.rail!; if (!r.e.alive) { this.set(''); return false } r.along(this.s, _t); let a = this.rate; const G = e.g.physics.gravity; a -= G * 0.75 * _t.y * dt; const base = r.speed, d = Math.sign(a) || 1; if (Math.abs(a) < base) a += d * 9 * dt; else if (Math.abs(a) > base * 1.05) a -= d * (Math.abs(a) - base) * 0.35 * dt; if (_t.y * d > 0.1 && Math.abs(a) < base * 0.6) a = d * base * 0.6; a = clamp(a, -26, 26); this.s += a * dt
        if (r.closed) this.s = (this.s % r.length + r.length) % r.length
        else if (this.s >= r.length || this.s <= 0) { this.v.copy(_t).multiplyScalar(a); this.set(''); e.vel.copy(this.v); if (e.vel.y > -1) e.vel.y += 2.5; m.free = 0.1; m.grounded = false; this.again = 0.4; return false }
        this.rate = a; r.at(this.s, _a); this.v.copy(_t).multiplyScalar(a); v.copy(this.v); const y = _a.y - (r.hang ? e.height * (e._strap ?? e._reach) : 0), k = 1 - Math.exp(-26 * dt); e.pos.x = _a.x + (e.pos.x + v.x * dt - _a.x) * (1 - k); e.pos.z = this.plane === 'x' ? e.pos.z : _a.z + (e.pos.z + v.z * dt - _a.z) * (1 - k); e.pos.y = y + (e.pos.y + v.y * dt - y) * (1 - k); m.grounded = false; m.air = 0.2; this.settle(dt)
        if (r.hang) { const f = this.cast(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z, 0, -1, 0, e.height * 0.6 + 0.02); if (f && this.t > 0.2) { e.pos.y += e.height * 0.6 - f.timeOfImpact; this.set(''); return false } }
        this.tilt += (clamp(e.wish.x * v.z - e.wish.z * v.x, -1, 1) - this.tilt) * 0.15; this.turn(v.x, v.z, dt, 20); if (!r.hang && e.g.clock.tick % 3 === 0) e.g.fx?.('sparks', e.pos, { scale: 0.5, amount: 0.35, sfx: false, light: false }); return true
      }
      case 'dash': {
        const k = this.t / this.span, speed = Math.max(15, e.speed * 2.7) * (k < 0.75 ? 1 : 0.8); v.copy(this.v).multiplyScalar(speed); if (v.y) v.y *= 0.85; m.free = 0.03; if (m.grounded && !this.v.y) { m.free = 0; v.y = 0 } m.move(dt); if (!this.v.y && !m.grounded) v.y = 0
        if (this.t >= this.span) { const s = Math.min(speed, e.speed * 1.35); this.set(''); v.x = this.v.x * s; v.z = this.v.z * s; if (this.v.y > 0) v.y = Math.min(v.y, m.rise(e.jumpHeight) * 0.62); this.lock = 0.08 } return true
      }
      case 'glide': {
        const most = typeof this.glide === 'number' ? this.glide : Infinity; this.air += dt; if (m.grounded || this.air > most || !this.hold) { this.set(''); return false }
        const s = e.speed * 1.1, x = e.wish.x * s - v.x, z = e.wish.z * s - v.z, l = Math.hypot(x, z), a = Math.min(l, (e.wish.lengthSq() > 0.05 ? 16 : 7) * dt); if (l > 1e-5) { v.x += x / l * a; v.z += z / l * a }
        const want = this.lift || -1.9; v.y += clamp(want - v.y, -26 * dt, (this.lift ? 40 : 55) * dt); this.lift = 0; m.move(dt); if (m.grounded) { this.set(''); e.emit('land', 2) } else if (this.ledge && this.again <= 0 && this.edge()) return true; if (!e.strafe && e.wish.lengthSq() > 0.02) this.turn(e.wish.x, e.wish.z, dt, 7); return true
      }
      case 'pound': {
        if (this.t < this.span) { v.set(0, 1.2, 0); m.free = 0.03; m.move(dt); return true } v.x = v.z = 0; v.y = -30; m.free = 0; m.move(dt); if (this.t > 3) { this.set(''); return true }
        if (m.grounded) {
          const g = e.g, r = 2.6 * Math.max(1, e.height / 1.6), hurt = this.pound === true ? 20 : this.pound || 0; this.set(''); e.rooted = Math.max(e.rooted, 0.16); this.leap = 0.3; const on = m.ground; e.emit('land', 30); on?.emit('pounded', e)
          g.fx?.('slam', e.pos, { scale: 0.7, sfx: false }); g.sfx?.('impact_stone', { at: e, volume: 0.8 }); e.player?.camera.shake(0.45); e.player?.input.rumble(0.8, 0.15)
          if (hurt) for (const o of [...g.entities]) if (o !== e && o.alive && o.maxHp > 0 && !o.parent && !(e.team && o.team === e.team) && !(o.is('player') && !o.team) && Math.abs(o.pos.y - e.pos.y) < 1.2 && e.dist(o) < r + ((o as any).radius ?? 0.4)) o.hurt(hurt, { from: e, push: 6, lift: 5, kind: 'pound' })
        } return true
      }
      case 'slide': {
        this.duck(true); const roof = this.roof(), s = e.pacing, hill = (m.normal.x * v.x + m.normal.z * v.z) / Math.max(s, 0.1), k = clamp(s + (hill * 24 - 6.5) * dt, 0, e.sprintSpeed * 1.7); if (s > 0.01) { v.x *= k / s; v.z *= k / s } if (roof && s < 3 && (s > 0.1 || e.wish.lengthSq() > 0.1)) { const x = s > 0.1 ? v.x / s : Math.sin(e.yaw), z = s > 0.1 ? v.z / s : Math.cos(e.yaw); v.x = x * 3; v.z = z * 3 }
        if (!m.grounded) m.fall(dt); m.move(dt); if (!roof && (k < e.walkSpeed * 1.1 || this.t > 0.75 && hill < 0.1 || !this.low && this.t > 0.18 || m.air > 0.12)) { this.up(); this.set('') } if (e.g.clock.tick % 5 === 0 && m.grounded) e.g.fx?.('step', e.pos, { amount: 0.7 }); return true
      }
    }
    // ---- nothing special: see whether something begins ----
    if (e.crouching) { if (!this.duck(true)) e.crouching = false } else if (this.tall && this.duck(false)) e.crouching = true
    if (this.keep > 0) this.sail(dt, m.grounded)
    if (m.grounded || !e.player && !this.wall) return false
    // Just after a leap the way it goes counts more than the stick.
    if (this.lock > 0 && e.player) { const f = clamp(1 - this.lock / 0.27) ** 5, k = (1 - f) / Math.max(e.speed, 0.1); e.wish.multiplyScalar(f); e.wish.x += v.x * k; e.wish.z += v.z * k }
    if (this.mount()) return true
    if (this.stomp && v.y < -1 && this.tread()) return false
    if (this.again <= 0) {
      if (this.ledge && this.edge()) return true
      const press = m.wall ? e.wish.dot(m.wallNormal) : 0
      if (m.wall && press < -0.3) {
        // A little too low: the toes find the edge.
        if (v.y < 4) { const t = this.top(m.wallNormal, 0.5 + e.height * 0.12); if (t !== undefined) { const up = t - e.pos.y; if (up > 0.02 && up < 0.24 + e.height * 0.11) { e.pos.y = t + 0.005; e.pos.x -= m.wallNormal.x * 0.12; e.pos.z -= m.wallNormal.z * 0.12; m.lift = -up; v.y = 0; m.grounded = true; m.free = 0; return false } } }
        if (this.wall && v.y < 0.5 && m.air > 0.12) { const n = m.wallNormal, h = this.cast(e.pos.x, e.pos.y + e.height * 0.75, e.pos.z, -n.x, 0, -n.z, e.radius + 0.25), l = this.cast(e.pos.x, e.pos.y + e.height * 0.25, e.pos.z, -n.x, 0, -n.z, e.radius + 0.25); if (h && l && !this.owner(h)?.is('slippery')) { this.n.copy(n); this.stick = 0; this.set('wall'); this.was.copy(n); this.armed = false; e.vel.y = Math.max(e.vel.y, -4); return true } }
      }
    }
    if (this.glide && this.armed && this.hold && !(e.rooted > 0.3 && e.player) && (v.y < 0.4 || this.lift) && this.air < (typeof this.glide === 'number' ? this.glide : Infinity)) { this.set('glide'); e.g.sfx?.('whoosh', { at: e, volume: 0.3 }); return this.step(0) || true }
    this.lift = 0; return false
  }
  /** Set on a step by a rising wind: metres per second a glider goes up. */ lift = 0
  /** Flies on as fast as it was: what it wants is where it goes, turned towards the stick. Against its way the stick does brake. On its feet it runs out, as long as it wants to go that way. */
  private sail(dt: number, ground: boolean) {
    const e = this.e, v = e.vel, w = e.wish, now = Math.hypot(v.x, v.z), l = Math.hypot(w.x, w.z), top = (e.crouching ? e.walkSpeed * 0.85 : (e as { sprinting?: boolean }).sprinting ? e.sprintSpeed : l > 0.55 || (e as { gait?: number }).gait ? e.speed : e.walkSpeed) * e.pace * e._slow
    const off = l > 0.1 ? wrapAngle(yawOf(w.x, w.z) - yawOf(v.x, v.z)) : 0, back = Math.abs(off) > 2, turn = (ground ? 6 : 2.4) * dt; this.keep = Math.min(this.keep, ground ? 0.5 : 9) - dt; if (now < e.speed || !(top > 0.1) || ground && (l < 0.5 || Math.abs(off) > 1)) { this.keep = 0; if (ground && l < 0.5 && now > e.speed) { v.x *= e.speed * 0.6 / now; v.z *= e.speed * 0.6 / now } /* who lets go of the stick stands where he comes down */; return }
    const a = yawOf(v.x, v.z) + (back ? 0 : clamp(off, -turn, turn)), s = now - (back ? 18 : ground ? 15 : 1.2) * dt
    w.set(Math.sin(a) * s / top, 0, Math.cos(a) * s / top); v.x = Math.sin(a) * s; v.z = Math.cos(a) * s
  }
  private settle(dt: number) { const m = this.e.mover!; m.lift *= Math.exp(-14 * dt) }
  /** Turns the body to a direction. In side-scrollers it turns past the player's eyes, not away from them. */
  turn(x: number, z: number, dt: number, rate = 18) {
    const e = this.e; if (e.strafe || x * x + z * z < 1e-6) return; const to = yawOf(x, z), p = this.plane; if (!p || Math.abs(p === 'x' ? x : z) < 0.1) { e.yaw = dampAngle(e.yaw, to, rate, dt); return }
    let y = wrapAngle(e.yaw), t = p === 'x' ? to : z < 0 ? -Math.PI : 0; if (p === 'z' && y > Math.PI / 2) y -= Math.PI * 2; y += (t - y) * (1 - Math.exp(-rate * dt)); e.yaw = y
  }
  /** Comes down on somebody. */
  private tread(): boolean {
    const e = this.e, g = e.g; for (const o of g.entities as any[]) {
      if (o === e || o.parent || !o.alive || !(o.maxHp > 0) || o.safe > 0 || e.team && o.team === e.team || o.is('player') && !o.team || o.is('spiky')) continue
      const h = o.height ?? 1, r = (o.radius ?? 0.4) + e.radius * 0.75, y = e.pos.y - o.pos.y; if (y < h * 0.5 || y > h + 0.12 - e.vel.y / 60 || Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > r) continue
      e.pos.y = Math.max(e.pos.y, o.pos.y + h); o.hurt(this.stomp === true ? 20 : this.stomp, { from: e, push: 1, kind: 'stomp' }); e._fresh(); this.left = this.dashes; this.air = 0; e.jumpUp(e.jumpHeight * (this.hold ? 1 : 0.55), 'stomp'); e.safe = Math.max(e.safe, 0.12)
      g.fx?.('hit_blunt', _a.set(o.pos.x, o.pos.y + h, o.pos.z), { scale: 0.8 }); (g as any).hitstop?.(0.05); e.player?.camera.shake(0.15); e.emit('stomp', o); return true
    } return false
  }
  /** A jump right after a pound goes higher. */
  get spring() { return this.leap > 0 ? 1.35 : 1 }
}
