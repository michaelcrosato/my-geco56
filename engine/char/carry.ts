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
import { boxOf } from './motion/knobs'
import type { LimbName } from './motion/move'
import { B, type Pose } from './motion/pose'
import type { Runner } from './motion/runner'

export interface CarryOptions {
  /** Said on the prompt. Default 'Lift'. */
  label?: string
  /** How people carry it: in 'one' hand, before them ('front') or 'over' their head. Default by its size. */
  hold?: 'one' | 'front' | 'over'
  /** Metres per second it is thrown forward. Default 10. 0 puts it down. */
  throw?: number
  /** Damage to whom it hits when thrown. Default 0. */
  damage?: number
  /** Speed of whoever carries it, 0..1. Default 0.8. */
  pace?: number
  /** Runs when it is lifted, and when it is thrown. */
  lift?: (who: any, self: any) => void
  thrown?: (who: any, self: any) => void
}
interface Entry { e: Entity; who: any; o: CarryOptions; t: number; size: number; /** What the prompt says now. */ told: string; was: number; load?: Load }
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), ONE = new Quaternion()

/** Which way he throws. Seen from the side he is turned to the camera a little, but what he throws stays on his line. */
const ahead = (yaw: number, line: 'x' | 'z' | undefined, to: Vector3) => to.set(line === 'z' ? 0 : line ? Math.sign(Math.sin(yaw)) || 1 : Math.sin(yaw), 0, line === 'x' ? 0 : line ? Math.sign(Math.cos(yaw)) || 1 : Math.cos(yaw))
/** What somebody has in his hands, or in one of them. */
export class Load {
  readonly holds: Partial<Record<LimbName, Hold>> = {}; readonly limbs: LimbName[] = []
  /** Where its middle is, seen from him: metres to his left, over his feet and ahead, and how far it is turned to his left; on this step and the one before, and on its way from one place to the next. */
  private readonly is = new Vector3(); private readonly was = new Vector3(); private readonly from = new Vector3(); private readonly to = new Vector3(); private turn = 0; private turned = 0; private turns = 0; private t = 0; private lasts = 0
  /** Over his head his palms are under it: by its sides he takes it up and sets it down. */ private readonly under: Partial<Record<LimbName, Hold>> = {}; private readonly sides: Partial<Record<LimbName, Hold>> = {}
  /** How much it goes along with his chest: not at all on the ground. */ private with = 0; private had = 0; private wants = 1
  /** Its middle, seen from its own origin, its size, and half its width. */ private readonly mid: Vector3; readonly size: Vector3; readonly half: number
  /** Under a lintel: what he carries over his head he has before his chest there. */ private low = false; private readonly beam = new Vector3()
  constructor(readonly e: Entity, readonly b: Body, readonly hold: 'one' | 'front' | 'over') {
    const box = boxOf(e), { is } = this; this.mid = box.getCenter(new Vector3()); this.size = box.getSize(new Vector3()); this.half = Math.max(this.size.x, this.size.z) / 2; if (e instanceof Prop) void e.object // from here on it is drawn by itself
    this.own(_v.copy(this.mid).applyQuaternion(e.quat).add(e.pos), is); this.was.copy(is); this.turn = this.turned = wrapAngle(e.yaw - b.yaw); this.turns = Math.round(this.turn / (Math.PI / 2)) * Math.PI / 2
    for (const l of ['handL', 'handR'] as const) if (b.holds[l]) { this.limbs.push(l); this.holds[l] = this.sides[l] = b.holds[l]! }
    if (hold === 'over') { const s = Math.sin(e.yaw - b.yaw), c = Math.cos(e.yaw - b.yaw); for (const [l, k] of [['handL', 1], ['handR', -1]] as const) { const x = k * Math.min(0.2, 0.36 * (Math.abs(s) > 0.7 ? this.size.z : this.size.x)); this.under[l] = { grip: { host: e, kind: 'point', palm: 'flat', at: { x: this.mid.x + x * c, y: box.min.y, z: this.mid.z + x * s }, out: { x: 0, y: -1, z: 0 } }, from: 0, way: 0.15 } } }
  }
  /** His hands go over to other places on it. */ private regrip(to: Partial<Record<LimbName, Hold>>) { for (const l of this.limbs) { const h = to[l]; if (!h || this.holds[l] === h) continue; h.from = this.b.e.g.clock.tick; h.way = 0.15; this.holds[l] = h } }
  private own(v: Vector3, to: Vector3) { const { b } = this, x = v.x - b.pos.x, z = v.z - b.pos.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return to.set(x * c - z * s, v.y - b.pos.y, x * s + z * c) }
  /** Metres that its middle is ahead of his. */ get ahead() { return this.is.z }
  /** Where it is carried, seen from him. */
  home(to = _w): Vector3 {
    const { b, size } = this, hold = this.low ? 'front' : this.hold, up = b.shoulder, turned = Math.abs(Math.sin(this.turns)) > 0.7, deep = turned ? size.x : size.z, right = this.limbs[0] === 'handR' ? -1 : 1
    if (hold === 'one') return to.set(right * 0.13 * b.h, 0.86 * up + size.y / 2, 0.2 * b.h + deep * 0.3); if (hold === 'over') return to.set(0, Math.max(b.h + 0.04, up + 0.21 * b.h) + size.y / 2, 0.02 * b.h)
    return to.set(0, 0.74 * up + size.y * 0.16, b.r * 0.62 + 0.05 + deep / 2)
  }
  /** Sends it on its way there; seconds. on: how much it goes along with him then. */
  goes(to: Vector3, seconds: number, on = 1) { this.from.copy(this.is); this.to.copy(to); this.t = 0; this.lasts = seconds; this.wants = on; this.had = this.with }
  /** Sends it to the floor before him, or onto what stands there. */
  down(seconds: number) {
    const { b, size } = this, g = b.e.g, far = b.r + 0.1 + Math.max(size.x, size.z) / 2, x = b.pos.x + Math.sin(b.yaw) * far, z = b.pos.z + Math.cos(b.yaw) * far, floor = g.physics.ground(x, z, b.pos.y + 0.8 * b.shoulder, b.e)?.y ?? b.pos.y; this.goes(_v.set(0, Math.max(-0.5, floor - b.pos.y) + size.y / 2 + 0.01, far), seconds, 0); if (this.hold === 'over') this.regrip(this.sides)
  }
  /** Would it meet a lintel or a low ceiling over his head, here or as soon as he could take it down? What it has seen counts until that is behind him. */
  private stoops() {
    const { b, half, beam } = this, { pos } = b, up = 0.6 * b.shoulder, high = Math.max(b.h + 0.04, b.shoulder + 0.21 * b.h) + this.size.y + 0.05 - up, x = Math.sin(b.yaw), z = Math.cos(b.yaw), far = half + 0.1 + b.speed * 0.32; let low = false
    for (let i = 2; i >= 0 && !low; i--) { const d = far * i / 2; if (b.around.cast(pos.x + x * d, pos.y + up, pos.z + z * d, 0, 1, 0, high)) { low = true; beam.set(pos.x + x * d, 0, pos.z + z * d) } }
    if (!low && this.low) { const dx = beam.x - pos.x, dz = beam.z - pos.z, on = dx * x + dz * z; low = on > -half - 0.2 && on < far + 0.2 && Math.abs(dx * z - dz * x) < half + 0.3 }
    if (low === this.low) return; this.low = low; this.goes(this.home(), low ? 0.22 : 0.32); if (low) this.regrip(this.sides)
  }
  /** One step, when he has gone his way. */
  step() {
    if (this.hold === 'over' && this.wants && this.t > this.lasts && this.b.e.g.clock.tick % 2 === 0) this.stoops()
    const { b, e, is } = this, k = this.lasts ? smooth(0, 1, (this.t += STEP) / this.lasts) : 1; this.was.copy(is); this.turned = this.turn; if (this.t <= this.lasts + STEP) is.lerpVectors(this.from, this.to, k); if (this.hold === 'over' && this.wants && !this.low && k > 0.55) this.regrip(this.under); this.with = this.had + (this.wants - this.had) * k; this.turn += wrapAngle(this.turns - this.turn) * 0.25
    const a = b.yaw, c = Math.cos(a), s = Math.sin(a); e.yaw = a + this.turn; _v.copy(this.mid).applyQuaternion(e.quat); e.pos.set(b.pos.x + is.x * c + is.z * s - _v.x, b.pos.y + is.y - _v.y, b.pos.z - is.x * s + is.z * c - _v.z); e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0)
  }
  /** Draws it where his chest takes it, before his hands go to it. breast: where that is when he stands. */
  bear(p: Pose, breast: Vector3, alpha: number) {
    const { e, was, is, mid } = this, ob = e._ob, at = p.at, s = Math.hypot(at[0], at[1], at[2]), o = _v.lerpVectors(was, is, alpha).divideScalar(s), k = this.with, i = B.chest, turn = _q.set(p.G[i * 4], p.G[i * 4 + 1], p.G[i * 4 + 2], p.G[i * 4 + 3])
    // Not half as far as his chest turns with his steps, and the faster he runs the steadier he holds it; but all the way with him while he is drawn turning about.
    const round = wrapAngle(2 * Math.atan2(turn.y, turn.w)), far = Math.abs(round), runs = smooth(3, 6.5, this.b.speed), most = 0.45 + 0.45 * runs, share = 0.45 - 0.25 * runs, goes = far < most ? round * share * k : Math.sign(round) * (far - most + most * share * k); turn.multiply(_r.setFromAxisAngle(UP, -round)).slerp(ONE, 1 - 0.45 * k).multiply(_r.setFromAxisAngle(UP, goes)); o.sub(breast).applyQuaternion(turn).add(breast)
    o.x += (p.P[i * 3] - breast.x) * k; o.y += (p.P[i * 3 + 1] - breast.y) * k; o.z += (p.P[i * 3 + 2] - breast.z) * k
    const x = at[0] * o.x + at[4] * o.y + at[8] * o.z + at[12], y = at[1] * o.x + at[5] * o.y + at[9] * o.z + at[13], z = at[2] * o.x + at[6] * o.y + at[10] * o.z + at[14]; turn.premultiply(_r.setFromAxisAngle(UP, Math.atan2(at[8], at[10]))).multiply(_r.setFromAxisAngle(UP, this.turned + wrapAngle(this.turn - this.turned) * alpha))
    ob.quaternion.copy(turn); ob.position.set(x, y, z).sub(_w.copy(mid).applyQuaternion(turn)); ob.updateMatrixWorld(true)
  }
  /** It leaves his hands, at this speed. */
  lets(v?: Vector3) {
    const { b, e } = this, g = b.e.g, list = loadsOf(g), i = list.findIndex((l) => l.load === this); b.load = undefined; if (i < 0) return; const l = list[i]; list.splice(i, 1); b.e.pace /= l.was; if (b.e.player) g.emit('usable', b.e.player, null); if (!e.alive) return
    for (const c of e.body?.colliders ?? []) c.setEnabled(true); g.physics.dirty = true; e.vel.set(0, 0, 0); if (v) { e.vel.copy(v); g.sfx?.('whoosh', { at: e, volume: 0.5 }); e.emit('$thrown', b.e); b.e.emit('throw', e) } else if (this.wants) e.vel.copy(b.vel as Vector3)
  }
  /** Flat out of his hands and up a little, and on with him. */
  throws() { const { b } = this, l = loadsOf(b.e.g).find((x) => x.load === this), v = l?.o.throw ?? 10; ahead(b.yaw, b.plane, _v); this.lets(new Vector3(_v.x * v + b.vel.x * 0.6, 4.2, _v.z * v + b.vel.z * 0.6)) }
  get throwable() { return loadsOf(this.b.e.g).find((x) => x.load === this)?.o.throw !== 0 }
  /** Back over his shoulder, or up behind his head; then ahead with all his weight. */
  winds(seconds: number) { const { b } = this, h = this.home(new Vector3()); if (this.hold === 'one') h.set(h.x * 1.6, b.shoulder + 0.1 * b.h, -0.12 * b.h); else h.set(0, Math.max(h.y, b.h + this.size.y * 0.4), -0.1 * b.h); this.goes(h, seconds) }
  swings(seconds: number) { const { b } = this; this.goes(new Vector3(this.is.x * 0.4, b.shoulder + (this.hold === 'one' ? 0.1 * b.h : 0) + this.size.y * 0.1, 0.38 * b.h), seconds) }
  /** Does he let go of it by himself: did it break, does he swim, roll or hang? */
  get lost() { const { b, e } = this; return !b.e.alive || !e.alive || !!b.e.parent || b.on === 'water' || b.on === 'hold' || b.on === 'down' || (b.body.x.m.tall ?? 1) < 0.6 || !!b.e.swimming }
}

const loads = new WeakMap<Game, Entry[]>()
export const loadsOf = (g: Game) => { let l = loads.get(g); if (!l) loads.set(g, l = []); return l }
export function makeCarry(g: Game, e: Entity, o: CarryOptions) {
  if (!(e instanceof Entity)) fail('g.carry() needs an entity first.', "Example: g.carry(g.prop('barrel', { pos: [2, 0], body: 'dynamic' }), { damage: 20 }).")
  if (e.body?.kind !== 'dynamic') fail(`g.carry(): ${e.label} is not loose, so it cannot fall or fly.`, "Make it with body: 'dynamic'.")
  let flies = 0; e.on('touch', (x) => { if (o.damage && g.time < flies && x?.maxHp > 0 && x !== e.data.$by) { x.hurt(o.damage, { from: e.data.$by, push: 5, kind: 'thrown' }); flies = 0 } })
  e.data.$lift = (who: any) => { if (!loadsOf(g).some((l) => l.who === who || l.e === e)) { lift(g, e, who, o); o.lift?.(who, e) } } // a hook puts it into his hands
  g.use(e, { label: o.label ?? t`Lift` /* button: a box or a barrel, max 14 */, how: 'lift', when: (who) => !loadsOf(g).some((l) => l.who === who || l.e === e), run: (who) => { lift(g, e, who, o); o.lift?.(who, e) } }); e.on('$thrown', () => { flies = g.time + 1.6; o.thrown?.(e.data.$by, e) })
}
function lift(g: Game, e: Entity, who: any, o: CarryOptions) {
  const b = e.body!, box = b.colliders[0]?.shape as any, size = box?.halfExtents ? Math.max(box.halfExtents.x, box.halfExtents.y) : box?.radius ?? 0.35; for (const c of b.colliders) c.setEnabled(false); g.physics.dirty = true; who.pace *= o.pace ?? 0.8; const l: Entry = { e, who, o, t: 0, size, told: '', was: o.pace ?? 0.8 }; loadsOf(g).push(l); e.data.$by = who; g.sfx?.('pickup', { at: e, volume: 0.4 })
  const by = who.skills?.by as Runner | undefined, W = by?.work; if (W?.e === e && W.limbs.length) { l.load = by!.b.load = new Load(e, by!.b, W.limbs.length < 2 ? 'one' : holdOf(e, o)); l.load.goes(l.load.home(), 0.3) } else if (who.can?.('carry')) who.play('carry', { upper: true, loop: true }); who.bump?.(-3); who.emit('lift', e)
}
/** By its size: in one hand, in both arms, or over the head what one would not see past. */
export const holdOf = (e: Entity, o?: CarryOptions) => { if (o?.hold) return o.hold; const s = boxOf(e).getSize(_w), most = Math.max(s.x, s.y, s.z); return most < 0.36 ? 'one' : most < 0.78 ? 'front' : 'over' }
/** What the button does with it now. */
const saysOf = (l: Entry) => l.o.throw === 0 ? t`Put down` /* button: what somebody carries, max 14 */ : t`Throw` /* button: what somebody carries, max 14 */
/** Holds what is carried where it belongs. Runs after everything has moved. */
export function stepLoads(g: Game, dt: number) {
  const list = loadsOf(g); for (let i = list.length - 1; i >= 0; i--) {
    const l = list[i], { e, who: w, load } = l; l.t += dt; const p = w.player; if (p && l.t > 0.05 && !p.data.$use) { const says = saysOf(l); if (says !== l.told) { l.told = says; g.emit('usable', p, { entity: e, label: says, action: 'interact' }) } } else if (p?.data.$use) l.told = ''
    if (load) { if (load.lost) load.lets(); else load.step(); continue }
    const front = !!w.can?.('carry'), gone = !w.alive || !e.alive || w.parent, go = !gone && l.t > 0.15 && p && !p.data.$use && g.inputs.index.has('interact') && p.input.pressed('interact', 0.15)
    const f = ahead(w.yaw, w.skills?.plane, _v), k = Math.min(1, l.t / 0.16)
    if (!gone && !go) { const r = front ? w.radius + l.size * 0.9 : 0, y = front ? w.height * 0.52 : w.height + l.size + 0.05 + (w.mover?.lift ?? 0); e.pos.set(e.pos.x + (w.pos.x + f.x * r - e.pos.x) * k, e.pos.y + (w.pos.y + y - e.pos.y) * k, e.pos.z + (w.pos.z + f.z * r - e.pos.z) * k); e.yaw = w.yaw; e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0); continue }
    list.splice(i, 1); w.pace /= l.was; if (front) w.stop?.(undefined); if (p) g.emit('usable', p, null); if (!e.alive) continue
    for (const c of e.body?.colliders ?? []) c.setEnabled(true); g.physics.dirty = true; const v = go ? l.o.throw ?? 10 : 0, d = v ? w.radius + l.size * 0.6 : w.radius + l.size + 0.15; e.pos.set(w.pos.x + f.x * d, w.pos.y + (v ? w.height * 0.75 : l.size + 0.05), w.pos.z + f.z * d); e._snap(); e.vel.copy(f).multiplyScalar(v); if (v) { e.vel.y = 4.2; e.vel.addScaledVector(w.vel, 0.6); if (w.can?.('throw')) w.play('throw', { upper: true, speed: 1.6 }); g.sfx?.('whoosh', { at: e, volume: 0.5 }); w.bump?.(3); e.emit('$thrown', w); w.emit('throw', e) }
  }
}
