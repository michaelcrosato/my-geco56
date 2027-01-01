// Doors that open when somebody comes, or with a key, or when told to. A leaf that swings is pushed: it keeps ahead of whoever goes through,
// as fast as he comes, so nobody loses a step at it, and who creeps opens it a crack. All others are open by the time he is there.
import { Box3, BufferGeometry, Color, Matrix4, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { pickNamed } from '../../core/errors'
import { clamp, lerp, smooth, toColor, toVec, type Place, type Tint } from '../../core/math'
import type { Knob, Side } from '../../char/motion/move'
import type { Maker } from '../../char/skills'
import { Body, type Physics } from '../../physics/physics'
import { partsOf, type Part } from '../../render/batch'
import { finishSculpt, Maker as Shaper } from '../../render/sculpt'
import { boxGeometry } from '../props'
import type { HoleTop } from './lattice'
import { curve, plain, Sheet } from './mesh'
import { poolOf, type PoolSlot } from './pool'
import type { Surf, Surfaces } from './surface'
import { t } from '../../ui/lines'
import type { Player } from '../../input/input'

export type DoorLook = 'wall' | 'wood' | 'planks' | 'panel' | 'office' | 'glass' | 'bars' | 'steel' | 'stone' | 'scifi' | 'scifi_white' | 'shutter' | 'rusty' | 'blast' | 'manor' | 'barn'
export interface DoorOptions {
  /** Middle of the doorway, on the floor. */
  at: Place
  /** Turn in radians. 0: people walk through along Z. */
  rot?: number
  /** Width and height of the doorway in metres. Default [1.2, 2.2]. */
  size?: [number, number]
  /** What it looks like, and with that how it moves: wood and panels swing, bars and stone sink into the floor, scifi, steel and glass slide. */
  look?: DoorLook
  /** Shape of the top: 'flat', 'arch', 'point' or 'cut' corners. */
  top?: HoleTop
  /** Colour of its paint. */
  color?: Tint
  /** Name of the key it needs, such as 'gold' or 'red'. It stays shut until door.unlock(). The name also colours the lock when it is a colour. */
  lock?: string
  /** What whoever tries it is told while it is locked: 'It is bolted from the other side'. */
  says?: string
  /** Opens for anybody who comes. Default true. With false it waits for door.open(), or for the interact button if the game has one. */
  auto?: boolean
  /** Which way a leaf swings. Default: away from whoever comes. 1: the way rot points, so that from there one has to pull it; -1: the other way. */
  swing?: 1 | -1
  /** Seconds it takes to open. Default 0.45. */
  seconds?: number
  /** Stays open once opened. */
  stay?: boolean
  tag?: string | string[]
  /** @internal surface and thickness of the wall a hidden door is part of */
  wall?: any
  /** @internal its paint is whole, for the rooms on both sides of it are new */
  fresh?: boolean
}
const SLIDES: Record<string, 'swing' | 'slide' | 'rise'> = { wall: 'rise', wood: 'swing', planks: 'swing', panel: 'swing', office: 'swing', glass: 'slide', bars: 'rise', steel: 'slide', stone: 'rise', scifi: 'slide', scifi_white: 'slide', shutter: 'rise', rusty: 'swing', blast: 'swing', manor: 'swing', barn: 'swing' }
const KEY: Record<string, string> = { gold: '#ffc42e', silver: '#d4dbe4', bronze: '#d08a4a', iron: '#8a8f98', bone: '#e8dcc0', crystal: '#7fd8ff' }
/** The colour a key's name stands for. */
export const keyColor = (key: string): string => { const k = KEY[key]; if (k) return k; const c = new Color(); try { return key.toLowerCase() in Color.NAMES || key.startsWith('#') ? '#' + c.set(key as any).getHexString() : '#ffc42e' } catch { return '#ffc42e' } }

const _m = new Matrix4(), _n = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), _v = new Vector3(), UP = new Vector3(0, 1, 0), ROUND = new Matrix4().makeRotationY(Math.PI)
/** Radians that a leaf swings when it is all the way open. Metres that it keeps ahead of whoever pushes it: an arm's length at first, and out of his way when he is past it. Metres that his head is ahead of his feet for each m/s, and half as wide as it is, in heights. */
const WIDE = 1.72, AHEAD = [0.3, 0.07], LEANS = 0.08, HEAD = 0.085
/** m/s at which a leaf moves somebody out of its way whom it opens on. */ const SHOVE = 1.6
/** What there is to take hold of: how high, in heights of the doorway or in metres, and how far out of the leaf. */
const LATCH: Partial<Record<DoorLook, [high: number, out: number]>> = { barn: [0.4, 0.07], wood: [0.4, 0.07], planks: [0.4, 0.07], panel: [1.02, 0.065], office: [1.02, 0.065], glass: [1.1, 0.04], rusty: [1.08, 0.075], blast: [1.05, 0.17], manor: [1.08, 0.08], steel: [1.02, 0.065], scifi: [1.1, 0.06], scifi_white: [1.1, 0.06] }
interface Leaf { slot: PoolSlot; /** +1 or -1: which way it moves. */ side: number; x: number; /** While it hangs open: nobody runs into it, but cameras know that it hides whoever is behind it. */ hides?: ReturnType<Physics['shade']> }
type Walker = Entity & { radius?: number; readonly height?: number; mover?: { readonly blown?: Vector3 }; skills?: { by?: Maker } }
/** A place on a leaf for a hand: its origin is the latch, and z points to whoever stands on that side of it. */
class Latch implements Knob {
  private readonly m = new Matrix4()
  constructor(readonly e: Door, readonly leaf: Leaf, readonly face: 1 | -1, private readonly at: Matrix4) {}
  matrix(drawn: boolean) { return this.e._leaf(this.leaf, drawn, this.m).multiply(this.at).elements }
}
/** Where a palm lies on a leaf that he pushes: before his shoulder, so that it slides towards the hinge as he goes through. */
class Palm implements Knob {
  private readonly m = new Matrix4(); private readonly at = new Matrix4()
  constructor(readonly e: Door, private readonly leaf: Leaf, private readonly face: 1 | -1, private readonly by: Walker & { height?: number }, private readonly hand: Side, private readonly high: number) {}
  matrix(drawn: boolean) {
    const { e, by, m } = this, h = by.height ?? 1.7, a = by.yaw, k = (this.hand ? -0.13 : 0.13) * h; e._leaf(this.leaf, drawn, m); const p = _v.copy(drawn ? by._ob.position : by.pos); p.x += Math.cos(a) * k + Math.sin(a) * 0.25; p.z += -Math.sin(a) * k + Math.cos(a) * 0.25; p.applyMatrix4(_n.copy(m).invert())
    const [lo, hi] = e._span(this.leaf), x = hi > 0 ? clamp(p.x, lo + 0.2, hi - 0.1) : clamp(p.x, hi + 0.1, lo - 0.2); this.at.makeTranslation(x, Math.min(this.high, 0.8 * e.tall), this.face * 0.05); if (this.face < 0) this.at.multiply(ROUND); return m.multiply(this.at).elements
  }
}
/** A door. Walkers find it by itself; door.open(), close(), lock and unlock() are yours. */
export class Door extends Entity {
  /** Nobody gets through until it is unlocked. */ locked = false; /** What whoever tries it meanwhile is told. */ says?: string
  /** Name of the key it needs. */ key?: string
  /** 0 shut, 1 open. */ t = 0
  auto: boolean; readonly width: number; readonly tall: number; readonly look: DoorLook
  /** Which way it swings, if that is not away from whoever comes. */ readonly swing?: 1 | -1
  private deep = 0; private want = 0; private stayT = 0; private side = 1; private leaves: Leaf[] = []; private seconds: number; private stay: boolean; private shakeT = 0; private told = 0
  /** Somebody stands in the doorway; and he has stopped it. */ private held = false; private stops = false; /** Seconds that he has, all along its way. */ private stuck = 0
  /** How far it is by the clock, 0 to 1, and how fast that goes; how open it was a step before, and is drawn. */ private k = 0; private rate = 0; private was = 0; private drew = NaN; /** What is left of the bump at the end of its way, in seconds, and how hard that was. */ private bumpT = 0; private bump = 0
  /** Who pushes it on this step, who comes next, who has been offered it for his hand, and how long somebody has only been near. */ private pusher?: Walker; private comer?: Walker; private hand?: Walker; private waits = 0
  /** @internal lets the level shut the light out */ shade?: (open: number) => void
  constructor(g: Game, o: DoorOptions, surfaces: Surfaces) {
    const [w, h] = o.size ?? [1.2, 2.2]; super(g, { pos: o.at, rot: o.rot ?? 0, tag: [...(o.look === 'wall' ? [] : ['door']), ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: 'door' }, new Object3D()); toVec(o.at, this.pos, (x, z) => g.groundAt(x, z), 'g.door at'); this._snap()
    const look = this.look = o.look ?? 'wood'; pickNamed(SLIDES, look, 'door look', 'g.door'); this.width = w; this.tall = h; this.auto = o.auto ?? true; this.swing = o.swing; this.seconds = Math.max(0.05, o.seconds ?? 0.45); this.stay = !!o.stay
    const two = w >= 1.7 && SLIDES[look] !== 'rise', top = o.top ?? 'flat', lw = two ? w / 2 : w, hue = o.color ?? '', thick = look === 'wall' ? o.wall?.thick ?? 0.4 : look === 'stone' ? 0.32 : 0.09
    for (const side of two ? [-1, 1] : [1]) {
      const key = `door:${look},${lw.toFixed(2)},${h.toFixed(2)},${top},${two ? side : 0},${String(hue)},${o.lock ?? ''}${o.wall ? JSON.stringify(o.wall) : ''}${o.fresh ? ',fresh' : ''}`, x = two ? side * w / 2 : SLIDES[look] === 'swing' ? w / 2 : 0
      this.leaves.push({ slot: poolOf(g).add(key, () => leafParts(g, surfaces, look, h, w, top, two ? side : 0, o), _m.identity(), { far: 110 }), side, x })
    }
    const R = g.physics.R; this.body = new Body(g.physics, this, { body: 'static' }, [R.ColliderDesc.cuboid(w / 2, h / 2, thick / 2 + 0.02).setTranslation(0, h / 2, 0)]); if (this.swings) for (const l of this.leaves) { l.hides = g.physics.shade(R.ColliderDesc.cuboid(lw / 2, h / 2, 0.05)); l.hides.setEnabled(false) } this.data.surface = /wood|planks|panel|office|manor|barn/.test(look) ? 'wood' : look === 'stone' ? 'stone' : 'metal'
    this.deep = thick; this.data.$size = [w, h, thick]; if (look === 'wall') { this.stay = true; this.seconds = o.seconds ?? 1.6 } this.says = o.says; if (o.lock) { this.locked = true; this.key = o.lock }
    if (!this.auto && g.use && g.inputs?.index?.has('interact')) g.use(this, { label: () => this.want ? t`Close` /* button: a door, max 14 */ : t`Open` /* button: a door, max 14 */, how: 'door', run: (who: Entity) => { this.want ? this.close() : this.open(who) } }); else this.on('interact', (who) => { this.open(who) })
    this._place(1)
  }
  get isOpen() { return this.t > 0.5 }
  /** @internal Is it open, or on its way there? */ get opens() { return this.want > 0 }
  /** @internal Does it hang on hinges, so that one can push it? */ get swings() { return SLIDES[this.look] === 'swing' }
  /** @internal Speed for a step back as a pair of leaves swings towards him.
   * A short first step gathers pace as the handles start to move. */
  get retreat() {
    const rate = this.width / this.seconds
    return clamp(1.14 * rate - 3.22, 0.5, 3.8) + 0.75 * rate * smooth(0.01, 0.065, this.t)
  }
  /** @internal Has it two leaves? */ get two() { return this.leaves.length > 1 }
  private beat = { from: -9, at: -9, blow: 0 }
  /** @internal somebody beats against it */ get beaten() { return this.g.time - this.beat.at < 0.3 }
  /** A hunter does not turn the handle: it throws itself against the door, which gives whoever flees a moment. */
  private holds(by: Entity) {
    const s = (by.brain as any)?.slow ?? 0, now = this.g.time, B = this.beat; if (!(s > 0) || this.want || this.t > 0) return false; if (!this.beaten) { B.from = now; B.blow = 0 } B.at = now; if (now - B.from >= s) { B.at = -9; (this.g as any).sfx?.('impact_wood', { at: this, volume: 1.2, pitch: 0.7 }); return false }
    if (now >= B.from + B.blow * 0.42) { B.blow++; this.shakeT = 0.35; (this.g as any).sfx?.(this.data.surface === 'metal' ? 'impact_metal' : 'impact_wood', { at: this, volume: 0.9, pitch: 0.8 }); this.emit('beat', by) } return true
  }
  /** Opens it, away from whoever opens it, or else from whoever is near. A locked door only rattles. */
  open(by?: Entity) {
    if (this.locked) { if (this.g.time > this.told) { this.told = this.g.time + 1.2; this.rattle(); this.emit('locked', by); const p = (by as { player?: Player } | undefined)?.player; if (this.says && p) p.hud?.toast(this.says, { kind: 'warn' }) } return false }
    if (by && this.holds(by)) return false
    this.stayT = 1.4; if (this.want) return true; this.want = 1; this.rate = 0; if (this.t < 0.05) { const who = by ?? this.nearest(4); this.side = this.swing ? -this.swing : who && this.own(_p.copy(who.pos).sub(this.pos)).z < 0 ? -1 : 1 }
    this.creak('door_open'); this.emit('open', by); return true
  }
  close() { if (this.want) { this.want = 0; this.rate = 0; this.creak('door_close'); this.emit('close') } }
  /** @internal Somebody shakes it in vain. */ rattle(volume = 0.5) { this.shakeT = 0.35; (this.g as any).sfx?.(this.data.surface === 'wood' ? 'impact_wood' : 'impact_metal', { at: this, volume }) }
  /** Somebody knocks: it is heard, and told as 'knock'. */
  knock(by?: Entity) { (this.g as any).sfx?.(this.data.surface === 'wood' ? 'impact_wood' : 'impact_metal', { at: this, volume: 0.45, pitch: 1.25 }); this.emit('knock', by); return this }
  /** Hinges creak, gates clank, stone grinds, sliding doors hiss. */
  private creak(name: string) { const heavy = this.look === 'stone' || this.look === 'wall', [sound, pitch] = this.swings ? [name, 1] : heavy ? ['impact_stone', 0.55] : this.look === 'bars' ? ['impact_metal', 0.7] : ['door_tech', 1]; (this.g as any).sfx?.(sound, { at: this, volume: name === 'door_open' ? 0.7 : 0.55, pitch }) }
  /** Takes the lock off. */
  unlock() { if (!this.locked) return this; this.locked = false; (this.g as any).sfx?.('unlock', { at: this }); this.emit('unlock'); return this }
  /** Locks it, with a key's name if you like. */
  lock(key?: string | { key?: string; says?: string }) { const o = typeof key === 'object' ? key : { key }; this.locked = true; if (o.key) this.key = o.key; if (o.says !== undefined) this.says = o.says; this.close(); return this }

  // ---- who comes ----
  /** A place or a way as the door has it: x along it, z through it. */ private own(v: Vector3) { return v.applyQuaternion(_q.copy(this.quat).invert()) }
  /** @internal Metres that somebody's middle is past the doorway, the way the leaf swings. */ depth(e: Entity) { const z = this.own(_p.copy(e.pos).sub(this.pos)).z; return this.want || this.t > 0 ? -z * this.side : this.swing ? z * this.swing : -Math.abs(z) }
  /** @internal Is he through, so that nothing of it is in his way any more? */ behind(e: Entity) { return this.depth(e) > 0.3 }
  /** @internal Seconds until his front is at the leaf, if he goes on as he does and that leads through it. 0: he is there. */
  due(e: Walker) {
    const p = this.own(_p.copy(e.pos).sub(this.pos)), v = this.own(_v.copy(e.vel)), r = e.radius ?? 0.35, L = e.skills?.by?.carries, side = Math.sign(p.z) || 1, gap = Math.abs(p.z) - (L ? Math.max(r, L.ahead + L.half) : r) - this.deep / 2, comes = -v.z * side
    if (gap < 0.08) return Math.abs(p.x) < this.width / 2 + r * 0.7 && comes > -0.1 ? 0 : Infinity
    return comes > 0.15 && Math.abs(p.x + v.x * gap / comes) < this.width / 2 + r * 0.5 ? gap / comes : Infinity
  }
  /** @internal Goes through on this step and has it open before him: by his hand, by his shoulder, by his nose. A locked one stays shut. */
  pushedBy(e: Entity) { if (this.locked) return false; if (!this.want && !this.open(e)) return false; this.stayT = 1.4; this.pusher = e; return true }
  /** @internal Does it have to give way now to somebody who goes through it as he does? */ nears(e: Entity) { return this.swings && !this.locked && !this.against(e as Walker) && this.due(e as Walker) < 0.3 && this.needs(e as Walker) > 0 }
  /** @internal Somebody in a hurry pulls it. */ tugs() { this.rate = Math.max(this.rate, 4.2) }
  /** @internal Would it fly open before somebody who runs into it? */ yields(e: Entity) { return !this.auto && this.swings && !this.locked && this.t < 0.3 && !this.want && !this.against(e as Walker) && this.due(e as Walker) < 0.2 }
  /** @internal It does: told as 'burst'. */ bursts(e: Entity) { if (!this.pushedBy(e)) return; this.rattle(1); this.emit('burst', e) }
  /** @internal A place in the doorway, so many metres before its middle, on the side of whoever asks, or below 0 behind it. */
  within(e: Entity, z: number, to: Vector3) { const p = this.own(_p.copy(e.pos).sub(this.pos)); return to.set(this.leaves.length > 1 ? 0 : -0.06 * Math.sign(this.leaves[0].x), 0, z * (Math.sign(p.z) || 1)).applyQuaternion(this.quat).add(this.pos) }
  /** @internal Where one stands who pulls it open: with two leaves before the middle, as far off as they are long; with one right beside its end, so that it swings past before him and the handle is at the shoulder on the side of the hinge. */
  aside(e: Walker, to: Vector3) {
    const p = this.own(_p.copy(e.pos).sub(this.pos)), l = this.leaves[0], r = e.radius ?? 0.35, z = r + 0.12
    if (this.leaves.length > 1) to.set(clamp(p.x, -0.2, 0.2), 0, Math.sign(p.z) * (this.width / 2 + 0.25)); else to.set(l.x - Math.sign(l.x) * Math.sqrt((this.width + 0.8 * r + 0.11) ** 2 - z * z), 0, Math.sign(p.z) * z)
    return to.applyQuaternion(this.quat).add(this.pos)
  }
  /** @internal Where one stands who shuts it: on the other side of the wall before the doorway; on the side of the leaf past its end, so many radians before it as it stands open. False: he is behind it, and pushes from there. */
  outside(e: Walker, before: number, to: Vector3): boolean {
    const z = this.depth(e), { x } = _p, r = e.radius ?? 0.35, two = this.leaves.length > 1, l = two && x * this.leaves[0].side < 0 ? this.leaves[1] : this.leaves[0], s = two ? l.side : 1, R = this.width / (two ? 2 : 1) + 0.8 * (r + this.deep / 2) + 0.06, a = this.t * WIDE
    if (z < 0.1) to.set(x, 0, this.side * Math.max(-z, r + 0.12)); else { if (Math.atan2(z, (l.x - x) * s) > a) return false; to.set(l.x - s * R * Math.cos(a - before), 0, -this.side * R * Math.sin(a - before)) }
    to.applyQuaternion(this.quat).add(this.pos); return true
  }
  /** Does it come towards him, so that he cannot push it? */ private against(e: Walker) { return this.t < 0.5 && (!!this.swing || this.t > 0.05) && this.depth(e) > 0 }
  /** How far a leaf has to be open to keep clear of him, of his head, which is the further ahead of his feet the faster he goes, and of what he carries before him, 0 to 1. */
  private needs(e: Walker) {
    const z = this.depth(e), x = _p.x, side = _p.z > 0 ? -1 : 1, k = this.want || this.t > 0 ? -this.side : this.swing ?? side, L = e.skills?.by?.carries; let most = this.clear(x, z, e.radius ?? 0.35, lerp(AHEAD[0], AHEAD[1], smooth(-0.6, 0.15, z)))
    if (e.height) { const p = this.own(_v.set(e.vel.x, 0, e.vel.z)).multiplyScalar(LEANS); most = Math.max(most, this.clear(x + p.x, z + p.z * k, HEAD * e.height, lerp(0.32, 0.03, smooth(-0.95, -0.1, z)))) }
    if (L) { const p = this.own(_v.set(Math.sin(e.yaw) * L.ahead, 0, Math.cos(e.yaw) * L.ahead)); most = Math.max(most, this.clear(x + p.x, z + p.z * k, 1.15 * L.half, AHEAD[1])) }
    return most
  }
  /** The same for something round, so far along the doorway and so far through it, with so much room. */
  private clear(px: number, z: number, r: number, room: number) {
    const long = this.leaves.length > 1 ? this.width / 2 : this.width, m = room + this.deep / 2; let most = 0
    for (const l of this.leaves) { const x = (l.x - px) * (this.leaves.length > 1 ? l.side : 1), R = Math.hypot(x, z); if (R < long + r * 0.8 && x > -r) most = Math.max(most, Math.atan2(z, x) + Math.asin(Math.min(1, (r + m) / Math.max(R, 1e-3)))) } return clamp(most / WIDE)
  }
  /** The nearest who stands within so many metres. */
  private nearest(far: number): Walker | undefined { let best: Walker | undefined; for (const e of this.g.entities as Walker[]) { if (!e.mover || !e.alive || e.parent || Math.abs(e.pos.y - this.pos.y) > 1.6) continue; const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z); if (d < far) { far = d; best = e } } return best }
  /** No leaf goes through anybody. Where somebody stands it stops: shutting it waits until he is gone; opening it moves him out of its way, unless it is he who pulls it: he steps aside himself. Gives back how far it comes on its way from one place to the next. */
  private minds(from: number, to: number): number {
    const shuts = to < from, long = this.leaves.length > 1 ? this.width / 2 : this.width; this.held = false
    for (const e of this.g.entities as Walker[]) {
      if (!e.mover || !e.alive || e.parent || e === this.pusher) continue; const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z; if (dx * dx + dz * dz > (this.width + 1) ** 2 || Math.abs(e.pos.y - this.pos.y) > 1.6) continue
      const z = this.depth(e), px = _p.x, pulls = e.skills?.by?.work?.e === this; if (pulls && this.leaves.length > 1 && !shuts) continue /* he draws both along as he steps back */; const r = (e.radius ?? 0.35) + this.deep / 2 + (pulls ? 0.04 - this.stuck /* his head is nearer to it than his feet; but he may stand against a wall */ : -0.02), inside = Math.abs(px) < this.width / 2 + 0.1 && Math.abs(z) < r; if (inside) this.held = true
      if (!this.swings) { if (inside && shuts) to = from; continue }
      for (const l of this.leaves) {
        // Seen from the hinge: how far off he is, at which angle, and how much of the round he takes up.
        const s = this.leaves.length > 1 ? l.side : 1, x = (l.x - px) * s, R = Math.max(1e-3, Math.hypot(x, z)); if (R > long + r * 0.8 || x < -r) continue; const at = Math.atan2(z, x), half = Math.asin(Math.min(1, r / R))
        if (shuts) { if (at < from * WIDE) to = Math.max(to, Math.min(from, (at + half) / WIDE)) }
        else if (at > from * WIDE && (at - half) / WIDE < to) {
          to = Math.max(from, (at - half) / WIDE); if (!e.mover.blown || pulls) continue
          // Along with the leaf, and out past its end.
          const c = Math.cos(at), i = Math.sin(at); _v.set(s * (0.6 * i - 0.8 * c), 0, -this.side * (0.6 * c + 0.8 * i)).multiplyScalar(SHOVE).applyQuaternion(this.quat); e.mover.blown.x += _v.x; e.mover.blown.z += _v.z
        }
      }
    } return to
  }
  /**
   * @internal The place on it for a hand of his, if there is anything to take hold of and this is the hand for it: of a door with two leaves each hand has its own, else it is the one that is nearer
   * to the latch. high: how far that is over the floor, out: and out of the middle of the leaf.
   */
  latch(by: Entity, hand?: Side): (Knob & { readonly high: number; readonly out: number }) | undefined {
    const L = LATCH[this.look]; if (!L) return; const p = this.own(_p.copy(by.pos).sub(this.pos)), face = p.z > 0 ? 1 : -1, two = this.leaves.length > 1, high = L[0] < 1 ? L[0] * this.tall : Math.min(L[0], this.tall * 0.55), W = two ? this.width / 2 : this.width
    // Who looks along -z has x on his right.
    const left = Math.cos(by.yaw - this.yaw) > 0 ? 1 : -1, leaf = two ? this.leaves.find((l) => l.side * left > 0 === (hand === undefined ? p.x * left < 0 : hand === 0))! : this.leaves[0], x = this.swings ? (leaf.side < 0 && two ? W - 0.13 : 0.13 - W) : two ? -leaf.side * (W - 0.13) : 0.13 - W / 2
    if (!two && hand !== undefined && (((leaf.x + x) * 1 - p.x) * left > 0 ? 0 : 1) !== hand) return; const key = `${this.leaves.indexOf(leaf)}${face}`; let k = this.latches.get(key); if (!k) { const at = new Matrix4().makeTranslation(x, high, face * L[1]); if (face < 0) at.multiply(ROUND); this.latches.set(key, k = Object.assign(new Latch(this, leaf, face, at), { high, out: L[1] })) } return k
  }
  /** @internal A place for a hand, so high over the floor, that pushes a leaf open while he goes through. Of two leaves each hand has its own; undefined: this hand has none. */
  palm(by: Entity, hand: Side, high: number): Knob | undefined {
    const p = this.own(_p.copy(by.pos).sub(this.pos)), left = Math.cos(by.yaw - this.yaw) > 0 ? 1 : -1, leaf = this.leaves.length > 1 ? this.leaves.find((l) => l.side * left > 0 === (hand === 0)) : this.leaves[0]
    return leaf && this.swings ? new Palm(this, leaf, p.z > 0 ? 1 : -1, by as Walker, hand, high) : undefined
  }
  /** @internal Where a leaf begins and ends along itself, its hinge first. */ _span(l: Leaf): [number, number] { return this.leaves.length > 1 ? [0, -l.side * this.width / 2] : [0, -this.width] }
  private readonly latches = new Map<string, Latch & { high: number; out: number }>()

  // ---- its way ----
  /** Looks who is there: those who come through push it, for those who only stand near it opens by itself. */
  private watch() {
    const r = this.look === 'wall' ? this.width * 0.5 + 0.35 + this.deep / 2 : Math.max(1.5, this.width * 0.5 + 1), soon = this.swing ? 0.6 : 0.4; let near: Walker | undefined, first = Infinity; this.comer = undefined
    for (const e of this.g.entities as Walker[]) {
      if (!e.mover || !e.alive || e.parent) continue; const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = dx * dx + dz * dz; if (d > 36 || Math.abs(e.pos.y - this.pos.y) > 1.6) continue; const due = this.due(e); if (due < first && (due < soon || d < r * r)) { first = due; this.comer = e }
      if (d < r * r && (!near || (near.brain as any)?.slow)) near = e
    }
    if (this.look === 'wall') { if (near?.is('player')) this.open(near); return } const who = this.comer ?? near; if (!who) { this.waits = 0; this.hand = undefined; return }
    if (this.locked) { if (near?.is('player')) this.open(near); return } if ((who.brain as any)?.slow && !this.want) { if (near) this.open(near); return }
    // A leaf on hinges waits for the hand of whoever comes. If he only stands there it opens by itself, as one that slides does at once.
    if (!this.swings || this.against(who)) this.open(who); else if (this.comer) this.waits = 0; else if ((this.waits += 0.05) > 0.24 || this.want) this.open(who)
  }
  /** @internal */ _move(dt: number) {
    if (this.auto && (this.g.clock.tick + this.id) % 3 === 0) this.watch()
    const c = this.comer, due = c?.alive ? this.due(c) : Infinity, against = !!c && this.against(c)
    // His hand sets out so that it is there when the leaf has to give way. A locked one it only tries.
    if (c && this.hand !== c && due - (AHEAD[0] - 0.05) / Math.max(1, Math.hypot(c.vel.x, c.vel.z)) < 0.17 && (this.auto || this.locked) && !against) { this.hand = c; if (this.t < 0.6) c.skills?.by?.offers('door', this) }
    if (this.auto && c && this.swings && due < Infinity && !against && !(c.brain as any)?.slow && this.needs(c) > 0) this.pushedBy(c)
    // One that somebody has just opened from afar, with a lever say, is not yet out of the way of who comes: he pushes it on.
    if (!this.auto && this.want && this.swings && this.k < 1 && !this.pusher) { const e = this.nearest(2.4); if (e && !this.against(e) && this.due(e) < 0.3 && this.needs(e) > this.t) this.pushedBy(e) }
    if (this.want && !this.stay && this.auto && (this.stayT -= dt) <= 0) { const w = this.g.physics.overlap([this.pos.x, this.pos.y + 1, this.pos.z], this.width * 0.55).some((e) => e !== this && (e as any).mover); if (w) this.stayT = 0.5; else this.close() }
    // By the clock; for who comes fast it hurries. Under a hand it goes as the hand does, and swings on as fast when that lets go.
    const was = this.was = this.t, by = this.pusher; this.pusher = undefined; let to = this.want, least = 1 / this.seconds
    if (by && this.swings) { const n = this.needs(by); if (n > this.t) { this.rate = Math.max(this.rate * 0.8, (n - this.t) / dt); this.t = n; this.k = clock(n) } to = this.k } else if (due < 0.6 && this.auto && (!this.swings || against)) least = Math.max(least, (0.85 - this.k) / Math.max(due - (against ? 0.2 : 0.05), 0.08))
    if (to !== this.k || this.k !== this.want && !by) { const fast = Math.max(least, Math.min(this.rate * 0.7, 9)), k = this.k; this.k = clamp(k + Math.sign(to - k) * dt * fast); if (to > k ? this.k > to : this.k < to) this.k = to; this.t = smooth(0, 1, this.k); if (Math.abs(this.want - this.k) < 1e-3) { this.t = this.k = this.want; if (this.swings) { this.bump = Math.min(1, this.rate / 9 + (this.want ? 0 : 0.25)); this.bumpT = 0.6; if (this.want && this.bump > 0.5) (this.g as any).sfx?.(this.data.surface === 'wood' ? 'impact_wood' : 'impact_metal', { at: this, volume: 0.5 * this.bump, pitch: 0.9 }) } } }
    // Whoever stands in its way stops it, and it knocks against him.
    if (this.t !== was) { const t = this.minds(was, this.t), met = t !== this.t; if (met) { if (!this.stops && !this.want && this.rate + least > 0.5) (this.g as any).sfx?.(this.data.surface === 'wood' ? 'impact_wood' : 'impact_metal', { at: this, volume: 0.25, pitch: 1.1 }); this.t = t; this.k = clock(t); this.rate = 0 } this.stops = met; if (met) this.stuck += dt } else this.stuck = 0
    const solid = !by && this.t < 0.45 && !this.held; for (const c of this.body!.colliders) if (c.isEnabled() !== solid) { c.setEnabled(solid); this.g.physics.dirty = true }
    if (this.t !== was) for (const l of this.leaves) if (l.hides) { l.hides.setEnabled(!solid); if (solid) continue; const m = this._leaf(l, false, _m); l.hides.setTranslation(_v.set(-l.side * this.width / this.leaves.length / 2, this.tall / 2, 0).applyMatrix4(m)); l.hides.setRotation(_q.setFromRotationMatrix(m)) }
    if (was !== this.t && (Math.floor(was * 6) !== Math.floor(this.t * 6) || this.t === this.want)) this.shade?.(this.t); if (this.shakeT > 0) this.shakeT -= dt; if (this.bumpT > 0) this.bumpT -= dt
  }
  /** @internal Where a leaf is: as it is drawn, or as the rules have it. */
  _leaf(l: Leaf, drawn: boolean, out: Matrix4): Matrix4 {
    const k = drawn ? this.drew : this.t, two = this.leaves.length > 1, shake = this.shakeT > 0 ? Math.sin(this.shakeT * 70) * 0.02 * this.shakeT / 0.35 : 0, b = this.bumpT > 0 ? this.bump * 0.13 * Math.sin((0.6 - this.bumpT) * 19) * (this.bumpT / 0.6) ** 2 * (this.want ? 1 : 0.4) : 0; _q.copy(this.quat); _p.set(l.x, 0, 0); _s.set(1, 1, 1)
    if (this.swings) _q.multiply(_o.setFromAxisAngle(UP, ((k * WIDE + Math.abs(b)) * this.side + shake) * (two ? -l.side : -1))); else if (SLIDES[this.look] === 'slide') _p.x += (two ? l.side * this.width / 2 : this.width) * k * 0.97 + shake; else if (this.look === 'shutter') { _p.y += this.tall * 0.96 * k + shake; _s.y = 1 - 0.96 * k } else _p.y -= this.tall * (this.look === 'bars' ? 0.985 : 1.01) * k + shake
    return out.compose(_p.applyQuaternion(this.quat).add(this.pos), _q, _s)
  }
  _place(alpha: number) {
    super._place(alpha); const k = lerp(this.was, this.t, alpha); if (k === this.drew && !this._moved && this.shakeT <= 0 && this.bumpT <= 0) return
    this.drew = k; for (const l of this.leaves) poolOf(this.g).move(l.slot, this._leaf(l, true, _m))
  }
  /** @internal */ _dispose() { for (const l of this.leaves) { poolOf(this.g).remove(l.slot); if (l.hides) this.g.physics.leave(l.hides) } this.leaves = [] }
}
const _o = new Quaternion()
/** How far a leaf is by the clock when it is so far open. */
const clock = (t: number) => { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (smooth(0, 1, m) < t) a = m; else b = m } return (a + b) / 2 }
/** One leaf. Swinging leaves have their hinge at the origin, others stand where they close. */
function leafParts(g: Game, surfaces: Surfaces, look: DoorLook, h: number, w: number, top: HoleTop, side: number, o: DoorOptions): Part[] {
  const swing = SLIDES[look] === 'swing', gap = look === 'wall' ? 0.002 : 0.012, out: Part[] = [], add = (geo: BufferGeometry, material: Material) => out.push({ lods: [geo], material, local: new Matrix4(), shadow: true })
  // Outline in doorway space: x from -w/2 to w/2. The leaf covers its half, or all of it.
  const x0 = (side ? (side < 0 ? -w / 2 : 0) : -w / 2) + gap, x1 = (side ? (side < 0 ? 0 : w / 2) : w / 2) - gap, hinge = side < 0 ? -w / 2 : w / 2, shift = swing ? -hinge : side ? -side * w / 2 : 0
  const c = curve({ s0: -w / 2, s1: w / 2, y0: 0, y1: h, top }), yAt = (x: number) => { for (let i = 0; i + 1 < c.length; i++) if (x >= c[i][0] - 1e-6 && x <= c[i + 1][0] + 1e-6) { const d = c[i + 1][0] - c[i][0]; return d < 1e-6 ? Math.max(c[i][1], c[i + 1][1]) : c[i][1] + (c[i + 1][1] - c[i][1]) * (x - c[i][0]) / d } return h }, xs = [x0, ...c.map((p) => p[0]).filter((x) => x > x0 + 0.01 && x < x1 - 0.01), x1]
  const slab = (S: Sheet, t: number, z = 0) => { for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], b = xs[i + 1], ya = yAt(a) - gap, yb = yAt(b) - gap; for (const s of [1, -1]) { const p: [number, number, number][] = [[a + shift, 0.015, z + s * t / 2], [b + shift, 0.015, z + s * t / 2], [b + shift, yb, z + s * t / 2], [a + shift, ya, z + s * t / 2]], uv: [number, number][] = [[a * s, 0], [b * s, 0], [b * s, yb], [a * s, ya]]; if (s < 0) p.reverse(), uv.reverse(); S.quad(p[0], p[1], p[2], p[3], [0, 0, s], uv.flat() as any) } const l = Math.hypot(b - a, yb - ya); S.quad([a + shift, ya, z + t / 2], [b + shift, yb, z + t / 2], [b + shift, yb, z - t / 2], [a + shift, ya, z - t / 2], [-(yb - ya) / l, (b - a) / l, 0], [a, 0, b, 0, b, t, a, t]) } for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1, y = yAt(x) - gap, z0 = z - s * t / 2, z1 = z + s * t / 2; S.quad([x + shift, 0.015, z1], [x + shift, 0.015, z0], [x + shift, y, z0], [x + shift, y, z1], [s, 0, 0], [0, 0, t, 0, t, y, 0, y]) } }
  const mid = (x0 + x1) / 2 + shift, free = side > 0 ? x0 + 0.13 : side < 0 ? x1 - 0.13 : x0 + 0.13, W = x1 - x0, low = Math.min(yAt(x0), yAt(x1)), lock = o.lock ? keyColor(o.lock) : '', rng = 3
  const m = new Shaper(rng), sculpt = () => { const root = finishSculpt(m, { shade: 0.7, fade: 0.1, seed: 2 }, 8); out.push(...partsOf(root)) }
  const badge = (y: number, z: number) => { if (!lock) return; m.paint('#2b2723', 'metal'); for (const s of [-1, 1]) m.box(0.2, 0.26, 0.03, 0.012).at(free + shift, y, s * z); m.paint(lock, 'glow'); for (const s of [-1, 1]) { m.cylinder(0.055, 0.02, { bevel: 0.004 }).turn(Math.PI / 2, 0, 0).at(free + shift, y + 0.04, s * (z + 0.02)); m.box(0.03, 0.1, 0.02, 0.004).at(free + shift, y - 0.04, s * (z + 0.02)) } }
  if (look === 'wall') {
    // Looks like the wall it is in, but for a crack or two.
    const W2 = o.wall ?? { s: { map: 'concrete_worn' }, thick: 0.4 }, S = new Sheet(surfaces.tile(W2.s)); slab(S, W2.thick + 0.004); add(S.geometry(), surfaces.get(W2.s)); const C = new Sheet(1), dark = surfaces.get({ tint: '#15130f', rough: 1 }), cr = [[-0.34, 0.5], [-0.2, 0.72], [-0.24, 0.9], [-0.08, 1.08], [-0.12, 1.3], [0.05, 1.46], [0.02, 1.7], [0.16, 1.86], [0.14, 2.08], [0.27, 2.3]], b2 = [[0.05, 1.46], [0.2, 1.52], [0.31, 1.68], [0.47, 1.74]], b3 = [[-0.08, 1.08], [-0.26, 1.2], [-0.33, 1.38]]
    for (const z of [-1, 1]) for (const l of [cr, b2, b3]) for (let i = 0; i + 1 < l.length; i++) { const [x0, y0] = l[i], [x1, y1] = l[i + 1], t = 0.008 + 0.005 * Math.sin(i * 2.1 + 1), d = z * (W2.thick / 2 + 0.006), k = h / 2.6, q: [number, number, number][] = [[x0 - t, y0 * k, d], [x0 + t, y0 * k, d], [x1 + t * 0.7, y1 * k, d], [x1 - t * 0.7, y1 * k, d]]; if (z < 0) q.reverse(); C.quad(q[0], q[1], q[2], q[3], [0, 0, z], [0, 0, 1, 0, 1, 1, 0, 1]) } add(C.geometry(), dark)
    if (W2.foot) { const F = new Sheet(surfaces.tile(W2.foot.s)); F.add(boxGeometry(w - 0.004, W2.foot.h, W2.thick + W2.foot.out * 2, 0.02, surfaces.tile(W2.foot.s)), new Matrix4().makeTranslation(0, W2.foot.h / 2 + 0.004, 0)); add(F.geometry(), surfaces.get(W2.foot.s)) }
  } else if (look === 'wood' || look === 'planks' || look === 'stone') {
    const S = new Sheet(look === 'stone' ? 2.6 : 1.7); slab(S, look === 'stone' ? 0.3 : 0.075); add(S.geometry(), surfaces.get(look === 'stone' ? { map: 'concrete_worn', tint: o.color ?? '#a8a49a', tone: 0.4 } : { map: look === 'wood' ? 'planks_nailed' : 'planks_dark', tint: o.color ?? (look === 'wood' ? '#a88a6c' : '#c0a184') }))
    if (look === 'stone') { m.paint('#8f8b80', 'stone'); m.ring(Math.min(W, h) * 0.26, 0.035).turn(Math.PI / 2, 0, 0).at(mid, h * 0.52, 0.15); m.ring(Math.min(W, h) * 0.26, 0.035).turn(Math.PI / 2, 0, 0).at(mid, h * 0.52, -0.15) }
    else { m.paint('#3b3a3d', 'metal'); for (const y of [0.32, low * 0.52, low - 0.18]) for (const s of [-1, 1]) { m.box(W * 0.94, 0.085, 0.014, 0.004).at(mid, y, s * 0.044); for (let i = 0; i < 4; i++) m.ball(0.017, 8).at(mid - W * 0.38 + i * W * 0.25, y, s * 0.052) } for (const s of [-1, 1]) { m.ring(0.075, 0.011).turn(Math.PI / 2, 0, 0).at(free + shift, h * 0.4, s * 0.062); m.box(0.07, 0.07, 0.03, 0.008).at(free + shift, h * 0.4 + 0.08, s * 0.05) } }
    badge(h * 0.4 + 0.02, look === 'stone' ? 0.16 : 0.055); sculpt()
  } else if (look === 'barn') {
    // Painted boards in a white frame with a cross, on long hinges.
    const S = new Sheet(1.5); slab(S, 0.05); add(S.geometry(), surfaces.get({ map: 'planks_dark', plain: true, tint: o.color ?? '#9c4030', tone: 0.2, grime: 0.35 })); const b = Math.min(0.15, W * 0.15), y0 = 0.06, y1 = low - 0.05, H2 = y1 - y0, half = W - b, up = H2 * 0.5 - b, a = Math.atan2(up, half - b), bar = Math.hypot(up, half - b)
    for (const s of [-1, 1]) { const z = s * 0.034; m.paint('#e9e3d3', 'wood'); for (const y of [y0 + b / 2, y0 + H2 * 0.5, y1 - b / 2]) m.box(W - 0.02, b, 0.022, 0.004).at(mid, y, z); for (const x of [-1, 1]) m.box(b, H2, 0.023, 0.004).at(mid + x * (W - b - 0.02) / 2, y0 + H2 / 2, z); for (const [k, c] of [[1, 0.25], [-1, 0.25], [1, 0.75], [-1, 0.75]]) m.box(bar, b * 0.8, 0.018, 0.003).turn(0, 0, k * a).at(mid, y0 + H2 * c + (c < 0.5 ? b / 4 : -b / 4), z); m.paint('#3b3a3d', 'metal'); for (const y of [y0 + b / 2, y1 - b / 2]) m.box(W * 0.6, 0.05, 0.01, 0.003).at((swing ? 0 : x0) + Math.sign(mid) * W * 0.31, y, s * 0.049); m.pipe([[free + shift, h * 0.4, s * 0.045], [free + shift, h * 0.4, s * 0.09], [free + shift, h * 0.4 + 0.18, s * 0.09], [free + shift, h * 0.4 + 0.18, s * 0.045]], 0.011, 0.03) }
    badge(h * 0.4 + 0.09, 0.06); sculpt()
  } else if (look === 'rusty' || look === 'blast' || look === 'manor') {
    // Paint that flakes off steel, or dark panels: a scanned surface on the leaf, and what a hand would find on it.
    const old = look === 'manor', S = new Sheet(old ? 1.6 : 1.5), t = look === 'blast' ? 0.1 : 0.05, hand = free + shift, in_ = hand > mid ? -1 : 1, young = (s: Surf) => surfaces.get(o.fresh ? surfaces.fresh(s) : s), s0 = young(old ? { map: 'wood_dark', tint: o.color ?? '#6d472f', rough: 0.5 } : { map: look === 'blast' ? 'steel_grey_rusted' : 'steel_white_chipped', tint: o.color ?? '#aab5a3', tile: 1.5, plate: [9, 9] }), put = (w2: number, h2: number, d2: number, x: number, y: number, z: number, bevel = 0.008) => S.add(boxGeometry(w2, h2, d2, bevel, 1.5), new Matrix4().makeTranslation(x, y, z)), win = look === 'rusty', wy = h * 0.7, gw = 0.32, bare = old ? s0 : young({ map: 'steel_dark_worn', tint: '#9a9b95', tile: 0.8, plate: [9, 9] }), B = new Sheet(0.8), plate2 = (w2: number, h2: number, d2: number, x: number, y: number, z: number, bevel = 0.004) => B.add(boxGeometry(w2, h2, d2, bevel, 0.8), new Matrix4().makeTranslation(x, y, z))
    if (!win) slab(S, t); else { put(W, wy - 0.28, t, mid, (wy - 0.28) / 2, 0); put(W, h - wy - 0.28, t, mid, (h + wy + 0.28) / 2, 0); for (const s of [-1, 1]) put(W * (0.5 - gw / 2), 0.56, t, mid + s * W * (0.25 + gw / 4), wy, 0, 0); const G = new Sheet(1), a = mid - W * gw / 2, b = mid + W * gw / 2; G.quad([a, wy - 0.28, 0], [b, wy - 0.28, 0], [b, wy + 0.28, 0], [a, wy + 0.28, 0], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1]); add(G.geometry(), surfaces.get({ tint: '#59625c', rough: 0.22, opacity: 0.42, both: true })) }
    for (const s of [-1, 1]) if (old) { for (const [y, ph] of [[h * 0.22, h * 0.24], [h * 0.68, h * 0.46]]) for (const k of [-1, 1]) { put(W * 0.36, ph, 0.012, mid + k * W * 0.21, y, s * (t / 2 + 0.003), 0.005); put(W * 0.27, ph - W * 0.09, 0.02, mid + k * W * 0.21, y, s * (t / 2 + 0.006), 0.009) } } else if (look === 'blast') { for (const y of [0.25, h * 0.5, h - 0.28]) put(W * 0.94, 0.09, 0.05, mid, y, s * 0.07); for (const x of [-0.4, 0.4]) put(0.08, h * 0.86, 0.04, mid + x * W, h / 2, s * 0.065) } else { // a pressed field below, bare steel where feet and hands push, and a steel frame round the glass
        put(W * 0.8, h * 0.24, 0.012, mid, h * 0.31, s * (t / 2 + 0.003), 0.006); plate2(W * 0.94, 0.26, 0.005, mid, 0.155, s * (t / 2 + 0.003)); plate2(0.12, 0.34, 0.005, hand + in_ * 0.02, 1.12, s * (t / 2 + 0.003)); for (const [a, b, c2, e] of [[W * gw + 0.09, 0.045, 0, 0.3], [W * gw + 0.09, 0.045, 0, -0.3], [0.045, 0.64, W * gw / 2 + 0.022, 0], [0.045, 0.64, -W * gw / 2 - 0.022, 0]]) plate2(a, b, 0.02, mid + c2, h * 0.7 + e, s * (t / 2 + 0.008)) }
    add(S.geometry(), s0); if (!old) { if (look === 'blast') for (const s of [-1, 1]) { plate2(W * 0.5, 0.02, 0.03, mid, h * 0.55 - 0.24, s * 0.07); plate2(0.3, 0.3, 0.03, mid, h * 0.55, s * 0.06, 0.01) } add(B.geometry(), bare) } m.paint(old ? '#8a6a34' : '#6d6a62', 'metal')
    for (const s of [-1, 1]) { if (look === 'blast') { m.ring(0.17, 0.016).turn(Math.PI / 2, 0, 0).at(mid, h * 0.55, s * 0.17); for (let i = 0; i < 2; i++) m.box(0.34, 0.022, 0.022, 0.004).turn(0, 0, i * 1.571).at(mid, h * 0.55, s * 0.17); m.cylinder(0.03, 0.12).turn(Math.PI / 2, 0, 0).at(mid, h * 0.55, s * 0.12); for (const y of [0.35, h - 0.4]) m.box(0.26, 0.05, 0.04, 0.008).at(hand + in_ * 0.06, y, s * 0.075) } else if (old) { m.box(0.05, 0.2, 0.008, 0.003).at(hand, 1.04, s * 0.029); m.ball(0.032).at(hand, 1.08, s * 0.075); m.cylinder(0.01, 0.05).turn(Math.PI / 2, 0, 0).at(hand, 1.08, s * 0.045); m.paint('#120d08'); m.box(0.01, 0.03, 0.004, 0).at(hand, 0.98, s * 0.034); m.paint('#8a6a34', 'metal') } else { m.box(0.06, 0.2, 0.01, 0.003).at(hand, 1.05, s * 0.032); m.box(0.14, 0.022, 0.02, 0.006).at(hand + in_ * 0.05, 1.08, s * 0.075); m.cylinder(0.011, 0.05).turn(Math.PI / 2, 0, 0).at(hand, 1.08, s * 0.05); m.paint('#5b554c', 'metal'); for (const [x, y] of [[-0.43, 0.06], [0.43, 0.06], [-0.43, 0.25], [0.43, 0.25], [0, 0.25], [0, 0.06]]) m.ball(0.007, 6).at(mid + x * W, y, s * (t / 2 + 0.006)); for (const k of [-1, 1]) for (const v of [-0.3, 0, 0.3]) m.ball(0.007, 6).at(mid + k * (W * gw / 2 + 0.022), h * 0.7 + v, s * (t / 2 + 0.019)); m.paint('#6d6a62', 'metal') } }
    for (const y of [0.3, h * 0.5, h - 0.3]) m.cylinder(0.016, 0.12).at(swing ? 0 : x0, y, 0)
    if (look === 'rusty') { m.paint('#5a635c'); for (const s of [-1, 1]) { if (s > 0) continue; const nx = Math.round(W * gw / 0.028), ny = 20; for (let i = 1; i < nx; i++) m.box(0.0016, 0.56, 0.0016, 0).at(mid - W * gw / 2 + i * W * gw / nx, h * 0.7, 0); for (let i = 1; i < ny; i++) m.box(W * gw, 0.0016, 0.0016, 0).at(mid, h * 0.7 - 0.28 + i * 0.028, 0) } m.paint('#3f4240', 'paint'); m.box(0.24, 0.05, 0.045, 0.006).at(Math.sign(mid) * 0.2, h - 0.09, t / 2 + 0.024) }
    badge(1.3, t / 2 + 0.012); sculpt()
  } else if (look === 'bars') {
    m.paint('#4a4b50', 'metal'); const n = Math.max(3, Math.round(W / 0.17)); for (let i = 0; i <= n; i++) { const x = x0 + W * i / n; m.cylinder(0.022, yAt(x) - 0.12, { sides: 8, bevel: 0.004 }).at(x + shift, (yAt(x) - 0.12) / 2 + 0.1, 0); m.cone(0.024, 0.1, 8).turn(Math.PI, 0, 0).at(x + shift, 0.05, 0) } for (const y of [0.45, h * 0.42, h * 0.7]) m.box(W, 0.06, 0.03, 0.006).at(mid, y, 0); badge(h * 0.42, 0.035); sculpt()
  } else if (look === 'scifi' || look === 'scifi_white') {
    const name = look === 'scifi' ? (g.assets.has('model', 'door_scifi_metal') ? 'door_scifi_metal' : 'door_scifi_dark') : 'door_scifi_white'
    if (g.assets.has('model', name)) { const root = g.assets.model(name).root, b = new Box3().setFromObject(root), fit = new Matrix4().makeTranslation(mid, 0, 0).multiply(new Matrix4().makeScale(W / (b.max.x - b.min.x) * (side > 0 ? -1 : 1), h / b.max.y, 1)).multiply(new Matrix4().makeTranslation(-(b.min.x + b.max.x) / 2, 0, 0)); for (const p of partsOf(root)) out.push({ ...p, lods: [plain(p.lods[0], new Matrix4().multiplyMatrices(fit, p.local))], local: new Matrix4() }) }
    else { m.paint(look === 'scifi' ? '#4b535d' : '#dfe4e8', 'paint'); m.box(W, h, 0.09, 0.015).at(mid, h / 2, 0) }
    m.paint(lock || '#5fe0ff', 'neon'); for (const s of [-1, 1]) m.box(0.035, h * 0.24, 0.012, 0.003).at((side > 0 ? x0 + 0.05 : x1 - 0.05) + shift, h * 0.45, s * 0.075); badge(h * 0.42, 0.08); sculpt()
  } else if (look === 'glass') {
    m.paint('#9aa3ab', 'metal'); for (const s of [x0 + 0.03, x1 - 0.03]) m.box(0.06, h - 0.02, 0.05, 0.006).at(s + shift, h / 2, 0); for (const y of [0.06, h - 0.05]) m.box(W, 0.1, 0.05, 0.006).at(mid, y, 0); m.paint('#4fa8c0', 'gloss'); m.box(W - 0.12, 0.05, 0.03, 0.004).at(mid, 1.1, 0); badge(h * 0.45, 0.03); sculpt()
    const S = new Sheet(1); S.quad([x0 + shift + 0.05, 0.1, 0], [x1 + shift - 0.05, 0.1, 0], [x1 + shift - 0.05, h - 0.1, 0], [x0 + shift + 0.05, h - 0.1, 0], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1]); const glass = surfaces.get({ tint: '#a8d8e4', rough: 0.05, opacity: 0.22, both: true }); add(S.geometry(), glass)
  } else {
    const steel = look === 'steel' || look === 'shutter', tint = o.color ?? (steel ? '#7f8a94' : look === 'office' ? '#b98f62' : '#e8e4da'); m.paint(tint, steel ? 'paint' : undefined); m.box(W, h - 0.03, 0.05, 0.006).at(mid, h / 2, 0); const dark = new Color(toColor(tint)).multiplyScalar(0.8)
    if (look === 'panel') { m.paint(dark); for (const s of [-1, 1]) for (const [y, ph] of [[h * 0.26, h * 0.34], [h * 0.68, h * 0.4]]) for (const k of W > 0.7 ? [-1, 1] : [0]) { m.box(k ? W * 0.34 : W * 0.7, ph, 0.012, 0.006).at(mid + k * W * 0.215, y, s * 0.024) } }
    if (look === 'office') { m.paint('#cfe6ee', 'glow'); for (const s of [-1, 1]) m.box(0.13, h * 0.42, 0.006, 0).at(free + shift + (free + shift > mid ? -0.12 : 0.12), h * 0.64, s * 0.027); m.paint('#8f989f', 'metal'); for (const s of [-1, 1]) m.box(W * 0.9, 0.16, 0.006, 0).at(mid, 0.12, s * 0.027) }
    if (look === 'steel') { m.paint(dark, 'paint'); for (const s of [-1, 1]) { m.box(W * 0.8, h * 0.34, 0.02, 0.008).at(mid, h * 0.28, s * 0.025); m.box(W * 0.8, h * 0.34, 0.02, 0.008).at(mid, h * 0.7, s * 0.025) } m.paint('#e2b32c'); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) m.plate([[0, 0], [0.09, 0], [0.18, 0.12], [0.09, 0.12]], 0.006, 0).at(mid - W * 0.42 + i * W * 0.14, h * 0.47, s * 0.03) }
    if (look === 'shutter') { m.paint(dark, 'paint'); const n = Math.round(h / 0.16); for (let i = 0; i < n; i++) for (const s of [-1, 1]) m.box(W, 0.05, 0.03, 0.012).at(mid, 0.1 + i * (h - 0.1) / n, s * 0.03) }
    if (look !== 'shutter') { m.paint('chrome'); for (const s of [-1, 1]) { m.cylinder(0.026, 0.02).turn(Math.PI / 2, 0, 0).at(free + shift - (side > 0 ? 0.05 : side < 0 ? -0.05 : 0.05), 1.02, s * 0.035); m.box(0.13, 0.022, 0.022, 0.008).at(free + shift + (free + shift > mid ? -0.02 : 0.02), 1.02, s * 0.065) } }
    badge(1.2, 0.03); sculpt()
  }
  return out
}
