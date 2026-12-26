// Weapons of vehicles: guns, missiles that lock on, bombs. The rules run in the step; what is seen and heard hangs on events.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { check, fail, pickNamed } from '../../core/errors'
import { clamp, type Tint } from '../../core/math'
import { Vehicle } from '../vehicle'
import { t } from '../../ui/lines'

export type ArmsKind = 'pulse' | 'cannon' | 'beam' | 'rocket' | 'missile' | 'bomb'
export interface ArmsOptions {
  /** Sets every number and the look to start from. Default 'pulse'. */
  kind?: ArmsKind
  /** Shown on the display. */
  name?: string
  /** Per shot. */
  damage?: number
  /** Shots per second. */
  rate?: number
  /** Metres per second. 0 hits at once, like a beam. */
  speed?: number
  /** Metres it reaches. */
  range?: number
  /** Radians of scatter. */
  spread?: number
  /** Explodes with this radius. */
  blast?: number
  /** Rounds it holds. Infinity for no limit. */
  ammo?: number
  /** Seconds until one spent round is back. 0: only what you give it. */
  refill?: number
  /** Share of overheating per shot; at 1 it has to cool down. 0 never gets hot. */
  heat?: number
  /** Seconds the trigger is held before it fires. */
  charge?: number
  /** Seconds to lock on to a target. 0 does not lock. */
  lock?: number
  /** How sharply it follows its target, in radians per second. */
  homing?: number
  /** Helps a player whose nose points this many radians past the lead mark. Default 0.045. */
  assist?: number
  /** Where shots leave, as [x, y, z] from the middle of the hull; they take turns. Default suits the hull. */
  barrels?: [number, number, number][]
  color?: Tint
  /** Library model that flies. */
  model?: string
  /** Half its thickness in metres. */
  r?: number
  sfx?: string
  /** Runs for everything it hits. */
  hit?: (target: any, point: Vector3) => void
}
type Full = Required<Omit<ArmsOptions, 'model' | 'hit' | 'barrels' | 'name'>> & ArmsOptions
const ARMS: Record<ArmsKind, Omit<Full, 'kind'>> = {
  pulse: { name: t`Pulse` /* a weapon of a ship or a plane, max 12 */, damage: 9, rate: 7, speed: 460, range: 480, spread: 0.003, blast: 0, ammo: Infinity, refill: 0, heat: 0, charge: 0, lock: 0, homing: 0, assist: 0.05, color: '#4fd0ff', r: 0.13, sfx: 'laser' },
  cannon: { name: t`Cannon` /* a weapon of a ship or a plane, max 12 */, damage: 5, rate: 15, speed: 560, range: 440, spread: 0.007, blast: 0, ammo: Infinity, refill: 0, heat: 0.019, charge: 0, lock: 0, homing: 0, assist: 0.05, color: '#ffc26a', r: 0.07, sfx: 'smg' },
  beam: { name: t`Beam` /* a weapon of a ship or a plane, max 12 */, damage: 45, rate: 0.8, speed: 0, range: 900, spread: 0, blast: 0, ammo: Infinity, refill: 0, heat: 0, charge: 0.6, lock: 0, homing: 0, assist: 0.03, color: '#c58bff', r: 0.3, sfx: 'laser_big' },
  rocket: { name: t`Rockets` /* a weapon of a ship or a plane, max 12 */, damage: 34, rate: 3, speed: 210, range: 500, spread: 0.012, blast: 9, ammo: 16, refill: 3, heat: 0, charge: 0, lock: 0, homing: 0, assist: 0.05, color: '#ffa04a', r: 0.2, sfx: 'rocket' },
  missile: { name: t`Missiles` /* a weapon of a ship or a plane, max 12 */, damage: 55, rate: 2.5, speed: 150, range: 650, spread: 0, blast: 7, ammo: 4, refill: 7, heat: 0, charge: 0, lock: 1, homing: 1.9, assist: 0, color: '#ffb070', r: 0.2, sfx: 'rocket' },
  bomb: { name: t`Bombs` /* a weapon of a ship or a plane, max 12 */, damage: 120, rate: 1.5, speed: 1, range: 900, spread: 0, blast: 16, ammo: 4, refill: 9, heat: 0, charge: 0, lock: 0, homing: 0, assist: 0, color: '#ff8a3a', r: 0.35, sfx: 'whoosh' },
}
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), UP = new Vector3(0, 1, 0)

/** One weapon of a vehicle. */
export class Arms {
  readonly o: Full; readonly name: string
  /** Rounds left. */ loaded: number
  /** 0 cool, 1 overheated. */ hot = 0
  /** Too hot to fire. */ jammed = false
  /** How far the trigger has charged it, 0..1. */ charged = 0
  private cool = 0; private back = 0; private turn = 0; private held = false; private quiet = 9
  constructor(readonly v: Vehicle, o: ArmsOptions) { const kind = o.kind ?? 'pulse'; this.o = { ...pickNamed(ARMS, kind, 'weapon', `${v.label}.arm()`), ...o, kind } as Full; if (!(this.o.rate > 0)) fail(`${v.label}.arm: rate is ${this.o.rate}.`, 'It counts shots per second, so it must be above 0.'); this.loaded = this.o.ammo; this.name = this.o.name! }
  /** Follows a target it has locked on to. */ get seeks() { return this.o.homing > 0 }
  /** Could it fire now? */ get ready() { return this.cool <= 0 && !this.jammed && this.loaded >= 1 && this.v.alive }
  /** Where the next shot leaves. */
  private mouth(out: Vector3) {
    const v = this.v, h = v.half, k = this.o.kind, own = this.o.barrels, n = this.turn, side = n % 2 ? -1 : 1
    if (own?.length) out.fromArray(own[n % own.length]); else if (k === 'bomb') out.set(0, -h.y - 0.5, 0); else if (k === 'beam') out.set(0, 0, h.z + 0.4); else if (k === 'missile' || k === 'rocket') out.set(side * h.x * 0.45, -h.y * 0.45, h.z * 0.2); else out.set(side * h.x * (v.kind === 'plane' ? 0.32 : 0.78), -h.y * 0.12, h.z * 0.5)
    return out.add(v.mid).applyQuaternion(v.quat).add(v.pos)
  }
  /** Fires if it can: at a target (guns lead it, missiles follow it), or the way the nose points. dir sets another way. */
  fire(at?: Entity, dir?: Vector3): boolean {
    const { o, v } = this, g = v.g; if (!this.ready || v.held) return false
    if (o.charge > 0) { this.held = true; if (this.charged < 1) return false; this.charged = 0 }
    this.cool = Math.max(this.cool, -1 / 60) + 1 / o.rate; if (isFinite(o.ammo)) this.loaded--; if (o.heat) { this.hot += o.heat; this.quiet = 0; if (this.hot >= 1) { this.hot = 1; this.jammed = true; v.emit('overheat', this) } }
    const from = this.mouth(new Vector3()), way = dir ? _d.copy(dir) : o.kind === 'bomb' ? _d.set(0, -1, 0).applyQuaternion(v.quat) : v.bore(this, from, new Vector3()); this.turn++; if (o.spread) way.add(_a.set(g.rng.bell(), g.rng.bell(), g.rng.bell()).multiplyScalar(o.spread)); way.normalize()
    // Shots carry the speed of whoever fires them, so that one never catches up with one's own.
    const own = Math.max(0, v.vel.dot(way)), speed = o.kind === 'bomb' ? Math.max(1, v.vel.length()) : o.speed ? o.speed + own * 0.8 : 0
    const s = g.shoot({ from: v, pos: from, dir: o.kind === 'bomb' ? _a.copy(v.vel).addScaledVector(way, 3) : way, speed, range: o.range, damage: o.damage, r: o.r, push: 0, blast: o.blast || undefined, color: o.color, life: speed ? o.range / Math.max(speed, o.kind === 'bomb' ? 40 : 1) + (o.kind === 'bomb' ? 12 : 0) : undefined, sfx: false, model: o.model, gravity: o.kind === 'bomb' ? 0.9 : 0, homing: this.seeks && at ? o.homing : undefined, at: this.seeks ? at : undefined, trail: speed ? this.seeks || o.kind === 'rocket' ? false : undefined : false, kind: o.kind, hit: o.hit, length: this.seeks || o.kind === 'rocket' ? 1.6 : o.kind === 'cannon' ? 9 : 7 })
    if (s && o.kind === 'bomb') s.vel.copy(v.vel).addScaledVector(way, 3)
    if (s && this.seeks) { s.addTag('missile'); if (at instanceof Vehicle) { at._hunted.push(s); at.emit('missile', { from: v, shot: s }) } s.update = (dt) => { const top = o.speed * 1.45, n = s.vel.length(); if (n < top) s.vel.multiplyScalar(Math.min(top, n + o.speed * 0.8 * dt) / n); if (at instanceof Vehicle && at.rolling > 0.2 && s.pos.distanceTo(at.pos) < 130) (s.o as any).homing = 0 } }
    v.emit('fire', { arms: this, from, dir: way.clone(), shot: s, speed }); return true
  }
  /** Adds rounds. */ give(n: number) { this.loaded = Math.min(this.o.ammo, this.loaded + n) }
  /** @internal */ tick(dt: number) {
    const o = this.o; this.cool -= dt; this.quiet += dt; if (this.hot > 0 && (this.jammed || this.quiet > 0.3)) { this.hot = Math.max(0, this.hot - dt * (this.jammed ? 0.45 : 0.5)); if (this.jammed && this.hot <= 0.25) this.jammed = false }
    if (o.charge) { this.charged = this.held ? Math.min(1, this.charged + dt / o.charge) : Math.max(0, this.charged - dt * 2); this.held = false }
    if (o.refill && this.loaded < o.ammo) { this.back += dt; if (this.back >= o.refill) { this.back = 0; this.loaded++ } } else this.back = 0
  }
}

/** Is b somebody a would shoot at? */
export const hostile = (a: Entity, b: Entity) => b !== a && b.alive && b.maxHp > 0 && !b.parent && !b.is('nolock') && !(a.team && a.team === b.team) && !(a.is('player') && b.is('player') && !a.team) && !(!a.team && !b.team && !a.is('player') && !b.is('player')) && (b as any).hull !== a
/** The middle of anything. */
export function middle(e: Entity, out: Vector3) { return e instanceof Vehicle ? out.copy(e.mid).applyQuaternion(e.quat).add(e.pos) : out.copy(e.pos).setY(e.pos.y + (e._struck ? 0 : ((e as any).height ?? 1) * 0.5)) }
/** Radius a thing seems to have. */
export const sizeOf = (e: Entity): number => e instanceof Vehicle ? Math.max(e.half.x, e.half.y, e.half.z) : (e as any).r ?? (e as any).radius ?? 1

/** The way its guns can point to meet a direction: along the nose, but those of a helicopter hang on a mount that tilts. */
export function gunWay(v: Vehicle, to: Vector3, out: Vector3) { out.set(0, 0, 1).applyQuaternion(v.quat); if (v.kind !== 'heli') return out; const y = clamp(to.y, -0.8, 0.35), k = Math.sqrt(1 - y * y) / (Math.hypot(out.x, out.z) || 1); return out.set(out.x * k, y, out.z * k) }

declare module '../vehicle' {
  interface VehicleOptions {
    /** Weapons it carries: 'pulse', { kind: 'cannon', damage: 8 }, or a list. The same as v.arm(). */
    arms?: ArmsKind | ArmsOptions | (ArmsKind | ArmsOptions)[]
    /** Fires its guns by itself when the nose is on a target. Default 'touch': for players on a touch screen. */
    autofire?: boolean | 'touch'
    /** The display of an armed craft: brackets, lead mark, arrows, radar, gauges. Default true. */
    hud?: boolean
  }
  interface Vehicle {
    /** Its weapons, and the gun in use. Missiles have a button of their own when the game has the missile action. */ arms: Arms[]; gun?: Arms
    /** Whom it means: brackets, lead mark, missiles. Chosen by the nose, changed by the target action, or set by you. */ target?: Entity
    /** How far missiles have locked on to the target, 0..1. */ lock: number
    /** Gives it a weapon: v.arm('pulse'), v.arm({ kind: 'missile', ammo: 6 }). A player's fire, missile and next actions then work by themselves; code calls v.fire(). */
    arm(o?: ArmsKind | ArmsOptions): Arms
    /** Fires the gun in use, or the weapon you name: v.fire('missile', target). */ fire(arms?: Arms | ArmsKind, at?: Entity): boolean
    /** Where to aim so that a shot of that speed meets a moving thing. */ leadOf(e: Entity, speed?: number, out?: Vector3): Vector3
    /** Radians between its nose and a place. */ off(at: Vector3): number
    /** @internal the way a shot goes: helped on to the lead mark when the nose nearly points there */ bore(a: Arms, from: Vector3, out: Vector3): Vector3
    /** @internal missiles after it */ _hunted: Entity[]; _pick: number; _sure?: boolean
  }
}
const P = Vehicle.prototype
P.arm = function (this: Vehicle, o: ArmsKind | ArmsOptions = 'pulse') {
  const x = check(typeof o === 'string' ? { kind: o } : o, 'ArmsOptions', `${this.label}.arm`), a = new Arms(this, x); this.arms.push(a); if (!this.gun || this.gun.seeks && !a.seeks) this.gun = a; if (!this.maxHp) this.hp = this.maxHp = 100
  if (this.kind === 'plane' && !this._asked.steerBy && this.steerBy === 'stick' && this.g.inputs.usesLook) { this.steerBy = 'look'; this.aimYaw = this.yaw; if (this.player) this.view(this._asked.camera || undefined) }
  if (this.kind === 'ship' && this._asked.cruise === undefined && this.player) this.cruise = 0.6; this.emit('armed', a); return a
}
P.fire = function (this: Vehicle, w: Arms | ArmsKind | undefined = this.gun, at = this.lock >= 1 ? this.target : undefined) { const a = typeof w === 'string' ? this.arms.find((x) => x.o.kind === w) : w; return a ? a.fire(at) : typeof w === 'string' && this.arms.length ? fail(`${this.label}.fire('${w}'): it does not carry that.`, `It has: ${this.arms.map((x) => x.o.kind).join(', ')}. Add one: ${this.label}.arm('${w}').`) : fail(`${this.label}.fire(): it has no weapon.`, `Give it one: ${this.label}.arm('pulse').`) }
P.leadOf = function (this: Vehicle, e: Entity, speed = this.gun?.o.speed ?? 0, out = new Vector3()) {
  middle(e, out); if (!speed) return out; const own = Math.max(0, this.vel.length()) * 0.8, s = speed + own; _a.copy(this.mid).applyQuaternion(this.quat).add(this.pos); let t = out.distanceTo(_a) / s; for (let i = 0; i < 2; i++) t = _b.copy(out).addScaledVector(e.vel, t).distanceTo(_a) / s; return out.addScaledVector(e.vel, t)
}
P.off = function (this: Vehicle, at: Vector3) { _a.copy(this.mid).applyQuaternion(this.quat).add(this.pos).sub(at).negate().normalize(); return Math.acos(clamp(_a.dot(gunWay(this, _a, _b)), -1, 1)) }
P.bore = function (this: Vehicle, a: Arms, from: Vector3, out: Vector3) {
  const p = this.player, nose = _b.set(0, 0, 1).applyQuaternion(this.quat), T = this.target; out.copy(nose)
  // A pilot aims with the middle of the picture, which lies a little above the craft.
  if (p && this.steerBy === 'look' && !this.lookBack) { const c = Math.cos(this.aimPitch); _d.set(Math.sin(this.aimYaw) * c, -Math.sin(this.aimPitch), Math.cos(this.aimYaw) * c); if (_d.dot(nose) > 0.985) { const far = T ? T.pos.distanceTo(this.pos) : 320, up = 0.6 + this.half.y * 3.2; out.copy(this.mid).applyQuaternion(this.quat).add(this.pos).addScaledVector(_a.copy(UP).addScaledVector(_d, -_d.y).normalize(), up).addScaledVector(_d, Math.max(60, far)).sub(from).normalize() } }
  if (p && T?.alive && a.o.assist > 0) { const L = this.leadOf(T, a.o.speed, new Vector3()), room = a.o.assist * (p.device === 'keyboard' ? 1 : 1.7) + Math.min(0.06, sizeOf(T) * 0.5 / Math.max(1, L.distanceTo(from))); if (L.distanceTo(from) < a.o.range * 1.15) { L.sub(from).normalize(); if (this.kind === 'heli') gunWay(this, L, out); if (Math.acos(clamp(L.dot(out), -1, 1)) < room) out.copy(L) } }
  return out
}

/** What every armed vehicle does on a step: cooling, choosing, locking, and a player's buttons. */
export function armsTick(g: Game, v: Vehicle, dt: number) {
  for (const a of v.arms) a.tick(dt); if (v._hunted.length) v._hunted = v._hunted.filter((s) => s.alive && (s as any).o.homing > 0)
  const p = v.player, T = v.target; if (T && !T.alive) { v.target = undefined; v.lock = 0 }
  const seeker = v.arms.find((a) => a.seeks); if (!v.alive) return
  if (p) choose(g, v)
  if (seeker && v.target && seeker.loaded >= 1) { const t = v.target, d = t.pos.distanceTo(v.pos) - sizeOf(t), on = d < seeker.o.range && v.off(middle(t, _d)) < 0.26 && !(t instanceof Vehicle && t.rolling > 0), was = v.lock; v.lock = clamp(v.lock + (on ? dt / Math.max(0.05, seeker.o.lock) : -dt * 1.6)); if (v.lock >= 1 && was < 1) { v.emit('locked', t); if (t instanceof Vehicle) t.emit('lockedon', v) } } else v.lock = Math.max(0, v.lock - dt * 2)
  if (!p || v.held || v.rig.turret) return
  const i = p.input, has = (a: string) => g.inputs.index.has(a), own = has('missile'), auto = v._asked.autofire ?? 'touch', self = auto === true || (auto === 'touch' && p.device === 'touch')
  if (has('next') && i.pressed('next')) { const l = v.arms.filter((a) => !own || !a.seeks), n = l.length; if (n > 1) { v.gun = l[(l.indexOf(v.gun!) + 1) % n]; v.emit('draw', v.gun) } }
  if (has('target') && i.pressed('target')) next(g, v)
  let shoot = has('fire') && i.down('fire'); if (!shoot && self && v.gun && !v.gun.seeks && v.target && !v.gun.o.charge) { const L = v.leadOf(v.target, v.gun.o.speed, _d), d = L.distanceTo(v.pos); shoot = d - sizeOf(v.target) < v.gun.o.range * 0.95 && v.off(L) < v.gun.o.assist * 1.7 + Math.min(0.08, sizeOf(v.target) * 0.6 / Math.max(1, d)) }
  if (shoot && v.gun) { if (v.gun.seeks ? i.pressed('fire') : true) v.fire(v.gun) }
  if (own && seeker && i.pressed('missile', 0.15)) { if (!v.fire(seeker)) v.emit('dry', seeker) }
}
/** The one the nose means: near the middle first, then near by; it does not jump about. */
function choose(g: Game, v: Vehicle) {
  if ((g.clock.tick + v.id) % 5) return; const T = v.target; if (v._sure && T?.alive && T.pos.distanceTo(v.pos) < 1400) return; v._sure = false
  let best: Entity | undefined, bs = Infinity; for (const e of g.entities) { if (e.maxHp <= 0 || !hostile(v, e)) continue; const d = middle(e, _d).distanceTo(v.pos); if (d > 1200) continue; const a = v.off(_d); if (a > 0.7) continue; const s = a * 900 + d * 0.5 - (e === T ? 130 : 0) - ((e as any).hull ? 60 : 0); if (s < bs) { bs = s; best = e } }
  if (best !== T && (best || !T || v.off(middle(T, _d)) > 1.1)) { v.target = best; v.lock = 0; if (best) v.emit('target', best) }
}
/** The next one along, going outwards from the nose. */
function next(g: Game, v: Vehicle) {
  const l = g.entities.filter((e) => hostile(v, e) && e.pos.distanceTo(v.pos) < 1200).map((e) => ({ e, a: v.off(middle(e, _d)) })).sort((a, b) => a.a - b.a || a.e.id - b.e.id).slice(0, 8); if (!l.length) return
  const k = l.findIndex((x) => x.e === v.target); v.target = l[(k + 1) % l.length].e; v._sure = true; v.lock = 0; v.emit('target', v.target)
}
export const armVehicle = (v: Vehicle) => { v.arms = []; v.lock = 0; v._hunted = []; const o = v._asked.arms; if (o) for (const a of Array.isArray(o) ? o : [o]) v.arm(a) }

