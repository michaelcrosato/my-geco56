// Things that are lifted, carried, set down and thrown. Whoever has hands that hold on to things carries them in one hand, before his chest or
// over his head: by the rules a thing then has a place seen from him, and in the picture it goes along with his chest, his hands on it.
// Creatures and bodies of a game's own have it before them or above them.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { smooth, wrapAngle } from '../core/math'
import { STEP } from '../core/time'
import { t } from '../ui/lines'
import { Prop } from '../world/props'
import type { Body } from './motion/body'
import type { Hold } from './motion/cue'
import { asMade, boxOf, lieOf } from './motion/knobs'
import { bodyOf } from './motion/pairs'
import type { Grip, LimbName } from './motion/move'
import { B, type Pose } from './motion/pose'
import type { Runner } from './motion/runner'
import type { Riding, Seat } from './borne'
import type { Nimble } from './skills'

export interface CarryOptions {
  /** Said on the prompt. Default 'Lift'. */
  label?: string
  /** How people carry it: in 'one' hand, before them ('front') or 'over' their head; and somebody else on the 'back', in the 'arms' or over the 'shoulder'. Default by its size, and by whether he can hold on. */
  hold?: 'one' | 'front' | 'over' | 'back' | 'arms' | 'shoulder'
  /** Metres per second it is thrown forward. Default 10; people are set down, unless you say how fast they fly. 0 puts it down. */
  throw?: number
  /** Damage to whom it hits when thrown. Default 0. */
  damage?: number
  /** Speed of whoever carries it, 0..1. Default 0.8, and for somebody else by how heavy he is. */
  pace?: number
  /** Runs when it is lifted, and when it is thrown. */
  lift?: (who: any, self: any) => void
  thrown?: (who: any, self: any) => void
}
const SEATS = { back: 1, arms: 1, shoulder: 1 }
interface Entry { e: Entity; who: any; o: Pick<CarryOptions, 'throw'>; t: number; size: number; /** What the prompt says now. */ told: string; was: number; load?: Burden }
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), ONE = new Quaternion()

/** Which way he throws. Seen from the side he is turned to the camera a little, but what he throws stays on his line. */
const ahead = (yaw: number, line: 'x' | 'z' | undefined, to: Vector3) => to.set(line === 'z' ? 0 : line ? Math.sign(Math.sin(yaw)) || 1 : Math.sin(yaw), 0, line === 'x' ? 0 : line ? Math.sign(Math.cos(yaw)) || 1 : Math.cos(yaw))
/** What somebody carries, be it a thing (Load) or a person (Rider, borne.ts): what moves and looks ask of either. */
export interface Burden {
  readonly e: Entity; readonly b: Body; readonly hold: string; readonly holds: Partial<Record<LimbName, Hold>>; readonly limbs: LimbName[]; readonly under: Partial<Record<LimbName, Grip>>; readonly size: Vector3; readonly half: number; readonly ahead: number
  readonly throwable: boolean; readonly aheadOfTurn: number; readonly lost: boolean; /** It is in its place before the cues are written, and not after that. */ readonly placed?: boolean; /** Seconds that it takes to set it down, if that is no matter of a moment. */ readonly takes?: number; /** Of somebody: how heavy he is for him, 1 is his own weight, and the share of a leap that is left to him. */ readonly heavy?: number; readonly springs?: number
  step(): void; again(): void; bear(p: Pose, breast: Vector3, alpha: number, off?: number): void; lets(v?: Vector3): void; throws(): void; winds(seconds: number): void; swings(seconds: number): void; down(seconds: number): void
}
/** What somebody has in his hands, or in one of them. */
export class Load implements Burden {
  readonly holds: Partial<Record<LimbName, Hold>> = {}; readonly limbs: LimbName[] = []
  /** Where its middle is, seen from him: metres to his left, over his feet and ahead, and how far it is turned to his left; on this step and the one before, and on its way from one place to the next. */
  private readonly is = new Vector3(); private readonly was = new Vector3(); private readonly from = new Vector3(); private readonly to = new Vector3(); private turn = 0; private turned = 0; private turns = 0; private t = 0; private lasts = 0
  /** @internal The palms slide to the underside on the same hold as the load rises. */
  readonly under: Partial<Record<LimbName, Grip>> = {}
  /** Depth along his line of travel once the load has squared up. */
  private readonly depth: number
  /** How much it goes along with his chest: not at all on the ground. */ private before = 0; private with = 0; private had = 0; private wants = 1
  /** Its middle, seen from its own origin, its size as it lies, and half its width. */ private readonly mid: Vector3; readonly size: Vector3; readonly half: number
  /** It is carried as it lay: how that is turned from how it was made, and what it still hangs aslant. */ private readonly lay = new Quaternion(); private readonly slant = new Quaternion(); private readonly fallen: boolean
  /** Under a lintel: what he carries over his head he has before his chest there. */ private low = false; private readonly beam = new Vector3()
  constructor(readonly e: Entity, readonly b: Body, readonly hold: 'one' | 'front' | 'over') {
    const { box, yaw, turn } = lieOf(e), { is } = this; this.mid = boxOf(e).getCenter(new Vector3()); if (turn) this.lay.copy(turn); this.slant.setFromAxisAngle(UP, yaw).multiply(this.lay).invert().multiply(e.quat); this.fallen = !!turn || Math.abs(this.slant.w) < 0.99999; this.size = box.getSize(new Vector3()); this.half = Math.max(this.size.x, this.size.z) / 2; if (e instanceof Prop) void e.object // from here on it is drawn by itself
    this.own(_v.copy(this.mid).applyQuaternion(e.quat).add(e.pos), is); this.was.copy(is); this.turn = this.turned = wrapAngle(yaw - b.yaw); this.turns = Math.round(this.turn / (Math.PI / 2)) * Math.PI / 2
    this.depth = Math.abs(Math.sin(this.turns)) > 0.7 ? this.size.x : this.size.z
    for (const l of ['handL', 'handR'] as const) if (b.holds[l]) { this.limbs.push(l); this.holds[l] = b.holds[l]! }
    if (hold === 'over') {
      const s = Math.sin(this.turn), c = Math.cos(this.turn), w = Math.abs(s) > 0.7 ? this.size.z : this.size.x, mid = box.getCenter(_w)
      for (const l of this.limbs) {
        const x = (l === 'handL' ? 1 : -1) * Math.min(0.26, 0.36 * w, 0.52 * b.arm)
        this.under[l] = asMade({ host: e, kind: 'point', palm: 'flat', at: { x: mid.x + x * c, y: box.min.y, z: mid.z + x * s }, out: { x: 0, y: -1, z: 0 } })
      }
    }
  }
  private own(v: Vector3, to: Vector3) { const { b } = this, x = v.x - b.pos.x, z = v.z - b.pos.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return to.set(x * c - z * s, v.y - b.pos.y, x * s + z * c) }
  /** Metres that its middle is ahead of his. */ get ahead() { return this.is.z }
  /** Where it is carried, seen from him. */
  home(to = _w): Vector3 {
    const { b, size } = this, hold = this.low ? 'front' : this.hold, up = b.shoulder, deep = this.depth, right = this.limbs[0] === 'handR' ? -1 : 1
    // A toy's shoulders are below the middle of its head. Leave room for the helmet.
    if (b.shortArms && hold !== 'over') return hold === 'one'
      ? to.set(right * 0.13 * b.h, 0.67 * up + size.y / 2, 0.25 * b.h + deep * 0.3)
      : to.set(0, 0.61 * up + size.y * 0.14, 0.46 * (b.h - up) + deep / 2)
    if (hold === 'one') return to.set(right * 0.13 * b.h, 0.86 * up + size.y / 2, 0.2 * b.h + deep * 0.3); if (hold === 'over') return to.set(0, Math.max(b.h + 0.04, up + 0.21 * b.h) + size.y / 2, 0.02 * b.h)
    return to.set(0, 0.74 * up + size.y * 0.16, Math.max(0.25, b.r * 0.62 + 0.05) + deep / 2)
  }
  /** Sends it on its way there; seconds. on: how much it goes along with him then. */
  goes(to: Vector3, seconds: number, on = 1) { this.from.copy(this.is); this.to.copy(to); this.t = 0; this.lasts = seconds; this.wants = on; this.had = this.with }
  /** Sends it to the floor before him, or onto what stands there. */
  down(seconds: number) {
    const { b, size } = this, g = b.e.g, far = b.r + 0.1 + Math.max(size.x, size.z) / 2, x = b.pos.x + Math.sin(b.yaw) * far, z = b.pos.z + Math.cos(b.yaw) * far, floor = g.physics.ground(x, z, b.pos.y + 0.8 * b.shoulder, b.e)?.y ?? b.pos.y; this.goes(_v.set(0, Math.max(-0.5, floor - b.pos.y) + size.y / 2 + 0.01, far), seconds, 0)
  }
  /** Would it meet a lintel or a low ceiling over his head, here or as soon as he could take it down? What it has seen counts until that is behind him. */
  private stoops() {
    // On the way down the whole box sweeps out in front of him.
    const { b, half, beam } = this, { pos } = b, up = 0.6 * b.shoulder, high = Math.max(b.h + 0.04, b.shoulder + 0.21 * b.h) + this.size.y + 0.05 - up, x = Math.sin(b.yaw), z = Math.cos(b.yaw), far = 2 * half + 0.36 + b.speed * 0.32; let low = false
    for (let i = 2; i >= 0 && !low; i--) { const d = far * i / 2; if (b.around.cast(pos.x + x * d, pos.y + up, pos.z + z * d, 0, 1, 0, high)) { low = true; beam.set(pos.x + x * d, 0, pos.z + z * d) } }
    if (!low && this.low) { const dx = beam.x - pos.x, dz = beam.z - pos.z, on = dx * x + dz * z; low = on > -half - 0.2 && on < far + 0.2 && Math.abs(dx * z - dz * x) < half + 0.3 }
    if (low === this.low) return; this.low = low; this.goes(this.home(), low ? 0.22 : 0.32)
  }
  /** One step, when he has gone his way. */
  step() {
    if (this.hold === 'over' && this.wants && this.t > this.lasts && this.b.e.g.clock.tick % 2 === 0) this.stoops()
    const { b, e, is } = this, k = this.lasts ? smooth(0, 1, (this.t += STEP) / this.lasts) : 1
    this.was.copy(is); this.turned = this.turn; this.before = this.with
    if (this.t <= this.lasts + STEP) is.lerpVectors(this.from, this.to, k)
    this.with = this.had + (this.wants - this.had) * k; this.turn += wrapAngle(this.turns - this.turn) * 0.25
    const a = b.yaw, c = Math.cos(a), s = Math.sin(a); e.yaw = a + this.turn; if (this.fallen) { e.quat.multiply(this.lay).multiply(this.slant.slerp(ONE, 0.25)); e._yaw = null } _v.copy(this.mid).applyQuaternion(e.quat); e.pos.set(b.pos.x + is.x * c + is.z * s - _v.x, b.pos.y + is.y - _v.y, b.pos.z - is.x * s + is.z * c - _v.z); e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0)
  }
  private readonly drawn = new Vector3()
  private readonly rotation = new Quaternion()
  private shown = false
  /** @internal Drawing the same moment again, placement has taken the load back to where the rules put it. */
  again() {
    if (!this.shown) return
    const ob = this.e._ob
    ob.position.copy(this.drawn); ob.quaternion.copy(this.rotation); ob.updateMatrixWorld(true)
  }
  /** First lift clear of the head, then draw it back overhead. Follow the same path in reverse to lower it. */
  private arc(o: Vector3, s: number, alpha: number) {
    const { from, to, lasts } = this
    if (!lasts || this.t >= lasts + STEP || Math.abs(to.y - from.y) <= 0.15) return
    const rises = to.y > from.y, lo = rises ? from : to, hi = rises ? to : from
    const t = (this.t - (1 - alpha) * STEP) / lasts, u = rises ? t : 1 - t
    const up = smooth(0, 0.735, u), back = smooth(lasts < 0.12 ? 0.47 : 0.595, 1, u)
    const out = lo.z + (this.half + 0.29 - lo.z) * up
    o.y = (lo.y + (hi.y - lo.y) * up) / s
    o.z = (out + (hi.z - out) * back) / s
  }
  /** Draws it where his chest takes it, before the hands go to it. breast is where his chest is at rest. off is the turn still to settle. */
  bear(p: Pose, breast: Vector3, alpha: number, off = 0) {
    const { e, was, is, mid } = this, ob = e._ob, at = p.at, s = Math.hypot(at[0], at[1], at[2]), o = _v.lerpVectors(was, is, alpha).divideScalar(s), k = this.before + (this.with - this.before) * alpha, i = B.chest, turn = _q.set(p.G[i * 4], p.G[i * 4 + 1], p.G[i * 4 + 2], p.G[i * 4 + 3])
    if (this.hold === 'over') this.arc(o, s, alpha)
    // A sudden change of heading turns the whole pose. Take that turn out
    // before damping the smaller twists of the chest that come with each step.
    turn.premultiply(_r.setFromAxisAngle(UP, -off))
    const round = wrapAngle(2 * Math.atan2(turn.y, turn.w)), runs = smooth(3, 6.5, this.b.speed)
    const share = 0.45 - 0.25 * runs, most = 0.45 + 0.45 * runs
    // Let the chest and the hands finish on different lines. On a turn the
    // load comes round to its launch direction just ahead of the shoulders.
    const release = this.wants > 0 && this.wants < 1 ? Math.min(1, (1 - k) / (1 - this.wants)) : 0
    // His chest may still be turning when he first takes hold. Carry that
    // turn into the load as it leaves the floor and out again as he sets it down.
    const held = this.wants === 0 || !this.had ? k : 1
    const goes = held * (1 - 0.85 * release) * (round - Math.sign(round) * Math.min(Math.abs(round), most) * (1 - share * k))
    turn.multiply(_r.setFromAxisAngle(UP, -round)).slerp(ONE, 1 - 0.45 * k).multiply(_r.setFromAxisAngle(UP, goes))
    turn.premultiply(_r.setFromAxisAngle(UP, held * off - 0.68 * release * wrapAngle(off - this.aheadOfTurn))).normalize()
    o.sub(breast).applyQuaternion(turn).add(breast)
    o.x += (p.P[i * 3] - breast.x) * k; o.y += (p.P[i * 3 + 1] - breast.y) * k; o.z += (p.P[i * 3 + 2] - breast.z) * k
    // A running knee comes higher than the bottom of the load.
    if (this.hold === 'front') o.y += Math.max(0, breast.y - p.P[i * 3 + 1]) * k * 0.73 * smooth(1.2, 4, this.b.speed)
    const x = at[0] * o.x + at[4] * o.y + at[8] * o.z + at[12], y = at[1] * o.x + at[5] * o.y + at[9] * o.z + at[13], z = at[2] * o.x + at[6] * o.y + at[10] * o.z + at[14]; turn.premultiply(_r.setFromAxisAngle(UP, Math.atan2(at[8], at[10]))).multiply(_r.setFromAxisAngle(UP, this.turned + wrapAngle(this.turn - this.turned) * alpha)); if (this.fallen) turn.multiply(this.lay).multiply(this.slant)
    ob.quaternion.copy(turn).normalize(); ob.position.set(x, y, z).sub(_w.copy(mid).applyQuaternion(turn)); ob.updateMatrixWorld(true)
    this.drawn.copy(ob.position); this.rotation.copy(ob.quaternion); this.shown = true
  }
  /** It leaves his hands, at this speed. */
  lets(v?: Vector3) {
    const { b, e } = this, g = b.e.g, list = loadsOf(g), i = list.findIndex((l) => l.load === this); b.load = undefined; if (i < 0) return; const l = list[i]; list.splice(i, 1); b.e.pace /= l.was; if (b.e.player) g.emit('usable', b.e.player, null); if (!e.alive) return
    for (const c of e.body?.colliders ?? []) c.setEnabled(true); g.physics.dirty = true; e.vel.set(0, 0, 0); if (v) { e.vel.copy(v); g.sfx?.('whoosh', { at: e, volume: 0.5 }); e.emit('$thrown', b.e); b.e.emit('throw', e) } else if (this.wants) e.vel.copy(b.vel as Vector3)
  }
  /** Flat out of his hands and up a little, and on with him. */
  throws() {
    const { b, e } = this, l = loadsOf(b.e.g).find((x) => x.load === this), v = l?.o.throw ?? 10, to = v ? catcher(b, v) : undefined; ahead(b.yaw, b.plane, _v)
    // To a friend who stands there it flies in a bow that ends before his chest, and he puts up his hands for it.
    if (to) { const x = to.pos.x - e.pos.x, z = to.pos.z - e.pos.z, d = Math.hypot(x, z), t = Math.min(1.1, Math.max(0.35, d / v)), far = Math.max(0, d - 0.16 * to.full) / d; this.lets(_w.set(x * far / t, (to.pos.y + 0.94 * to.shoulder - e.pos.y - this.size.y / 2) / t + b.e.g.physics.gravity * t / 2, z * far / t).clone()); to.target = e; to.becomes('catch'); to.target = undefined; return }
    this.lets(new Vector3(_v.x * v + b.vel.x * 0.6, 4.2, _v.z * v + b.vel.z * 0.6))
  }
  get throwable() { return loadsOf(this.b.e.g).find((x) => x.load === this)?.o.throw !== 0 }
  /** @internal How far he can turn into a throw while his feet are still skidding. */
  get aheadOfTurn() {
    const { b } = this, { job, body, pad } = b
    if (body.name !== 'skid' || job.name !== 'toss' || b.e.strafe || b.plane || pad.push < 0.2) return 0
    // The rules turn him on the last step of the skid. If the throw will
    // leave before that, keep facing the old way. Otherwise start turning now.
    const until = b.speed / (b.hand.skid[2] * b.e.speed / 5.5)
    if (until > job.x.ends[1] - job.t + 0.001) return 0
    return wrapAngle(Math.atan2(pad.way.x, pad.way.z) - b.yaw)
  }
  /** Wind up beside the shoulder in one hand, draw in for a chest pass in two, or take it overhead if it is there already. */
  winds(seconds: number) {
    const { b, hold } = this, h = this.home(new Vector3())
    if (b.shortArms && hold !== 'over') {
      if (hold === 'one') h.set(h.x * 1.6, b.shoulder * 0.65, 0.45 * (b.h - b.shoulder))
      else h.y -= 0.03
    } else if (hold === 'one') h.set(Math.sign(h.x) * Math.max(Math.abs(h.x) * 1.6, b.r + 0.1, 0.365), b.shoulder + 0.11 * b.h, -0.025 * b.h)
    else if (hold === 'front' || this.low) { h.y += 0.12; h.z -= 0.05 }
    else h.set(0, Math.max(h.y, b.h + this.size.y * 0.56), 0.1 * b.h)
    this.goes(h, seconds)
  }
  /** The launch point stays on the same line however far the arm drew back. The load leaves the chest turn as it leaves his hands. */
  swings(seconds: number) {
    const { b, hold, depth, size } = this
    const x = hold === 'one' ? this.home().x * 0.64 : 0, y = b.shoulder + (hold === 'one' ? 0.1 * b.h : b.shortArms ? -0.12 : 0) + size.y * 0.1
    const z = Math.max(0.38 * b.h, depth / 2 + Math.max(0.28, 0.59 * (b.h - b.shoulder)))
    this.goes(new Vector3(x, y, z), seconds, 0.21)
  }
  /** Does he let go of it by himself: did it break, does he swim, roll or hang? */
  get lost() { const { b, e } = this; return !b.e.alive || !e.alive || !!b.e.parent || b.on === 'water' || b.on === 'hold' || b.on === 'down' || (b.body.x.m.tall ?? 1) < 0.6 || !!b.e.swimming }
}

/** Whoever of his own side stands where he looks, and has both hands free: whom he was told to throw it to, or the nearest to his line. */
function catcher(b: Body, speed: number): Body | undefined {
  const { e } = b, { g } = e, asked = bodyOf(b.target), can = (m: Body | undefined): m is Body => !!m && m !== b && m.e.alive && m.on === 'ground' && m.free > 1 && !m.load && !m.pair && !!m.e.skills.hands && !m.shortArms; if (can(asked)) return asked; if (!e.team) return
  let best: Body | undefined, least = 0.35; for (const x of g.entities) {
    if (x === e || !x.actor || x.team !== e.team) continue; const m = bodyOf(x); if (!can(m)) continue; const dx = m.pos.x - b.pos.x, dz = m.pos.z - b.pos.z, d = Math.hypot(dx, dz); if (d < 1.4 || d > 1.2 * speed || Math.abs(m.pos.y - b.pos.y) > 2.5) continue
    const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - b.yaw)); if (off < least && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - m.yaw)) < 1.3) { least = off; best = m }
  } return best
}
const loads = new WeakMap<Game, Entry[]>()
export const loadsOf = (g: Game) => { let l = loads.get(g); if (!l) loads.set(g, l = []); return l }
/** Who carries it, whom or what, if anybody does. */
export const bearerOf = (g: Game, e: Entity): Entity | undefined => { const l = loadsOf(g); for (let i = 0; i < l.length; i++) if (l[i].e === e) return l[i].who }
/** And whom or what somebody carries. */
export const cargoOf = (who: Entity): Entity | undefined => loadsOf(who.g).find((l) => l.who === who)?.e
declare module '../core/entity' {
  interface Entity { /** Who carries it: in the arms, on the back, in the hands. Whoever sits in a car has it as parent instead. */ readonly carriedBy?: Entity }
}
Object.defineProperty(Entity.prototype, 'carriedBy', { get(this: Entity) { return bearerOf(this.g, this) }, configurable: true })
export function makeCarry(g: Game, e: Entity, o: CarryOptions) {
  if (!(e instanceof Entity)) fail('g.carry() needs an entity first.', "Example: g.carry(g.prop('barrel', { pos: [2, 0], body: 'dynamic' }), { damage: 20 }).")
  if ((e as Nimble).skills?.by?.makes) {
    if (o.hold && !(o.hold in SEATS)) fail(`g.carry(): nobody holds ${e.label} like that: hold: '${o.hold}'.`, "People and creatures: hold: 'back', 'arms' or 'shoulder'.")
    e.data.$ride = { hold: o.hold as Seat | undefined, throw: o.throw ?? 0, pace: o.pace } satisfies Riding; e.on('$thrown', () => o.thrown?.(e.data.$by, e))
    g.use(e, { label: o.label ?? t`Carry` /* button: a friend who cannot walk, max 14 */, how: o.hold === 'shoulder' ? 'shoulder' : 'carry', when: (who) => !loadsOf(g).some((l) => l.who === who || l.e === e), run: (who) => o.lift?.(who, e) }); return
  }
  if (o.hold && o.hold in SEATS) fail(`g.carry(): ${e.label} is a thing, and lies on no ${o.hold}.`, "Things: hold: 'one', 'front' or 'over'.")
  if (e.body?.kind !== 'dynamic') fail(`g.carry(): ${e.label} is not loose, so it cannot fall or fly.`, "Make it with body: 'dynamic'.")
  let flies = 0; e.on('touch', (x) => { if (o.damage && g.time < flies && x?.maxHp > 0 && x !== e.data.$by) { x.hurt(o.damage, { from: e.data.$by, push: 5, kind: 'thrown' }); flies = 0 } })
  e.data.$lift = (who: any) => { if (!loadsOf(g).some((l) => l.who === who || l.e === e)) { lift(g, e, who, o); o.lift?.(who, e) } } // a hook puts it into his hands
  g.use(e, { label: o.label ?? t`Lift` /* button: a box or a barrel, max 14 */, how: 'lift', when: (who) => !loadsOf(g).some((l) => l.who === who || l.e === e), run: (who) => { lift(g, e, who, o); o.lift?.(who, e) } }); e.on('$thrown', () => { flies = g.time + 1.6; o.thrown?.(e.data.$by, e) })
}
function lift(g: Game, e: Entity, who: any, o: CarryOptions) {
  const b = e.body!, box = b.colliders[0]?.shape as any, size = box?.halfExtents ? Math.max(box.halfExtents.x, box.halfExtents.y) : box?.radius ?? 0.35; for (const c of b.colliders) c.setEnabled(false); g.physics.dirty = true; who.pace *= o.pace ?? 0.8; const l: Entry = { e, who, o, t: 0, size, told: '', was: o.pace ?? 0.8 }; loadsOf(g).push(l); e.data.$by = who; g.sfx?.('pickup', { at: e, volume: 0.4 })
  const by = who.skills?.by as Runner | undefined, W = by?.work
  if (by && W?.e === e && W.limbs.length) {
    // Where the hands cannot reach above the head, carry it at the chest by default.
    const mode = W.limbs.length < 2 ? 'one' : !o.hold && by.b.shortArms ? 'front' : holdOf(e, o)
    const load = l.load = by.b.load = new Load(e, by.b, mode)
    load.goes(load.home(), 0.3)
  } else if (who.can?.('carry')) who.play('carry', { upper: true, loop: true })
  who.bump?.(-3); who.emit('lift', e)
}
/** By its size: in one hand, in both arms, or over the head what one would not see past. */
export const holdOf = (e: Entity, o?: CarryOptions): 'one' | 'front' | 'over' => { if (o?.hold && !(o.hold in SEATS)) return o.hold as 'front'; const s = boxOf(e).getSize(_w), most = Math.max(s.x, s.y, s.z); return most < 0.36 ? 'one' : most < 0.78 ? 'front' : 'over' }
/** What the button does with it now. */
const saysOf = (l: Entry) => l.o.throw === 0 ? t`Put down` /* button: what somebody carries, max 14 */ : t`Throw` /* button: what somebody carries, max 14 */
/** Holds what is carried where it belongs. Runs after everything has moved. */
export function stepLoads(g: Game, dt: number) {
  const list = loadsOf(g); for (let i = list.length - 1; i >= 0; i--) {
    const l = list[i], { e, who: w, load } = l; l.t += dt; const p = w.player; if (p && l.t > 0.05 && !p.data.$use) { const says = saysOf(l); if (says !== l.told) { l.told = says; g.emit('usable', p, { entity: e, label: says, action: 'interact' }) } } else if (p?.data.$use) l.told = ''
    if (load) { if (load.lost) load.lets(); else if (!load.placed) load.step(); continue }
    const front = !!w.can?.('carry'), gone = !w.alive || !e.alive || w.parent, go = !gone && l.t > 0.15 && p && !p.data.$use && g.inputs.index.has('interact') && p.input.pressed('interact', 0.15)
    const f = ahead(w.yaw, w.skills?.plane, _v), k = Math.min(1, l.t / 0.16)
    if (!gone && !go) { const r = front ? w.radius + l.size * 0.9 : 0, y = front ? w.height * 0.52 : w.height + l.size + 0.05 + (w.mover?.lift ?? 0); e.pos.set(e.pos.x + (w.pos.x + f.x * r - e.pos.x) * k, e.pos.y + (w.pos.y + y - e.pos.y) * k, e.pos.z + (w.pos.z + f.z * r - e.pos.z) * k); e.yaw = w.yaw; e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0); continue }
    list.splice(i, 1); w.pace /= l.was; if (front) w.stop?.(undefined); if (p) g.emit('usable', p, null); if (!e.alive) continue
    for (const c of e.body?.colliders ?? []) c.setEnabled(true); g.physics.dirty = true; const v = go ? l.o.throw ?? 10 : 0, d = v ? w.radius + l.size * 0.6 : w.radius + l.size + 0.15; e.pos.set(w.pos.x + f.x * d, w.pos.y + (v ? w.height * 0.75 : l.size + 0.05), w.pos.z + f.z * d); e._snap(); e.vel.copy(f).multiplyScalar(v); if (v) { e.vel.y = 4.2; e.vel.addScaledVector(w.vel, 0.6); if (w.can?.('throw')) w.play('throw', { upper: true, speed: 1.6 }); g.sfx?.('whoosh', { at: e, volume: 0.5 }); w.bump?.(3); e.emit('$thrown', w); w.emit('throw', e) }
  }
}
