// A hook on a rope. One button: it flies to the best thing near where somebody looks, holds fast on posts and takes its owner there, or lets him swing while the button is held; light things and foes come
// to him instead. Whatever speed a rope has given stays when it lets go, so that one flight, swing, leap or run leads into the next. This is the part that counts, in steps; ropes and signs are drawn in hook/show.ts.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import type { Nimble, Tow } from '../char/skills'
import type { Held } from '../char/held'
import { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { clamp, dampAngle, yawOf, type Place, type Tint } from '../core/math'
import { floorAt } from './ability/aim'
import { aimOf, floorBy, gripOf, rate, wideOf, type Prey } from './hook/aim'
import { postOf, type HookPostOptions } from './hook/post'
import { BITE, HOLDS, SLIPS, THROWN, TUG } from './hook/sounds'
import { HookShow } from './hook/show'
import { wayBy, type Flight } from './hook/way'
export type { HookPostOptions } from './hook/post'

export interface HookOptions {
  /** Metres it flies. Default 14. */
  reach?: number
  /** What it holds fast on, so that it takes whoever threw it there: a tag, or several. Default 'post'; g.hook.post() makes such things. */
  posts?: string | string[]
  /** What comes to whoever threw it: a tag, or several. What is too heavy stays, and he goes there. Default ['crate', 'enemy', 'pickup']; false for nothing. */
  pulls?: string | string[] | false
  /** The action that throws it. Default 'hook'. */
  action?: string
  /** Metres per second at which it takes him along. Default 19. */
  speed?: number
  /** Health it takes from somebody it catches. Default 4. */
  damage?: number
  /** Swings on what hangs in the open for as long as the button is held. Default true; false always flies on. */
  swing?: boolean
  /** Seconds between two throws. Default 0.15. */
  every?: number
  /** False: they do not have it yet. Give it later with hook.on = true. */
  on?: boolean
  /** Colour of the rope. */
  color?: Tint
  /** What flies at its end: a library model, or one of your own, with its point along +Z. Default an iron claw. */
  model?: Held
}
/** Metres per second at which the hook itself flies: it is there before anybody has let go of the button. */
const FLIES = 62
/** How hard it takes somebody along, m/s²; and what a rope makes of gravity, for a swing that goes by the book is a slow one. */
const TAKES = 105, HEAVY = 1.5
/** Somebody has hung up posts on purpose: what could be pulled counts as so much farther beside the aim, unless eyes are locked on it. With a crosshair one aims better than that. */
const BEHIND = 0.3
/** Nobody hauls more than this many kilograms, or anybody so many times as tall as he is. */
const KILOS = 130, GIANT = 1.45
const _d = new Vector3(), _g = new Vector3(), _n = new Vector3(), _v = new Vector3()
const list = (t: string | string[] | false | undefined, or: string[]) => t === undefined ? or : t === false ? [] : typeof t === 'string' ? [t] : t

/** A hook on a rope, as g.hook gives it. */
export class Grapple implements Tow {
  /** False: nobody has it yet, and there is no button. */ on: boolean
  /** Metres it flies. */ reach: number
  /** What it would catch now. */ target?: Entity
  /** The post ahead that is only just out of reach, while nothing is at hand: a few steps nearer, and it is the target. */ beyond?: Entity
  /** What it does: '' nothing, 'out' it flies, 'fly' it takes him along, 'swing' he hangs on it, 'pull' it brings something, 'back' it comes home. */ doing: '' | 'out' | 'fly' | 'swing' | 'pull' | 'back' = ''
  /** @internal seconds of that, and how long the way out takes */ t = 0; span = 0; /** @internal what it has caught, or flies to */ prey?: Prey; /** @internal where it is, or flies to */ readonly at = new Vector3(); /** @internal metres of rope he swings on */ long = 0
  /** @internal counts throws, for whoever draws them */ throws = 0
  private want = 0; private next = 0; private best = 0; private idle = 0; private lands = false; private readonly rel = new Vector3(); private readonly way = new Vector3(); private was?: Entity; private wasAt = -9; private code = false; private seen = -9; private sight?: Prey
  readonly posts: string[]; readonly pulls: string[]; readonly action: string
  constructor(readonly g: Game, readonly e: Nimble, /** @internal */ readonly opts: HookOptions) {
    this.on = opts.on !== false; this.reach = opts.reach ?? 14; this.posts = list(opts.posts, ['post']); this.pulls = list(opts.pulls, ['crate', 'enemy', 'pickup']); this.action = opts.action ?? 'hook'
  }
  /** Has it got hold of its owner? */ get carries() { return this.doing === 'fly' || this.doing === 'swing' }
  /** Could it be thrown now? */
  get ready(): boolean { const { e, g } = this; return this.on && e.alive && !e.parent && !g.over && g.time >= this.next && !(e.rooted > 0.25) && !e._ice && (this.doing === '' || this.doing === 'back' || this.doing === 'fly' && this.t > 0.16) }
  /** Where the rope begins, as far as the rules know. */ private hand(out: Vector3) { const { e } = this; return out.copy(e.pos).setY(e.pos.y + e.height * 0.72) }

  // ---- throwing ----
  /** What lies nearest to where he looks or runs, with a clear way to it. */
  private look(a = aimOf(this.e), reach = this.reach, pulls = true): Prey | undefined {
    const { g, e } = this, from = this.hand(new Vector3()), all: { x: Prey; s: number }[] = [], held = (e as { target?: Entity }).target
    const add = (tags: string[], post: boolean) => { for (const t of tags) for (const x of g.all(t) as Entity[]) {
      if (x === e || x.data.$off || !x.visible || all.some((q) => q.x.e === x) || this.doing !== '' && this.doing !== 'back' && x === this.prey?.e || !post && e.team && x.team === e.team) continue; const had = x === this.sight?.e, s = rate(a, from, gripOf(x, _g), reach * (had ? 1.08 : 1)); if (s === Infinity) continue
      // What it has just let go of lies behind him; what he keeps his eyes on comes first.
      all.push({ x: { e: x, post }, s: s - (had ? 0.14 : 0) + (post ? 0 : a.steep === 1 ? 0.08 : BEHIND) + (x === this.was && g.time - this.wasAt < 0.9 ? 0.8 : 0) - (x === held ? 2 : 0) })
    } }
    add(this.posts, true); if (pulls) add(this.pulls, false); all.sort((p, q) => p.s - q.s); for (const { x } of all.slice(0, 5)) if (g.physics.clear(from, gripOf(x.e, _g), [e, x.e, ...x.e.children])) return x
  }
  /** Throws it: at something, or where it goes by itself. False if it is not at hand. */
  throw(at?: Entity): boolean {
    if (!this.ready) return false; const { g, e, opts } = this, a = aimOf(e), x = at ? { e: at, post: this.posts.some((t) => at.is(t)) } : this.sight ?? this.look(a); if (this.carries) this.let(0.4)
    this.prey = x; this.doing = 'out'; this.t = 0; this.throws++; this.code = !!at; this.next = g.time + (opts.every ?? 0.15); const from = this.hand(_v)
    if (x) gripOf(x.e, this.at); else { const up = a.flat ? a.flat[1] / Math.hypot(...a.flat) : clamp(a.lift + 0.35, -0.6, 1.1), flat = a.flat ? Math.abs(a.flat[0]) / Math.hypot(...a.flat) : Math.cos(up); this.at.set(Math.sin(a.yaw) * flat, a.flat ? up : Math.sin(up), Math.cos(a.yaw) * flat).multiplyScalar(this.reach * 0.75).add(from); const wall = g.physics.ray(from, _d.subVectors(this.at, from), { max: _d.length(), ignore: e, tag: '\u0000none' }); if (wall) this.at.copy(wall.point) }
    this.span = Math.max(0.07, from.distanceTo(this.at) / FLIES); const arm = e as unknown as { can?(m: string): boolean; play?(m: string, o: object): unknown; busy?: boolean }; if (arm.can?.('throw') ?? !!arm.play) arm.play?.('throw', { upper: true, speed: 2.4, fade: 0.05 })
    if (!e.strafe && !e.skills.plane && this.at.distanceToSquared(e.pos) > 1) e.yaw = dampAngle(e.yaw, yawOf(this.at.x - e.pos.x, this.at.z - e.pos.z), 1, 0.9); g.sfx?.(THROWN, { at: e, volume: 0.8 }); return true
  }
  /** Lets go. Whatever speed he has stays. */
  drop() { if (this.carries || this.doing === 'pull' || this.doing === 'out') { const was = this.carries; this.back(); if (was && this.e.skills.state) this.e.skills._as('') } }
  private back() { if (this.prey) { this.was = this.prey.e; this.wasAt = this.g.time } this.doing = 'back'; this.t = 0; this.prey = undefined }
  /** Flies on by himself, for so many seconds as fast as he is. */
  private let(keep: number) { const { skills } = this.e; this.back(); skills._as(''); skills.keep = keep }
  /** @internal What he passes through on his way: the thing it holds on to. */ readonly past = (o: Entity) => o === this.prey?.e && this.doing !== 'out'

  // ---- the player's buttons ----
  read(p: Player): boolean {
    const i = p.input, { g, e } = this, has = (a: string) => g.inputs.index.has(a); if (!this.on || p.entity !== e || !has(this.action)) return false
    if (g.clock.tick % 2 === 0 || !this.sight?.e.alive) this.see(); if (this.ready && i.pressed(this.action, 0.2)) this.throw(); if (!this.carries) return false
    if (has('jump') && e.jumpHeight > 0 && i.pressed('jump', 0.13)) this.leap(); else if (has('crouch') && i.pressed('crouch') || this.doing === 'swing' && !i.down(this.action)) this.release(); return true
  }
  /** What it would catch. What was there a moment ago counts for a little longer: nobody presses to the split second. */
  private see() { const x = this.on && (this.doing === '' || this.doing === 'back' || this.doing === 'fly') ? this.look() : undefined, now = this.g.time; if (x) { this.sight = x; this.seen = now } else if (this.sight && (now - this.seen > 0.18 || !this.sight.e.alive || this.doing === 'out')) this.sight = undefined; this.target = this.sight?.e
    if (this.target || !this.on || this.doing) this.beyond = undefined; else if (this.g.clock.tick % 10 === 0) this.beyond = this.look(undefined, this.reach * 1.4, false)?.e
  }
  /** Off the rope with a jump. Right before he is there it carries highest. */
  private leap() {
    const { e } = this, near = this.doing === 'fly' && this.best < 3.2, v = e.vel, s = Math.hypot(v.x, v.z), up = v.y; this.let(2.4); e.jumpUp(e.jumpHeight * (near ? 1.15 : 0.85), 'hook'); e.vel.y = Math.max(e.vel.y, Math.min(up, e.vel.y * 1.25)); const k = Math.min(s * (near ? 1.05 : 1), this.speed) / Math.max(s, 0.01); v.x *= k; v.z *= k
    if (near) this.g.fx?.('dash', e.pos, { scale: e.height * 0.7, sfx: false })
  }
  /** Out of a swing: on the way up it gives a little more. */
  private release() { const v = this.e.vel; if (this.doing === 'swing' && v.y > 0.5) { v.y += 1.6; v.x *= 1.06; v.z *= 1.06 } this.let(2.6); this.g.sfx?.('whoosh', { at: this.e, volume: 0.35 }) }
  private get speed() { return this.opts.speed ?? 19 }

  // ---- step by step ----
  step(dt: number): boolean {
    const { g, e } = this; this.t += dt; switch (this.doing) {
      case 'out': {
        // While it is on its way whoever is in the air hangs there for a moment.
        if (!e.grounded && e.vel.y < 0) e.vel.y = Math.min(0, e.vel.y + g.physics.gravity * 1.1 * dt); if (e.rooted > 0.25) { this.back(); return false }
        // Thrown at nothing it still takes what comes near its way.
        if (!this.prey) { const x = this.look(); if (x) { this.prey = x; this.span = Math.max(this.t + 0.03, this.hand(_v).distanceTo(gripOf(x.e, this.at)) / FLIES) } } else if (!this.prey.e.alive) this.prey = undefined; else gripOf(this.prey.e, this.at)
        if (this.t >= this.span) { if (this.prey) this.caught(this.prey); else this.back() } return this.carries
      }
      case 'fly': return this.fly(dt)
      case 'swing': return this.sway(dt)
      case 'pull': this.haul(dt); return false
      case 'back': if (this.t > 0.22) this.doing = ''
    } return false
  }
  private caught({ e: x, post }: Prey) {
    const { g, e, at } = this, p = e.player, body = (x as { height?: number }).height, heavy = !post && ((x as { weight?: number }).weight ?? 1) > 1.9 || x.is('boss') || !post && ((body ?? 0) > e.height * GIANT || !x.actor && (x.body?.kind === 'static' || (x.body?.mass ?? 0) > KILOS))
    if (x.maxHp > 0 && !post) { const safe = x.safe > 0, done = x.hurt(this.opts.damage ?? 4, { from: e, kind: 'hook', point: at.clone() }); if (safe || x._ward?.on && !(done > 0 && x._ward.blocks < 1) || x.is('nohook')) { this.slip(); return } } else if (x.is('nohook')) { this.slip(); return }
    if (!x.alive) { this.back(); return } g.sfx?.(post || heavy ? HOLDS : BITE, { at: x, volume: 0.9 }); g.fx?.('sparks', at, { scale: 0.7, sfx: false }); p?.input.rumble(0.45, 0.09); x.emit('hooked', e); e.emit('hook', x); if (!this.prey || !x.alive) { this.back(); return } if (post || heavy) this.go(x, post || !x.actor && x.body?.kind === 'static' /* a pillar is as good as a post */); else { this.doing = 'pull'; this.t = 0; this.best = Infinity; this.idle = 0; if (!g._alone) seize(x, 1) }
  }
  /** It does not hold there. */
  private slip() { const { g, at } = this; g.fx?.('hit_wall', at, { scale: 0.8, sfx: false }); g.sfx?.(SLIPS, { at }); this.back() }
  /** The rope is taut, and off he goes. */
  private go(x: Entity, post: boolean) {
    const { g, e, at } = this, v = e.vel, p = e.player, m = e.mover!, high = at.y - e.pos.y, d = _d.subVectors(at, e.pos), far = d.length(); let floor: Vector3 | undefined
    if (post) floor = floorBy(g, e, x, at, _g); else { const k = wideOf(x) + e.radius + 0.55, l = Math.hypot(d.x, d.z) || 1; floor = _g.set(x.pos.x - d.x / l * k, x.pos.y, x.pos.z - d.z / l * k); floor.y = floorAt(g, floor.x, floor.z, x.pos.y + 1.2, x) ?? x.pos.y }
    this.t = 0; this.idle = 0; this.best = far; this.lands = !!floor; dry(e)
    // Room to swing in: his feet clear of whatever lies below, and never far below where he is now.
    const below = floorAt(g, at.x, at.z, at.y - 0.6, x), deep = Math.max((below ?? -Infinity) + 0.55, e.pos.y - 1.3), held = this.code ? false : !!p?.input._does(this.action); this.want = Math.min(11, far * 0.92, at.y - deep - e.height)
    if (!floor && held && this.opts.swing !== false && this.want > 1.8 && high > e.height * 1.25) { this.swing(); return }
    this.doing = 'fly'; if (floor) this.rel.subVectors(floor, at); else this.rel.set(0, -e.height * 0.95, 0); this.way.addVectors(at, this.rel).sub(e.pos); this.best = this.way.length(); this.way.normalize(); if (m.grounded && this.way.y < 0.25) v.y = Math.max(v.y, 2.6); m.grounded = false; m.free = 0.1; e.skills._as('hook'); p?.camera.punch(6); if (p && !p.bot) g.rush?.(0.45, 0.3)
  }
  private fly(dt: number): boolean {
    const { e, at, prey } = this, m = e.mover!, v = e.vel; if (!prey!.e.alive || e.rooted > 0.25) { this.let(1); return false } gripOf(prey!.e, at)
    const to = _g.addVectors(at, this.rel), d = _d.subVectors(to, e.pos), far = d.length(), top = this.lands ? clamp(9 + this.best * 1.4, 11, this.speed) : this.speed; if (far < 0.42 || far < v.length() * dt * 1.3 || this.t > 0.12 && far < 2.5 && d.dot(this.way) <= 0) { this.arrive(); return true }
    // A little above the straight line, so that he comes down on what he goes to; and his own speed bends into it, for a rope is no rail.
    if (this.lands) d.y += Math.min(1.5, far * 0.16) * (far > 1 ? 1 : 0); else d.y += Math.min(0.7, far * 0.05); d.setLength(top).sub(v); const l = d.length(); if (l > 1e-4) v.addScaledVector(d, Math.min(1, TAKES * dt / l)); m.free = 0.05; m.grounded = false; m.move(dt); m.air = 0.2; e.skills.rate = v.length()
    // Something is in the way: he goes on by himself, with a hop that may take him over it.
    if (far < this.best - 0.03) { this.best = far; this.idle = 0 } else if ((this.idle += dt) > 0.13 || this.t > 2.5) { v.y = Math.max(v.y, 5); this.let(0.6); return true }
    m.lift *= Math.exp(-14 * dt); e.skills.turn(this.way.x, this.way.z, dt, 20); return true
  }
  /** He is there: on his feet, at a run if he wants to go on, or on through the air. */
  private arrive() {
    const { g, e, lands, prey } = this, v = e.vel, w = e.wish, p = e.player, s = v.length(), l = Math.hypot(this.way.x, this.way.z), fx = l > 0.2 ? this.way.x / l : Math.sin(e.yaw), fz = l > 0.2 ? this.way.z / l : Math.cos(e.yaw), on = w.x * fx + w.z * fz, x = prey!.e
    // On his feet, however he came: whoever ends up a hand's breadth under the top of a pillar would be in it. The picture follows.
    if (lands) { const up = this.at.y + this.rel.y + 0.01 - e.pos.y; if (up > 0) { e.pos.y += up; e.mover!.lift -= up } }
    if (lands && p && g.inputs.index.has('jump') && e.jumpHeight > 0 && p.input.pressed('jump', 0.2)) { this.best = 0; this.leap(); x.emit('reached', e); return }
    if (lands) { const k = on > 0.2 ? Math.max(e.speed * 1.1, Math.min(s * 0.62, e.sprintSpeed * 1.3)) : e.speed * 0.3; this.let(0.25); v.set(fx * k, -2, fz * k); if (on > 0.2) { const a = yawOf(w.x, w.z); v.x = Math.sin(a) * k; v.z = Math.cos(a) * k } g.fx?.('step', e.pos, { amount: 1.4 }) }
    else { const k = Math.max(e.speed * 1.2, s * 0.82), up = e.mover!.rise(Math.max(1.2, e.jumpHeight) * 0.95); this.let(2.4); v.set(fx * k, Math.max(up, Math.min(v.y, up * 1.2)), fz * k); e.jumpUp(0.01, 'hook'); v.y = up }
    x.emit('reached', e)
  }

  // ---- swinging ----
  private swing() {
    const { e, at } = this, m = e.mover!, v = e.vel, stood = m.air < 0.1; this.doing = 'swing'; this.long = Math.hypot(at.x - e.pos.x, at.y - e.pos.y - e.height, at.z - e.pos.z); e.skills._as('swing'); m.grounded = false; m.free = 0.12; const d = _d.subVectors(at, e.pos).setY(0), l = d.length(), to = l > 0.5 ? d.divideScalar(l) : d.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), s = v.dot(to)
    // Whoever stands takes a run-up; the rope lifts him off the ground.
    if (s < 5.5) v.addScaledVector(to, 5.5 - Math.max(0, s)); if (stood) v.y = Math.max(v.y, 3.4); e.player?.camera.punch(4)
  }
  private sway(dt: number): boolean {
    const { g, e, at, prey } = this, m = e.mover!, v = e.vel, tall = e.height, w = e.wish; if (!prey!.e.alive || e.rooted > 0.25) { this.let(1); return false } gripOf(prey!.e, at)
    const n = _n.set(e.pos.x - at.x, e.pos.y + tall - at.y, e.pos.z - at.z), d0 = n.length() || 1; n.divideScalar(d0)
    // The stick drives him on along his way, more than it brakes him.
    const push = _d.set(w.x, 0, w.z); push.addScaledVector(n, -push.dot(n)); v.addScaledVector(push, (push.dot(v) >= 0 ? 10 : 15) * dt); v.y -= g.physics.gravity * HEAVY * dt; v.multiplyScalar(Math.exp(-0.07 * dt)); if (v.lengthSq() > 576) v.setLength(24)
    const x = v.x, z = v.z; m.grounded = false; m.move(dt); if (m.grounded && this.t > 0.6) { this.let(0.3); v.x = x; v.z = z; return true } // he runs on
    // Off a wall he kicks himself away.
    const into = m.wall ? x * m.wallNormal.x + z * m.wallNormal.z : 0; if (into < -2) { v.x -= m.wallNormal.x * into * 0.65; v.z -= m.wallNormal.z * into * 0.65; g.sfx?.('footstep_stone', { at: e, volume: 0.4 }) }
    // The rope draws in until his feet are clear, and holds: what pulls outwards turns into swing.
    this.long = Math.max(this.want, this.long - 9 * dt); n.set(e.pos.x - at.x, e.pos.y + tall - at.y, e.pos.z - at.z); const d = n.length() || 1
    if (d > this.long) { n.divideScalar(d); e.pos.addScaledVector(n, this.long - d); const out = v.dot(n); if (out > 0) { const s = v.length(); v.addScaledVector(n, -out); const q = v.length(); if (this.t < 0.6 && q > 0.8) v.multiplyScalar(Math.min(1.5, s / q)) } if (e.skills.plane) e.pos[e.skills.plane === 'x' ? 'z' : 'x'] -= n[e.skills.plane === 'x' ? 'z' : 'x'] * (this.long - d) }
    m.air = 0.2; m.lift *= Math.exp(-14 * dt); e.skills.rate = v.length(); e.skills.tilt = clamp(n.x * Math.cos(e.yaw) - n.z * Math.sin(e.yaw), -1, 1); if (w.lengthSq() > 0.05) e.skills.turn(w.x, w.z, dt, 6); else if (this.t < 0.5) e.skills.turn(v.x, v.z, dt, 10); return true
  }
  /** @internal The way up along the rope he hangs on, for show. */ up(out: Vector3) { const { e, at } = this; return out.set(at.x - e.pos.x, at.y - e.pos.y - e.height, at.z - e.pos.z).normalize() }

  // ---- bringing things ----
  private haul(dt: number) {
    const { g, e, prey } = this, x = prey!.e; if (this.t < 0.28 && e.grounded) e.rooted = Math.max(e.rooted, 0.06); gripOf(x, this.at); if (!e.strafe && !e.skills.plane && this.t < 0.5) e.yaw = dampAngle(e.yaw, yawOf(x.pos.x - e.pos.x, x.pos.z - e.pos.z), 16, dt); if (g._alone) return
    const l = Math.hypot(x.pos.x - e.pos.x, x.pos.z - e.pos.z) || 1, gap = wideOf(x) + e.radius + (x.actor ? 0.5 : 0.35), far = l - gap, up = e.pos.y + (x.actor || x.data.$take ? 0 : e.height * 0.2) - x.pos.y
    if (!x.alive) { this.back(); return } if (far < this.best - 0.04) { this.best = far; this.idle = 0 } else this.idle += dt; if (this.t < 0.06) return
    if (far < 0.3 && Math.abs(up) < 2.2 || this.idle > 0.35 || this.t > 1.8) { seize(x, 0); const there = far < 1.2 && Math.abs(up) < 2.6; if (!x._route && x.body?.kind !== 'static') { x.vel.x *= 0.12; x.vel.z *= 0.12 } this.back(); if (!there) return; x.emit('reached', e); if (x.data.$take) x.data.$take(e); else if (x.data.$lift) x.data.$lift(e); else if (x.actor) { (x as { stun?(s: number): void }).stun?.(0.75); x.face(e); g.sfx?.('land', { at: x, volume: 0.3 }) } return }
    // Up at first, and in an arc over what lies between.
    const s = Math.min(17, 5 + Math.max(0, far) * 6), kx = (e.pos.x - x.pos.x) / l * s, kz = (e.pos.z - x.pos.z) / l * s, vy = clamp(up / Math.max(0.12, far / s), -14, 14) + (this.t < 0.22 ? 2.6 : 0), m = (x as { mover?: { free: number; grounded: boolean } }).mover
    if (m || x.body?.kind === 'dynamic') { x.vel.set(kx, vy, kz); if (m) { m.free = 0.06; m.grounded = false } } else { x.pos.x += kx * dt; x.pos.z += kz * dt; x.pos.y += clamp(up, -14 * dt, 14 * dt) }
    if ('rooted' in x) (x as { rooted: number }).rooted = Math.max((x as { rooted: number }).rooted, 0.1); if (this.t < 0.1) g.sfx?.(TUG, { at: e, volume: 0.6 })
  }
}
/** Out of the water he goes. */
const dry = (e: Nimble) => { const w = (e as { walker?: { swimming: boolean } }).walker; if (w) w.swimming = false; else (e as { swimming: boolean }).swimming = false }
/** Takes somebody or something out of its own hands while it is hauled, and gives it back. */
function seize(x: Entity, on: 0 | 1) { x.data.$hauled = on ? true : undefined; if (!on) return; const b = x.brain as { cancel?(): void; daze?(s: number): void } | undefined; b?.cancel?.(); b?.daze?.(1.4); x._legs?.stop() }

export interface HookCall {
  /** A hook on a rope for whoever is played: g.hook(hero, { reach: 14, posts: 'post', pulls: ['crate', 'enemy'] }). The action 'hook' throws it at the best thing near where they look. It takes them to posts, held they swing; light things and foes come to them. */
  (who: Entity, o?: HookOptions): Grapple
  /** What somebody has. */ of(who: Entity): Grapple | undefined
  /** @internal Which flights lead somewhere, where nobody can walk. */ way(who: Entity, to: Place): Flight[] | undefined
  /** Something it holds fast on: a post on the ground, [x, z], or a ring in the air, [x, y, z]. */ post(at: Place, o?: HookPostOptions): Entity
}
declare module '../game' {
  interface Game {
    /** A hook on a rope that flies to posts, swings and pulls: g.hook(hero). g.hook.post([4, 6, 20]) hangs up a ring for it. */
    hook: HookCall
  }
}
const shows = new WeakMap<Game, HookShow>()
export const hookPlugin: Plugin = {
  name: 'hook', order: 4,
  install(g) {
    const show = new HookShow(g); shows.set(g, show); g.plugins.push({ name: 'ropes', order: 78, frame: (_g, dt, alpha) => show.frame(dt, alpha) }) // once everybody stands and holds as they are drawn, and the camera has moved
    const of = (e: Entity) => { const t = (e as Nimble).skills?.tow; return t instanceof Grapple ? t : undefined }
    g.hook = Object.assign((who: Entity, o: HookOptions = {}) => {
      const e = who as Nimble; if (!(who instanceof Entity)) fail('g.hook() needs somebody first.', "Example: g.hook(hero, { reach: 14 }) with controls: ['jump', 'hook'].")
      check(o, 'HookOptions', 'g.hook'); if (!e.skills || !e.mover) fail(`g.hook(): ${who.label} has no legs of its own.`, 'It works for characters, creatures and models made with { control: true }.'); if (e.skills.floats) fail(`g.hook(): ${who.label} rolls or hovers, and a rope cannot carry it.`, "Give it legs: leave out physics: 'ball' and hover.")
      for (const k of ['reach', 'speed'] as const) if (o[k] !== undefined && !(o[k]! > 1)) fail(`g.hook(): ${k} is ${o[k]}.`, k === 'reach' ? 'It is how far it flies, in metres: 14.' : 'It is metres per second: 19.')
      const h = new Grapple(g, e, o); if (e.player && !e.player.bot && !g.inputs.index.has(h.action)) fail(`g.hook(): the game has no action called "${h.action}", so no button could throw it.`, `${suggest(h.action, g.inputs.index.keys())} Add it: game({ controls: ['jump', 'hook'] }).`.trim())
      of(e)?.drop(); e.skills.tow = h; e.mover.ignore = h.past; shows.get(g)!.add(h); return h
    }, { of, way: (who: Entity, to: Place) => { const h = of(who); return h && wayBy(h, to) }, post: (at: Place, o: HookPostOptions = {}) => postOf(g, at, check(o, 'HookPostOptions', 'g.hook.post')) }) as HookCall
  },
  sceneStart(g) { shows.get(g)!.clear() },
  sceneEnd(g) { shows.get(g)!.clear() },
}
