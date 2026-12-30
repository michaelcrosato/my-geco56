// What an arena throws at people: arms that sweep over the floor, a hammer from the sky, a top that whirls across, cannons, fans, a beam that wanders.
// Each announces itself, begins again with every round of a match, and tells computer players when it comes. Where it is is settled in steps; frames only show it.
import { Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { angleTo, clamp, damp, fxRng, smooth, TAU, toVec, wrapAngle, yawOf, type Place, type Tint } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import { Rigged } from '../world/level/course'
import type { Telegraph } from '../fx/decals'
import { footingOf, type Ground, type Threat } from '../ai/footing'
import { Floor } from './floor'
import { Ring, ringLook } from './ring'

export type PerilKind = 'sweeper' | 'hammer' | 'spinner' | 'cannon' | 'fan' | 'laser'
export interface PerilOptions {
  /** Where it stands. Default: sweepers and spinners in the middle of the floor made last, cannons, fans and lasers beside it. A hammer stands nowhere. */
  at?: Place
  /** Cannons, fans and lasers: on which side of the floor they stand, as an angle; 0 is the side towards +Z. With at: which way they look. */
  rot?: number
  /** Metres. Sweeper: how far its arms reach (default to the edge). Hammer: how wide its blow is (1.9). Spinner: its radius (0.9). Cannon: that of its ball (0.5). Fan: half the width of its stream (2.2). */
  r?: number
  /** Arms of a sweeper. Default 1. */
  arms?: number
  /** Sweeper: one more arm at this height, in metres, that turns the other way and catches whoever jumps at the wrong moment. */
  high?: number
  /** Sweeper: turns the other way every so many seconds, with a bell. Default: never. */
  flips?: number
  /** Sweeper and laser: radians per second (1 and 0.7). Spinner and cannon: metres per second (9 and 13). */
  speed?: number
  /** Seconds from one blow, run, shot, gust or beam to the next. Hammer and spinner 4, cannon 3.5, laser 5, fan 6. */
  every?: number
  /** Seconds it is announced. About 1. */
  warn?: number
  /** Seconds a fan blows. Default 2.6. */
  on?: number
  /** How much quicker it is after a minute: 0.6 is 60 % (default), 0 never changes. */
  faster?: number
  /** Seconds of play before it begins. Default 2; give the second danger of an arena 12 or 20. */
  starts?: number
  /** How hard it throws, 0 to 1, as in g.blow. Fans: 1 carries people along at 5 metres per second. */
  power?: number
  /** Health it takes. Default none: it only throws. */
  damage?: number
  /** Hammer, spinner, cannon: what they aim at. 'people' (default), 'anywhere', an entity or a place. */
  aim?: 'people' | 'anywhere' | Entity | Place
  /** Hammer: a ring runs along the ground from its blow, and one has to jump over it. Default true. */
  wave?: boolean
  /** Hammer: cracks the pieces of a g.floor. Default true. */
  breaks?: boolean
  /** Whom it can strike, by tag. Default 'player'. */
  by?: string
  color?: Tint
  /** Runs when it catches somebody. If it returns false, they are neither thrown nor hurt. */
  hit?: (who: any) => any
  tag?: string | string[]
}
/** What it threatens: a floor, or ground that ends somewhere. */
interface Site { middle: Vector3; reach: number; floor?: Ground }

const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), STEP = 1 / 60
const RED = '#ff4d3d', BLUE = '#4cc9f0', DARK = '#3a3f4a', STEEL = '#c9d0d8', CREAM = '#fff3df'

/** A danger of an arena. */
export abstract class Peril extends Rigged implements Threat {
  /** false: it stands still and does nothing. */ armed = true
  /** Seconds of play since it began. */ protected t = 0
  private met = new Map<Entity, number>()
  constructor(g: Game, readonly kind: PerilKind, readonly o: PerilOptions, readonly site: Site, at: Vector3, yaw: number, key: string, parts: Object3D[]) {
    const root = new Object3D(); root.add(...parts); super(g, { pos: at, rot: yaw, tag: ['hazard', kind, ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: kind }, `${kind},${key},${String(o.color ?? '')}`, root, parts)
    footingOf(g).perils.push(this); this.update = () => { const F = footingOf(g), on = this.armed && F.live() && F.time >= (o.starts ?? 2); if (on) this.t += STEP; this.step(on) }
  }
  /** How much quicker it has become. */ protected get quick() { return 1 + (this.o.faster ?? 0.6) * this.t / 60 }
  /** One step. on: it may do something now. */ protected abstract step(on: boolean): void
  /** Back to the start. */ protected abstract again(): void
  mend() { this.t = 0; this.met.clear(); this.again() }
  protected say(name: string, at: Entity | Vector3 = this, volume = 0.5, pitch = 1) { this.g.sfx?.(name, { at, volume, pitch }) }
  /** Everybody it may strike, a moment after the last time at the earliest. */
  protected *victims(rest = 0.8): Generator<[any, () => void]> { const now = this.g.time; for (const e of this.g.all(this.o.by ?? 'player')) if (!e.parent /* carried: its carrier is struck */ && !(e.safe > 0) && !(now < (this.met.get(e) ?? -9))) yield [e, () => this.met.set(e, now + rest)] }
  protected throws(e: any, x: number, z: number, power: number, lift?: number, push?: number) { if (this.o.hit?.(e) === false) return; const own = this.o.power; this.emit('hit', e); this.g.emit('struck', e, this.kind); this.g.blow(e, { power: clamp(own ?? power), dir: { x, z }, lift, push: own === undefined ? push : undefined, damage: this.o.damage }) }
  /** Somebody, or some place, to go for. */
  protected goal(): Vector3 {
    const { g, o, site } = this, a = o.aim ?? 'people'; if (a instanceof Entity) return a.pos.clone(); if (typeof a === 'object') return toVec(a, new Vector3(), (x, z) => g.groundAt(x, z), `g.hazard('${this.kind}') aim`)
    if (a !== 'people' && a !== 'anywhere') fail(`g.hazard('${this.kind}'): aim is "${String(a)}".`, "Use 'people', 'anywhere', an entity or a place.")
    const { middle: m, reach } = site, l = a === 'people' ? g.all(o.by ?? 'player').filter((e) => Math.abs(e.pos.y - m.y) < 3 && Math.hypot(e.pos.x - m.x, e.pos.z - m.z) < reach + 3) : []; if (l.length) return g.pick(l).pos.clone(); if (site.floor instanceof Floor) return site.floor.random()
    const w = g.range(0, TAU), d = reach * Math.sqrt(g.rng.next()) * 0.85; return new Vector3(m.x + Math.sin(w) * d, m.y, m.z + Math.cos(w) * d)
  }
  /** Marks what is about to be struck. */
  protected mark(shape: 'circle' | 'line', at: Vector3, size: number | [number, number], seconds: number, dir?: Vector3): Telegraph | undefined { return this.g.telegraph?.({ shape, at: [at.x, at.y + 0.02, at.z], size, seconds, color: this.o.color ?? RED, damage: this.o.damage, ...(dir ? { dir: [dir.x, 0, dir.z] } : {}) }) }
}
const build = (make: (m: Maker) => void) => { const m = new Maker(1); make(m); return finishSculpt(m, {}, 8) }
const lying = (m: Maker, r: number, l: number, o = {}) => m.cylinder(r, l, o).turn(Math.PI / 2, 0, 0)
/** Along +Z at a height: foam in two colours round a steel core, thicker at its end, where a lamp glows. */
function arm(m: Maker, from: number, to: number, y: number, hue: Tint, r: number) {
  const n = Math.max(3, Math.round((to - from) / 0.75)), w = (to - from) / n; m.paint(DARK, 'metal'); lying(m, r * 0.42, to, { sides: 10 }).at(0, y, to / 2)
  for (let i = 0; i < n; i++) { m.paint(i % 2 ? CREAM : hue, 'plastic'); lying(m, i === n - 1 ? r * 1.35 : r, w * 0.97, { bevel: r * 0.4, sides: 14 }).at(0, y, from + (i + 0.5) * w) } m.paint(hue, 'glow'); m.ball(r * 0.62, 12).at(0, y, to + r * 0.5)
}
/** What cannons and fans stand on, beside the floor. */
const stand = (m: Maker) => { m.paint('#8a6a4a', 'wood'); m.cylinder(1.15, 0.35, { bevel: 0.08 }).at(0, -0.18, 0); m.paint('#6b5138', 'wood'); m.cylinder(0.75, 5, { top: 0.5 }).at(0, -2.85, 0) }

/** Arms that turn round a post at the height of a shin: jump over them. */
class Sweeper extends Peril {
  private a = 0; private was = 0; private w = 0; private way = 1; private up = 0; private beat = 0; private readonly n: number; private readonly long: number; private readonly own = new Vector3()
  static at(s: Site) { return s.middle }
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const n = Math.round(clamp(o.arms ?? 1, 1, 6)), long = o.r ?? Math.max(3, site.reach - 0.35), hue = o.color ?? RED, tall = (o.high ?? 0.6) + 0.5
    const post = build((m) => { m.paint(DARK, 'metal'); m.cylinder(0.52, 0.16, { bevel: 0.06 }).at(0, 0.08, 0); m.paint(STEEL, 'metal'); m.cylinder(0.2, tall).at(0, tall / 2, 0); m.paint(hue, 'glow'); m.ball(0.24).at(0, tall + 0.12, 0) })
    const low = build((m) => { m.paint(hue, 'plastic'); m.cylinder(0.36, 0.44, { bevel: 0.1 }).at(0, LOW, 0); for (let i = 0; i < n; i++) m.group(() => arm(m, 0.45, long, LOW, hue, 0.17)).turn(0, i / n * TAU, 0) })
    const high = o.high ? [build((m) => { m.paint(BLUE, 'plastic'); m.cylinder(0.3, 0.4, { bevel: 0.1 }).at(0, o.high!, 0); arm(m, 0.4, long, o.high!, BLUE, 0.13) })] : []
    super(g, 'sweeper', o, site, at, yaw, `${n},${long},${o.high}`, [post, low, ...high]); this.n = n; this.long = long; if (site.floor) this.own.copy(this.pos).sub(site.floor.pos).applyQuaternion(_q.copy(site.floor.quat).invert()); this.again()
  }
  protected again() { this.a = this.was = Math.PI; this.w = 0; this.up = 0; this.way = 1; this.bell = this.o.flips || Infinity } private bell = Infinity
  /** Radians per second it turns now. */ get turning() { return this.w }
  /** Slows down, and turns the other way. */ flip() { this.way = -this.way; this.say('bell', this, 0.5, 1.3) }
  protected step(on: boolean) {
    const { site, o } = this, f = site.floor, s = Math.sign(this.w) || 1; this.was = this.a
    if (f) { this.pos.copy(this.own).applyQuaternion(f.quat).add(f.pos); this.quat.copy(f.quat); this._yaw = null } // its post stands in the floor, whichever way that leans and turns
    if (on && this.t < STEP * 1.5) this.say('horn', this, 0.4, 1.2); this.up = clamp(this.up + (on ? 0.9 : footingOf(this.g).live() ? 0 : -0.9) * STEP)
    if (on && this.t > this.bell) { this.bell = this.t + this.o.flips! / Math.sqrt(this.quick); this.flip() }
    // It rises first, and gathers speed.
    const want = on && this.t > 0.9 ? this.way * (o.speed ?? 1) * this.quick : 0; this.w += clamp(want - this.w, -1.1 * STEP, 1.1 * STEP); this.a = wrapAngle(this.a + this.w * STEP); if (!on || this.up < 1) return
    if ((this.beat -= Math.abs(this.w) * STEP) < 0) { this.beat = TAU / this.n / 2; this.say('whoosh', this, clamp(Math.abs(this.w) * 0.22, 0.1, 0.5), 0.7 + Math.abs(this.w) * 0.12) }
    for (const [e, done] of this.victims()) {
      const d = this.near(e.pos), rad = e.radius ?? 0.4, tall = e.height ?? 1.4, way = Math.atan2(_v.x, _v.z), feet = _v.y; if (d > this.long + rad || d < 0.2) continue
      for (let i = 0; i <= this.n; i++) {
        const top = i === this.n; if (top && !o.high) break; const y = top ? o.high! : LOW, thick = top ? 0.13 : 0.18, at = top ? -this.a * 0.8 : this.a + i / this.n * TAU, off = wrapAngle(way - at)
        if (feet > y + thick || feet + tall < y - thick || Math.cos(off) < 0 || Math.abs(Math.sin(off)) * d > rad + thick) continue
        const go = top ? -s : s; done(); _w.set(Math.cos(at) * go + Math.sin(at) * 0.5, 0, -Math.sin(at) * go + Math.cos(at) * 0.5).applyQuaternion(this.quat); this.throws(e, _w.x, _w.z, 0.62, 3.6, 7.6); break
      }
    }
  }
  /** Leaves in _v where a place lies seen from the post, and returns how far away it is. */
  private near(p: { x: number; y: number; z: number }) { _v.set(p.x, p.y, p.z).sub(this.pos).applyQuaternion(_q.copy(this.quat).invert()); return Math.hypot(_v.x, _v.z) }
  sweep(x: number, y: number, z: number, r: number) {
    if (this.up < 0.9 || Math.abs(this.w) < 0.05) return Infinity; const d = this.near({ x, y, z }); if (d > this.long + r || Math.abs(_v.y) > 1.6) return Infinity
    const way = Math.atan2(_v.x, _v.z), s = Math.sign(this.w), wide = (r + 0.18) / Math.max(0.6, d); let best = Infinity
    for (let i = 0; i < this.n; i++) { let ahead = wrapAngle((way - this.a - i / this.n * TAU) * s); if (ahead < -wide) ahead += TAU; best = Math.min(best, Math.max(0, ahead - wide) / Math.abs(this.w)) } return best
  }
  above(x: number, y: number, z: number, r: number) {
    if (!this.o.high || this.up < 0.9 || Math.abs(this.w) < 0.05) return Infinity; const d = this.near({ x, y, z }); if (d > this.long + r) return Infinity; const s = -Math.sign(this.w), wide = (r + 0.15) / Math.max(0.6, d); let ahead = wrapAngle((Math.atan2(_v.x, _v.z) + this.a * 0.8) * s); if (ahead < -wide) ahead += TAU; return Math.max(0, ahead - wide) / Math.abs(this.w * 0.8)
  }
  against(x: number, z: number) { const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz) || 1, s = -(Math.sign(this.w) || 1); return { x: dz / d * s, z: -dx / d * s } }
  /** Close to the post an arm takes longer to pass than anybody stays in the air. */
  hot(x: number, y: number, z: number) { const w = Math.abs(this.w); return this.up > 0.5 && w > 0.2 && Math.abs(y - this.pos.y) < 2 && Math.hypot(x - this.pos.x, z - this.pos.z) < Math.min(this.long * 0.45, 2.3 / w) }
  _place(alpha: number) {
    if (this.moving) { const [, low, high] = this.moving, a = this.was + angleTo(this.was, this.a) * alpha, k = smooth(0, 1, this.up); low.rotation.y = a; if (high) high.rotation.y = -a * 0.8; for (const p of this.moving) { p.position.y = (k - 1) * ((this.o.high ?? 0.6) + 1.2); p.visible = k > 0.01 } }
    super._place(alpha)
  }
}
const LOW = 0.42

/** A mallet as long as the arena is wide. It marks where it will land. */
class Hammer extends Peril {
  private phase: 'wait' | 'aim' | 'down' = 'wait'; private left = 0; private to = new Vector3(); private from = 0; private lie = UPRIGHT; private was = UPRIGHT; private sign?: Telegraph; private next?: Vector3; private readonly long: number; private readonly wide: number
  static at(s: Site) { return s.middle }
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const r = o.r ?? 1.9, long = site.reach + 3.2, hue = o.color ?? '#ff8a3d'
    super(g, 'hammer', o, site, at, yaw, `${r},${long}`, [build((m) => {
      m.paint('#b9834f', 'wood'); lying(m, 0.16, long, { top: 0.12, sides: 12 }).at(0, r * 0.52, long / 2); m.paint(hue, 'plastic'); m.cylinder(r * 0.56, r * 1.3, { bevel: r * 0.13, sides: 24 }).at(0, r * 0.65, 0)
      m.paint(CREAM, 'plastic'); for (const y of [0.17, 1.13]) m.cylinder(r * 0.6, r * 0.24, { bevel: r * 0.08, sides: 24 }).at(0, r * y, 0)
    })]); this.long = long; this.wide = r; this.again(); if (o.wave !== false) void g.prepare(() => ringLook())
  }
  protected again() { this.phase = 'wait'; this.left = 0.5; this.lie = this.was = UPRIGHT; this.sign?.cancel(); this.sign = this.next = undefined }
  /** Comes down now, after its warning: at a place, or where it likes. */
  now(at?: Place) { if (at !== undefined) this.next = toVec(at, new Vector3(), (x, z) => this.g.groundAt(x, z), 'hammer.now'); if (this.phase === 'wait') this.left = 0 }
  protected step(on: boolean) {
    const { g, o, site: { middle: m, reach } } = this, r = this.wide, warn = o.warn ?? 1.1; this.was = this.lie; if (on || this.phase !== 'wait') this.left -= STEP
    if (this.phase === 'wait') {
      this.lie = Math.min(UPRIGHT, this.lie + 1.5 * STEP); if (!on || this.left > 0) return
      const at = this.next ?? this.goal(), x = at.x - m.x, z = at.z - m.z, d = Math.hypot(x, z), k = Math.min(1, Math.max(0.1, reach - r * 0.4) / (d || 1)); this.next = undefined; this.to.set(m.x + x * k, 0, m.z + z * k); this.to.y = g.physics.ground(this.to.x, this.to.z, m.y + 2)?.y ?? m.y
      this.from = d > 1.2 ? yawOf(x, z) : g.range(0, TAU); this.left = warn / Math.sqrt(this.quick); this.phase = 'aim'; this.sign = this.mark('circle', this.to, r, this.left); this.say('whoosh', this.to, 0.5, 0.55)
    } else if (this.phase === 'aim') {
      // Up it goes and hangs there; within the last sixth of a second it falls.
      this.lie = this.left > FALL ? damp(this.lie, RAISED, 5, STEP) : RAISED * clamp(this.left / FALL) ** 0.6; if (this.left > 0) return; this.phase = 'down'; this.left = 0.35; this.lie = 0; this.lands()
    } else if (this.left <= 0) { this.phase = 'wait'; this.left = Math.max(0.2, (o.every ?? 4) / this.quick - warn - 0.35) }
  }
  private lands() {
    const { g, o, to, wide: r, site } = this, back = this.from + Math.PI
    for (const [e, done] of this.victims(0.4)) { const x = e.pos.x - to.x, z = e.pos.z - to.z, d = Math.hypot(x, z); if (d > r + (e.radius ?? 0.4) * 0.5 || Math.abs(e.pos.y - to.y) > 1.8) continue; done(); this.throws(e, d > 0.1 ? x / d : Math.sin(back), d > 0.1 ? z / d : Math.cos(back), 1, 6.5) }
    if (o.breaks !== false && site.floor instanceof Floor) site.floor.stamp(to, r * 0.95, 1.1)
    g.fx?.('land', to, { scale: r * 1.5, sfx: false }); this.say('hit_heavy', to, 1.2, 0.55); this.say('land', to, 1, 0.5); g.shake?.(0.38, to); this.emit('land', to)
    if (o.wave !== false) new Ring(g, to.clone(), { r: site.reach * 1.4, speed: 9, power: clamp((o.power ?? 1) * 0.45), jump: true, by: o.by ?? 'player', color: o.color ?? '#ffb347' })
  }
  hot(x: number, y: number, z: number, r: number, soon: number) { return this.phase === 'aim' && this.left < soon + 0.6 && Math.abs(y - this.to.y) < 2.5 && Math.hypot(x - this.to.x, z - this.to.z) < this.wide + r + 0.15 }
  _place(alpha: number) {
    if (this.moving) {
      // It hangs on the end of its handle, far outside; the head swings up and down.
      const h = this.moving[0], a = this.was + (this.lie - this.was) * alpha, s = Math.sin(this.from), c = Math.cos(this.from), L = this.long, out = L - Math.cos(a) * L; h.visible = a < UPRIGHT - 0.05
      _q.copy(this._ob.quaternion).invert(); h.position.set(this.to.x + s * out, this.to.y + Math.sin(a) * L, this.to.z + c * out).sub(this._ob.position).applyQuaternion(_q); h.quaternion.copy(_q).multiply(_r.setFromAxisAngle(UP, this.from)).multiply(_r.setFromAxisAngle(SIDE, a))
    } super._place(alpha)
  }
}
const UPRIGHT = 1.35, RAISED = 0.95, FALL = 0.16

/** A top that whirls from edge to edge, along a line it has shown before. */
class Spinner extends Peril {
  private phase: 'rest' | 'aim' | 'run' = 'rest'; private left = 1; private way = new Vector3(0, 0, 1); private far = 0; private lost = 0; private whirl = 0; private sign?: Telegraph; private readonly r: number
  static at(s: Site) { return s.middle }
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const r = o.r ?? 0.9, hue = o.color ?? '#a55cff'
    super(g, 'spinner', o, site, at, yaw, `${r}`, [build((m) => {
      m.paint(hue, 'gloss'); m.lathe([[0.02, 0.02], [0.12, 0.1], [r * 0.6, 0.34], [r * 0.94, 0.52], [r, 0.66], [r * 0.9, 0.8], [r * 0.42, 1], [0.12, 1.08], [0.1, 1.4], [0, 1.42]]); m.paint(CREAM, 'gloss'); m.ring(r * 0.99, 0.09).at(0, 0.66, 0)
      m.paint('#ffd23f', 'glow'); m.ball(0.13).at(0, 1.45, 0); m.paint(CREAM, 'plastic'); m.around(6, r * 0.96, () => m.ball(0.15, 10).at(0, 0.66, 0))
    })]); this.r = r; this.home = at.clone(); this.again()
  }
  private home: Vector3
  protected again() { this.phase = 'rest'; this.left = 0.8; this.whirl = this.lost = 0; this.sign?.cancel(); this.sign = undefined; this.pos.copy(this.home); this._snap() }
  /** How far a straight way is firm, up to max. */
  private free(x: number, z: number, max: number) { const F = footingOf(this.g), p = this.pos, r = this.r + 0.5; let d = 0; while (d < max && F.firm(p.x + x * (d + r), p.y, p.z + z * (d + r), 1.5, this)) d += 0.6; return d }
  protected step(on: boolean) {
    const { g, o, pos: p, r, site } = this, warn = o.warn ?? 1; if (on) this.left -= STEP; this.whirl = damp(this.whirl, !on ? 0 : this.phase === 'run' ? 26 : this.phase === 'aim' ? 18 : 6, 3, STEP)
    if (this.lost > 0) { // the ground went from under it: it comes back from the sky
      if ((this.lost -= STEP) > 1.6) p.y -= 0.22; else if (this.lost <= 0) { p.copy(site.floor?.refuge(site.middle as any, 2) ?? this.home); this._snap(); this.phase = 'rest'; this.left = 1.2; g.fx?.('land', p, { scale: 2 }) } return
    }
    const h = g.physics.ground(p.x, p.z, site.middle.y + 2.5, this); if (!h || h.y < site.middle.y - 2.4) { this.lost = 3; this.sign?.cancel(); return } p.y = h.y
    if (this.phase === 'rest' && on && this.left <= 0) {
      // Straight at somebody, or the way that leads farthest.
      const to = this.goal(), x = to.x - p.x, z = to.z - p.z, d = Math.hypot(x, z) || 1; let best = 1.2; for (const a of [0, 0.25, -0.25, 0.6, -0.6, 1.2, -1.2, Math.PI]) { const c = Math.cos(a), s = Math.sin(a), X = (x * c + z * s) / d, Z = (z * c - x * s) / d, f = this.free(X, Z, site.reach * 2); if (f > best) { best = f + (a ? 0 : 2); this.far = f; this.way.set(X, 0, Z) } if (best > 5) break }
      if (best <= 1.2) { this.left = 0.6; return } this.phase = 'aim'; this.left = warn / Math.sqrt(this.quick); this.sign = this.mark('line', p, [r * 2 + 0.3, this.far + r], this.left, this.way); this.say('charge', this, 0.6)
    } else if (this.phase === 'aim' && on && this.left <= 0) { this.phase = 'run'; this.say('dash', this, 0.9, 0.7) }
    else if (this.phase === 'run') { const go = Math.min(this.far, (o.speed ?? 9) * this.quick * clamp(this.far / 1.4, 0.25, 1) * STEP); p.addScaledVector(this.way, go); this.far -= go; if (this.far <= 0.02) { this.phase = 'rest'; this.left = Math.max(0.5, (o.every ?? 4) / this.quick - warn - 0.8) } }
    if (!on) return; const fast = this.phase === 'run', k = fast ? 0.7 : 0
    for (const [e, done] of this.victims(0.5)) { const x = e.pos.x - p.x, z = e.pos.z - p.z, d = Math.hypot(x, z), y = e.pos.y - p.y; if (d > r + (e.radius ?? 0.4) * 0.9 || y > 1.05 || y < -1.2) continue; done(); const q = (1 - k * 0.5) / Math.max(0.05, d); this.throws(e, x * q + this.way.x * k, z * q + this.way.z * k, fast ? 0.78 : 0.4) }
  }
  hot(x: number, y: number, z: number, r: number, soon: number) {
    if (this.lost > 0 || Math.abs(y - this.pos.y) > 1.6) return false; const R = this.r + r + 0.15, dx = x - this.pos.x, dz = z - this.pos.z; if (dx * dx + dz * dz < R * R) return true; if (this.phase === 'rest' || this.phase === 'aim' && this.left > soon + 0.5) return false
    const along = dx * this.way.x + dz * this.way.z; return along > 0 && along < this.far + R && Math.abs(dx * this.way.z - dz * this.way.x) < R
  }
  _place(alpha: number) { if (this.moving) { const p = this.moving[0], t = this.g.time + alpha * STEP, lean = 0.05 + 0.13 * clamp(1 - this.whirl / 20); p.rotation.set(Math.sin(t * 5) * lean, p.rotation.y + this.whirl * STEP, Math.cos(t * 4.3) * lean, 'YXZ'); p.visible = this.lost <= 0 || this.lost > 1.6 } super._place(alpha) }
}

/** Stands beside the floor, turns to somebody, and sends a ball straight across. */
class Cannon extends Peril {
  private phase: 'wait' | 'aim' = 'wait'; private left = 0; private look: number; private want: number; private kick = 0; private balls: { at: Vector3; dir: Vector3; far: number; e: Entity }[] = []; private sign?: Telegraph; private readonly r: number; private readonly facing: number
  static at = beside
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const hue = o.color ?? BLUE
    super(g, 'cannon', o, site, at, yaw, '', [
      build((m) => { stand(m); m.paint(CREAM, 'plastic'); m.around(7, 1.02, () => m.ball(0.12, 8).at(0, 0.02, 0)) }),
      build((m) => {
        m.paint(DARK, 'metal'); for (const e of [-1, 1]) { m.box(0.14, 0.62, 0.7, 0.05).at(e * 0.52, 0.3, 0); m.cylinder(0.3, 0.14, { sides: 16 }).turn(0, 0, Math.PI / 2).at(e * 0.64, 0.3, -0.1) }
        m.paint(hue, 'gloss'); m.lathe([[0, -0.72], [0.34, -0.66], [0.52, -0.3], [0.52, 0.1], [0.44, 0.75], [0.44, 1], [0.56, 1.04], [0.56, 1.2], [0.4, 1.2], [0.36, 0.7], [0, 0.6]]).turn(Math.PI / 2, 0, 0).at(0, 0.72, 0); m.paint(CREAM, 'plastic'); m.ring(0.5, 0.06).turn(Math.PI / 2, 0, 0).at(0, 0.72, 0.2)
      }),
    ]); this.r = o.r ?? 0.5; this.facing = this.look = this.want = yaw; this.again()
  }
  protected again() { this.phase = 'wait'; this.left = 0.4; this.look = this.want = this.facing; this.sign?.cancel(); this.sign = undefined; this.sweepUp() }
  private sweepUp() { for (const b of this.balls) if (b.e.alive) b.e.remove(); this.balls = [] }
  private get ahead() { return new Vector3(Math.sin(this.want), 0, Math.cos(this.want)) }
  protected step(on: boolean) {
    const { o, r, site, pos } = this; if (on) this.left -= STEP; this.kick = damp(this.kick, 0, 7, STEP); this.look += clamp(angleTo(this.look, this.want), -3.2 * STEP, 3.2 * STEP); for (const b of [...this.balls]) this.fly(b)
    if (!on || this.left > 0) return
    if (this.phase === 'wait') { const to = this.goal(); this.want = yawOf(to.x - pos.x, to.z - pos.z); this.phase = 'aim'; this.left = (o.warn ?? 1) / Math.sqrt(this.quick); const d = this.ahead; this.sign = this.mark('line', _w.set(pos.x, site.middle.y, pos.z).addScaledVector(d, 1.2), [r * 2 + 0.2, site.reach * 2 + 3], this.left, d); this.say('charge', this, 0.45, 0.8) } else this.fire()
  }
  private fire() {
    const { g, o, r, site } = this, dir = this.ahead, at = new Vector3(this.pos.x, site.middle.y + r + 0.06, this.pos.z).addScaledVector(dir, 1.3); this.look = this.want; this.kick = 1; this.phase = 'wait'; this.left = Math.max(0.3, (o.every ?? 3.5) / this.quick - (o.warn ?? 1))
    const e = g.ball({ pos: [at.x, at.y, at.z], r, mat: { color: '#30343d', rough: 0.35, metal: 0.4 }, body: 'none', tag: 'cannonball' }) as unknown as Entity; this.balls.push({ at, dir, far: site.reach * 2 + 7, e }); g.fx?.('muzzle', at, { dir, scale: 2.4 }); g.fx?.('puff', at, { scale: 1.2, sfx: false }); this.say('explosion_small', this, 0.8, 1.1); g.shake?.(0.12, at); this.emit('fire', e)
  }
  /** Rolls over whatever is there, and drops where nothing is. */
  private fly(b: Cannon['balls'][number]) {
    const { r, site, g } = this, y0 = site.middle.y, v = (this.o.speed ?? 13) * Math.sqrt(this.quick) * STEP; b.at.addScaledVector(b.dir, v); b.far -= v; const h = g.physics.ground(b.at.x, b.at.z, y0 + 1.2, b.e), on = !!h && h.y > y0 - 2.4
    if (on) b.at.y = damp(b.at.y, h!.y + r + 0.05, 14, STEP); else if (b.far < site.reach * 2 + 4) b.at.y -= 0.12; b.e.pos.copy(b.at); b.e.quat.premultiply(_q.setFromAxisAngle(_v.set(b.dir.z, 0, -b.dir.x), v / r)); if (b.far <= 0 || b.at.y < y0 - 14) { b.e.remove(); this.balls.splice(this.balls.indexOf(b), 1); return }
    for (const [e, done] of this.victims(0.6)) { const x = e.pos.x - b.at.x, z = e.pos.z - b.at.z, y = e.pos.y - b.at.y; if (Math.hypot(x, z) > r + (e.radius ?? 0.4) || y > r * 0.85 || y + (e.height ?? 1.4) < -r) continue; done(); const side = (x * b.dir.z - z * b.dir.x) * 0.6; this.throws(e, b.dir.x + b.dir.z * side, b.dir.z - b.dir.x * side, 0.85) }
  }
  hot(x: number, y: number, z: number, r: number, soon: number) {
    if (Math.abs(y - this.site.middle.y) > 2.6) return false; const R = this.r + r + 0.2, on = (from: Vector3, d: Vector3, far: number) => { const dx = x - from.x, dz = z - from.z, along = dx * d.x + dz * d.z; return along > -R && along < far && Math.abs(dx * d.z - dz * d.x) < R }
    return this.phase === 'aim' && this.left < soon + 0.5 && on(this.pos, this.ahead, this.site.reach * 2 + 4) || this.balls.some((b) => on(b.at, b.dir, (this.o.speed ?? 13) * (soon + 0.3)))
  }
  _place(alpha: number) { if (this.moving) { const b = this.moving[1], k = this.phase === 'aim' ? 1 + 0.05 * Math.sin(this.g.time * 40) * clamp(1 - this.left) : 1; b.rotation.y = this.look - this.yaw; b.position.set(-Math.sin(b.rotation.y) * this.kick * 0.35, 0, -Math.cos(b.rotation.y) * this.kick * 0.35); b.scale.set(k, k, 1 - this.kick * 0.18) } super._place(alpha) }
  /** @internal */ _dispose() { super._dispose(); this.sweepUp() }
}

/** Blows a stream across the floor, now and then: lean against it, or get out of it. */
class Fan extends Peril {
  private left = 1; private blows = false; private strong = 0; private whirl = 0; private puff = 0; private readonly wide: number; private readonly ahead: Vector3
  static at = beside
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const hue = o.color ?? '#3ddc97', r = o.r ?? 2.2, R = Math.max(1, r * 0.72), y = R + 0.35, blades = build((m) => { m.paint(CREAM, 'plastic'); for (let i = 0; i < 5; i++) m.group(() => m.box(R * 0.42, R * 0.8, 0.06, 0.025).turn(0, 0.5, 0).at(0, R * 0.5, 0)).turn(0, 0, i / 5 * TAU); m.paint(hue, 'gloss'); m.ball(R * 0.2).scale(1, 1, 0.8) }); blades.position.set(0, y, 0)
    super(g, 'fan', o, site, at, yaw, `${r}`, [build((m) => {
      stand(m); m.paint(hue, 'gloss'); m.ring(R + 0.12, 0.14).turn(Math.PI / 2, 0, 0).at(0, y, 0); m.box(0.4, R, 0.36, 0.1).at(0, R * 0.42, -0.3); m.paint(STEEL, 'metal'); for (const k of [0.36, 0.68]) m.ring(R * k, 0.025).turn(Math.PI / 2, 0, 0).at(0, y, 0.24); for (let i = 0; i < 4; i++) m.cylinder(0.022, R * 2, { sides: 6 }).turn(0, 0, i * Math.PI / 4).at(0, y, 0.24)
    }), blades]); this.wide = r; this.ahead = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)); this.again()
  }
  protected again() { this.blows = false; this.left = 0.6; this.strong = 0 }
  private get speed() { return (this.o.power ?? 0.7) * 5 }
  protected step(on: boolean) {
    const { g, o, ahead: d, pos: p, site, wide } = this, warn = o.warn ?? 0.9, long = o.on ?? 2.6, y = site.middle.y; if (on) this.left -= STEP
    if (on && this.left <= 0) { this.blows = !this.blows; this.left = this.blows ? warn + long : Math.max(0.8, (o.every ?? 6) / this.quick - warn - long); if (this.blows) { this.say('wind', this, 0.9); this.g.telegraph?.({ shape: 'line', at: [p.x, y + 0.02, p.z], dir: [d.x, 0, d.z], size: [wide * 2, site.reach * 2 + 2], seconds: warn, color: o.color ?? '#8ff2de' }) } }
    const full = on && this.blows && this.left < long; this.strong = damp(this.strong, full ? 1 : 0, full ? 7 : 5, STEP); this.whirl += (this.blows ? 6 + 26 * this.strong : 1.5) * STEP; if (this.strong < 0.05) return
    for (const e of g.all(o.by ?? 'player')) { const w = e.mover && this.carries(e.pos.x, e.pos.y, e.pos.z); if (w) { e.mover.blown.x += w.x; e.mover.blown.z += w.z } }
    if (this.strong > 0.4 && (this.puff -= STEP) < 0) { this.puff = 0.07; const s = fxRng.range(-1, 1) * wide * 0.9, k = fxRng.range(1, site.reach * 1.4); g.fx?.('gust', [p.x + d.x * k + d.z * s, y + fxRng.range(0.25, 1.5), p.z + d.z * k - d.x * s], { dir: d, sfx: false }) }
  }
  private inside(x: number, y: number, z: number) { const d = this.ahead, dx = x - this.pos.x, dz = z - this.pos.z, along = dx * d.x + dz * d.z; return along > 0 && along < this.site.reach * 2 + 3 && Math.abs(dx * d.z - dz * d.x) < this.wide && Math.abs(y - this.site.middle.y) < 4 }
  carries(x: number, y: number, z: number) { const v = this.speed * this.strong; return this.strong >= 0.05 && this.inside(x, y, z) ? { x: this.ahead.x * v, z: this.ahead.z * v } : undefined }
  wind(x: number, y: number, z: number) { return (this.blows || this.strong > 0.1) && this.inside(x, y, z) ? { x: this.ahead.x * this.speed, z: this.ahead.z * this.speed } : undefined }
  _place(alpha: number) { if (this.moving) this.moving[1].rotation.z = this.whirl; super._place(alpha) }
}
/** A lamp beside the floor. A thin line shows from which side it comes; then the beam wanders across at the height of a shin: jump over it. */
class Laser extends Peril {
  private phase: 'wait' | 'aim' | 'cut' = 'wait'; private left = 0; private a = 0; private was = 0; private way = 1; private hum = 0; private look = 0; private readonly wide: number; private readonly far: number
  static at = beside
  constructor(g: Game, o: PerilOptions, site: Site, at: Vector3, yaw: number) {
    const hue = o.color ?? '#ff2f6d'
    super(g, 'laser', o, site, at, yaw, '', [
      build((m) => { stand(m); m.paint(DARK, 'metal'); m.cylinder(0.55, 0.14, { bevel: 0.05 }).at(0, 0.07, 0) }),
      build((m) => {
        m.paint(STEEL, 'metal'); lying(m, 0.3, 1, { bevel: 0.09 }).at(0, LOW, -0.18); m.paint(DARK, 'metal'); for (const z of [-0.5, -0.32, -0.14]) lying(m, 0.36, 0.07, { bevel: 0.02 }).at(0, LOW, z); lying(m, 0.36, 0.2, { bevel: 0.05 }).at(0, LOW, 0.3); m.paint(hue, 'glow'); m.ball(0.22).scale(1, 1, 0.6).at(0, LOW, 0.4)
      }),
      build((m) => { m.paint(hue, 'neon'); lying(m, 0.075, 1, { sides: 10, bevel: 0 }).at(0, LOW, 0.5) }), // a metre of beam, drawn out as far as it goes
    ]); this.far = Math.hypot(at.x - site.middle.x, at.z - site.middle.z); this.wide = Math.asin(clamp((site.reach + 0.4) / this.far, 0.2, 0.98)); this.again()
  }
  protected again() { this.phase = 'wait'; this.left = 0.5; this.a = this.was = 0; this.way = 1 }
  private get pace() { return (this.o.speed ?? 0.7) * this.quick }
  protected step(on: boolean) {
    const { g, o, pos: p, site, way } = this; this.was = this.a; if (!on) { if (this.phase !== 'wait') this.again(); return } this.left -= STEP
    if (this.phase === 'wait') { if (this.left > 0) return; this.phase = 'aim'; this.left = (o.warn ?? 1.1) / Math.sqrt(this.quick); this.way = g.rng.next() < 0.5 ? 1 : -1; this.a = this.was = -this.way * this.wide; this.say('charge', this, 0.6, 1.3); return }
    if (this.phase === 'aim') { if (this.left <= 0) { this.phase = 'cut'; this.hum = 0; this.say('laser', this, 1.1, 0.7) } return }
    this.a += way * this.pace * STEP; if ((this.hum -= STEP) < 0) { this.hum = 0.22; this.say('plasma', this, 0.18, 0.6) }
    if (this.a * way > this.wide) { this.again(); this.left = Math.max(0.5, (o.every ?? 5) / this.quick - (o.warn ?? 1.1)); return }
    const w = this.yaw + this.a, s = Math.sin(w), c = Math.cos(w); for (const [e, done] of this.victims()) {
      const x = e.pos.x - p.x, z = e.pos.z - p.z, y = e.pos.y - site.middle.y; if (x * s + z * c < 0.4 || Math.abs(x * c - z * s) > (e.radius ?? 0.4) + 0.08 || y > LOW + 0.08 || y + (e.height ?? 1.4) < LOW - 0.08) continue
      done(); g.fx?.('hit_laser', [e.pos.x, p.y + LOW, e.pos.z], { scale: 1.4 }); this.throws(e, c * way + s * 0.35, c * 0.35 - s * way, 0.55, 4, 7)
    }
  }
  sweep(x: number, y: number, z: number, r: number) {
    if (this.phase === 'wait' || Math.abs(y - this.site.middle.y) > 1.6) return Infinity; const dx = x - this.pos.x, dz = z - this.pos.z, off = wrapAngle(yawOf(dx, dz) - this.yaw), wide = (r + 0.08) / Math.max(0.6, Math.hypot(dx, dz)), ahead = (off - this.a) * this.way
    return ahead < -wide || Math.abs(off) > this.wide + wide ? Infinity : Math.max(0, ahead - wide) / this.pace + (this.phase === 'aim' ? this.left : 0)
  }
  against(x: number, z: number) { const w = yawOf(x - this.pos.x, z - this.pos.z); return { x: -Math.cos(w) * this.way, z: Math.sin(w) * this.way } }
  /** Next to the lamp it stays longer than anybody is in the air. */
  hot(x: number, y: number, z: number) { return this.phase !== 'wait' && Math.abs(y - this.site.middle.y) < 2 && Math.hypot(x - this.pos.x, z - this.pos.z) < 2.6 }
  /** Metres from the lamp to where the floor ends that way. */
  private reach(a: number) { const R = this.site.reach + 0.6, D = this.far, side = D * Math.sin(a); return D * Math.cos(a) + Math.sqrt(Math.max(0, R * R - side * side)) }
  _place(alpha: number) {
    if (this.moving) {
      const [, head, beam] = this.moving, lit = this.phase !== 'wait', a = this.was + (this.a - this.was) * alpha, thin = this.phase === 'aim' ? 0.2 + 0.1 * Math.sin(this.g.time * 38) : 0.9 + 0.12 * Math.sin(this.g.time * 61); this.look = lit && this.phase === 'cut' ? a : this.look + (a - this.look) * 0.16
      head.rotation.y = this.look; beam.visible = lit; beam.rotation.y = a; beam.position.y = LOW * (1 - thin); beam.scale.set(thin, thin, this.reach(a))
    } super._place(alpha)
  }
}
function beside(s: Site, rot: number) { const d = s.reach + 1.9; return new Vector3(s.middle.x + Math.sin(rot) * d, s.middle.y, s.middle.z + Math.cos(rot) * d) }
const KINDS = { sweeper: Sweeper, hammer: Hammer, spinner: Spinner, cannon: Cannon, fan: Fan, laser: Laser }

/** The floor it stands at, or the one made last; where there is none, how far the ground reaches from where it stands or from the middle of the scene. */
function siteOf(g: Game, kind: string, at: Vector3 | undefined): Site {
  const near = footingOf(g).floors.filter((f) => !at || Math.hypot(at.x - f.pos.x, at.z - f.pos.z) < f.r + 5 && Math.abs(at.y - f.pos.y) < 4).at(-1); if (near) return { middle: near.pos, reach: near.r, floor: near }
  const m = at?.clone() ?? new Vector3(0, g.groundAt(0, 0), 0); let sum = 0; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; let d = 0; while (d < 14) { const h = g.physics.ground(m.x + Math.sin(a) * (d + 0.5), m.z + Math.cos(a) * (d + 0.5), m.y + 1); if (!h || h.y < m.y - 1) break; d += 0.5 } sum += d / 8 }
  if (!sum) fail(`g.hazard('${kind}') found no ground${at ? ` at ${m.toArray().map((v) => +v.toFixed(1)).join(', ')}` : ' in the middle of the scene'}.`, `Make the floor first: g.floor({ r: 9 }); g.hazard('${kind}'). Or say where: at: [20, 0].`); return { middle: m, reach: Math.max(3, sum) }
}
declare module '../game' {
  interface Game {
    /** A danger for an arena, announced each time and known to computer players: 'sweeper' and 'laser' (jump over them), 'hammer', 'spinner', 'cannon' or 'fan'. It finds the floor by itself: g.hazard('sweeper', { arms: 2 }). It throws people and takes no health unless you give damage. */
    hazard(kind: PerilKind, o?: PerilOptions): Peril
  }
}
export const perilsPlugin: Plugin = {
  name: 'perils', order: -6,
  install(g) {
    const traps = g.hazard; g.hazard = ((kind: PerilKind, o: any = {}) => {
      const K = kind === 'laser' && o?.at !== undefined ? undefined : KINDS[kind] /* a laser with a place of its own is the gate that stands in ways and doors */; if (!K) { if (typeof kind === 'string' && !TRAPS.includes(kind)) fail(`g.hazard(): there is no hazard called "${kind}".`, suggest(kind, [...Object.keys(KINDS), ...TRAPS])); return traps(kind as any, o) }
      check(o, 'PerilOptions', `g.hazard('${kind}')`); const at = o.at !== undefined ? toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), `g.hazard('${kind}') at`) : undefined, side = kind === 'cannon' || kind === 'fan' || kind === 'laser', site = siteOf(g, kind, side && at ? undefined : at), rot = o.rot ?? 0
      return g._make(() => new K(g, o, site, at ?? K.at(site, rot).clone(), side ? at ? o.rot ?? yawOf(site.middle.x - at.x, site.middle.z - at.z) : rot + Math.PI : rot))
    }) as Game['hazard']
  },
  // Rings along the ground are no entities: they are led here.
  tick(g, dt) { for (const x of footingOf(g).perils) if (x instanceof Ring) x.tick(dt) },
  frame(g, _dt, alpha) { for (const x of footingOf(g).perils) if (x instanceof Ring) x.draw(alpha) },
  sceneEnd(g) { for (const x of [...footingOf(g).perils]) if (x instanceof Ring) x.end() },
  sceneStart(g) { if (g.fx && !g.fx.names().includes('gust')) g.fx.define('gust', { about: 'Air that rushes past: streaks and wisps. Give dir', color: '#ffffff', dir: [0, 0, 1], layers: [{ sprite: 'spark', count: 2, go: 'dir', spread: 0.05, speed: [9, 14], drag: 1.2, life: [0.3, 0.5], size: [0.03, 0.05, 0], stretch: 0.13, power: 0.9, lit: 1, alpha: [0, 0.55, 0] }, { sprite: 'wisp', count: 1, go: 'dir', spread: 0.1, speed: [5, 8], drag: 1, life: [0.4, 0.7], size: [0.2, 0.9], alpha: [0, 0.22, 0] }] }) },
}
const TRAPS = ['spikes', 'saw', 'crusher', 'blade', 'roller', 'fire', 'laser']
