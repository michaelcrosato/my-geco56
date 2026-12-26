// Strategy: routes that things follow, turrets that pick targets, choosing things on the board with any device, and a wheel of choices around them.
import { BufferAttribute, BufferGeometry, Mesh, Object3D, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, dampAngle, toVec, yawOf, type Place } from '../core/math'
import type { MaterialLike } from '../render/materials'
import type { ShootOptions } from './combat'
import { installChoose, resetChoosing } from './choose'
import { installBuilder } from './builder'
import { installSiege } from './siege'

export type { Picker, PickerOptions, WheelItem, WheelOptions } from './choose'
export { Builder, Built } from './builder'
export type { BuilderOptions, BuildKindOptions, BuildModel, BuildStageOptions } from './builder'
export { Siege } from './siege'
export type { FoeName, FoeOptions, SiegeOptions, SiegePowerOptions, SiegeWaveOptions } from './siege'
export type { TowerName } from './towers'
export type { GiantOptions, RideOptions, StormOptions, TrainOptions, Wonder } from './wonders'
export interface RoadOptions {
  /** Metres. Default 1.6. */ width?: number
  /** A colour or a library material. */ mat?: MaterialLike
  /** Colour of a border on both sides. */ edge?: MaterialLike
  /** Height above the ground. Default 0.02. */ lift?: number
}
export interface FollowOptions {
  /** Metres per second. Default 2. */ speed?: number
  /** Where along the route it starts, in metres. */ from?: number
  /** Steps this far to the side, for a loose crowd. */ side?: number
  /** Metres above the route, for fliers. */ height?: number
  /** Runs when it reaches the end. */ done?: (self: any) => void
}
export interface TurretOptions {
  /** Metres it reaches. */ range: number
  /** Shots per second. Default 1. */ rate?: number
  /** Default 10. */ damage?: number
  /** Tag of what it shoots at. Default 'enemy'. */ at?: string
  /** Which one: the furthest along its route, the nearest, the strongest, or the weakest. Default 'first'. */ pick?: 'first' | 'near' | 'strong' | 'weak'
  /** Shuts out targets, for example fliers: (e) => !e.is('flying'). */ can?: (target: any) => boolean
  /** How it fires: anything g.shoot understands. */ shot?: ShootOptions
  /** Named part that turns to the target. Otherwise the whole thing turns; false keeps it still. */ turns?: string | boolean
  /** Where shots leave, relative to the entity: [x, y, z]. Default: its top. */ muzzle?: [number, number, number]
  /** Replaces the shot by your own action. */ fire?: (target: any, self: any) => void
}
export interface Turret { o: Required<Pick<TurretOptions, 'range' | 'rate' | 'damage' | 'pick'>> & TurretOptions; target?: Entity; cool: number; /** Damage done so far. */ total: number; paused: boolean; /** Times as fast, lent by war banners. Default 1. */ boost: number }
/** A smooth line through places. Things can follow it and it can be drawn as a road. */
export class Route {
  length: number; /** @internal the line itself, about four points a metre: bend() moves them */ readonly pts: Vector3[] = []; private ds: number[] = []
  constructor(readonly g: Game, places: Place[], readonly closed = false) {
    if (!Array.isArray(places) || places.length < 2) fail('A route needs at least two places.', 'Example: g.route([[-10, 0], [0, 3], [10, 0]]).')
    const P = places.map((p) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.route')), n = P.length, at = (i: number) => closed ? P[(i + n) % n] : P[clamp(i, 0, n - 1)], flat = places.map((p) => Array.isArray(p) && p.length === 2)
    const segs = closed ? n : n - 1; let d = 0
    for (let s = 0; s < segs; s++) { const a = at(s - 1), b = at(s), c = at(s + 1), e = at(s + 2), steps = Math.max(4, Math.ceil(b.distanceTo(c) * 4)); for (let i = s ? 1 : 0; i <= steps; i++) { const t = i / steps, t2 = t * t, t3 = t2 * t, f = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3), v = new Vector3(f('x'), f('y'), f('z')); if (flat[s % n] && flat[(s + 1) % n]) v.y = g.groundAt(v.x, v.z); if (this.pts.length) d += v.distanceTo(this.pts[this.pts.length - 1]); this.pts.push(v); this.ds.push(d) } }
    this.length = d
  }
  /** The place d metres along, and the direction there. */
  at(d: number, out = { pos: new Vector3(), dir: new Vector3() }) {
    if (this.closed) d = ((d % this.length) + this.length) % this.length; else d = clamp(d, 0, this.length); let lo = 0, hi = this.ds.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; this.ds[m] <= d ? lo = m : hi = m }
    const a = this.pts[lo], b = this.pts[hi], t = (d - this.ds[lo]) / (this.ds[hi] - this.ds[lo] || 1); out.pos.lerpVectors(a, b, t); out.dir.copy(b).sub(a).normalize(); return out
  }
  /**
   * @internal Moves the line to other points, one for each it has. Whoever follows it goes along with the ground under his feet.
   * Gives back where a distance on the old line lies on the new one.
   */
  bend(to: Vector3[]): (d: number) => number {
    const old = this.ds.slice(), P = this.pts; for (let i = 0; i < P.length; i++) P[i].copy(to[i]); let d = 0; for (let i = 1; i < P.length; i++) this.ds[i] = d += P[i].distanceTo(P[i - 1]); this.length = d
    const map = (x: number) => { let lo = 0, hi = old.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; old[m] <= x ? lo = m : hi = m } return this.ds[lo] + (this.ds[hi] - this.ds[lo]) * clamp((x - old[lo]) / (old[hi] - old[lo] || 1)) }
    for (const e of this.g.entities) if (e._route?.r === this) e.along = map(e.along); return map
  }
  /** How far along the closest point to a place is, and how far away the place is. */
  near(p: Place) { const v = toVec(p); let best = 0, bd = Infinity; for (let i = 0; i < this.pts.length; i++) { const q = this.pts[i], d = (q.x - v.x) ** 2 + (q.z - v.z) ** 2; if (d < bd) { bd = d; best = i } } return { d: this.ds[best], dist: Math.sqrt(bd) } }
  /** Lays a road along it, following the ground. */
  road(o: RoadOptions = {}) { check(o, 'RoadOptions', 'route.road'); const w = o.width ?? 1.6, lift = o.lift ?? 0.02; if (o.edge) this.strip(w * 1.22, o.edge, lift * 0.5); return this.strip(w, o.mat ?? '#c9a673', lift) }
  private strip(w: number, mat: MaterialLike, lift: number) {
    const m = this.g.materials.get(mat, 'route.road mat'), tile = m.userData.tile ?? 2, n = this.pts.length, pos: number[] = [], uv: number[] = [], idx: number[] = [], up = new Vector3(0, 1, 0), s = new Vector3(), across = 4
    for (let i = 0; i < n; i++) { const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(n - 1, i + 1)], p = this.pts[i]; s.copy(b).sub(a).setY(0).normalize().cross(up); for (let k = 0; k <= across; k++) { const o = (k / across - 0.5) * w * (1 + Math.sin(i * 1.7 + (k ? 2 : 0)) * 0.018), x = p.x + s.x * o, z = p.z + s.z * o; pos.push(x, Math.max(p.y - 0.4, Math.min(p.y + 0.4, this.g.terrainHeight?.(x, z) ?? p.y)) + lift, z); uv.push(k / across * w / tile, this.ds[i] / tile) } if (i) for (let k = 0; k < across; k++) { const q = (across + 1) * (i - 1) + k, r = q + across + 1; idx.push(q, q + 1, r, r, q + 1, r + 1) } }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(idx); geo.computeVertexNormals(); const nn = geo.attributes.normal; if (nn.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t } geo.setIndex(idx); geo.computeVertexNormals() }
    const mesh = new Mesh(geo, m); mesh.receiveShadow = true; mesh.name = 'road'; mesh.userData.noCollide = true; const mm = m as any; mm.polygonOffset = true; mm.polygonOffsetFactor = -1; mm.polygonOffsetUnits = -2; this.g.scene.add(mesh); return mesh
  }
}

declare module '../core/entity' {
  interface Entity {
    /** Moves along a route by itself. entity.along is how far it has come. */ follow(route: Route, o?: FollowOptions): this
    /** Metres travelled along its route. */ along: number
    /** Multiplies its speed on a route: 0.5 is slowed, 0 is held. */ haste: number
    /** Shoots at what comes near. */ turret(o: TurretOptions): Turret
    /** @internal */ _route?: { r: Route; o: FollowOptions; /** Did its player steer it before? */ steers?: boolean }; _turret?: Turret; _reel?: number
  }
}
declare module '../game' {
  interface Game {
    /** A smooth line through places, for things to follow and roads to lie on. */ route(places: Place[], o?: { closed?: boolean }): Route
  }
}
/** Who can be shot at, by tag: listed once a step for all turrets. */
const prey = new Map<string, Entity[]>()
const _at = { pos: new Vector3(), dir: new Vector3() }

export const defensePlugin: Plugin = {
  name: 'defense', order: 4,
  install(g) {
    g.route = (places, o = {}) => new Route(g, places, !!o.closed)
    Object.assign(Entity.prototype, { along: 0, haste: 1 })
    Entity.prototype.follow = function (this: Entity, r: Route, o: FollowOptions = {}) { check(o, 'FollowOptions', 'entity.follow'); if (!(r instanceof Route)) fail(`${this.label}.follow() needs a route.`, 'Make one: const way = g.route([[0, 0], [10, 4]]); enemy.follow(way, { speed: 2 }).'); const me = this as { steers?: boolean }; this._route = { r, o, steers: this._route ? this._route.steers : me.steers }; this.along = o.from ?? 0; this.haste = 1; r.at(this.along, _at); this.pos.copy(_at.pos).setY(_at.pos.y + (o.height ?? 0)); this.yaw = yawOf(_at.dir.x, _at.dir.z); this._snap(); me.steers = false; return this }
    Entity.prototype.turret = function (this: Entity, o: TurretOptions) { check(o, 'TurretOptions', 'entity.turret'); return this._turret = { o: { rate: 1, damage: 10, pick: 'first', ...o }, cool: 0.2, total: 0, paused: false, boost: 1 } }

    installChoose(g); installBuilder(g); installSiege(g)
  },
  sceneStart(g) { resetChoosing(); g.builders.length = g.sieges.length = g._pickers.length = 0; prey.clear() },
  tick(g, dt) {
    prey.clear(); for (const e of g.entities) {
      const f = e._route
      if (f?.r && e.alive) {
        const v = (f.o.speed ?? 2) * e.haste * e._slow * (g.time < (e._reel ?? 0) ? 0.12 : 1) /* a hard blow holds it for a moment */; e.along += v * dt; const end = !f.r.closed && e.along >= f.r.length, a = f.r.at(e.along, _at); const s = f.o.side ?? 0, x = a.pos.x - a.dir.z * s, z = a.pos.z + a.dir.x * s
        e.pos.set(x, a.pos.y + (f.o.height ?? 0), z); e.vel.set(a.dir.x * v, 0, a.dir.z * v); if (v > 0.01) e.yaw = dampAngle(e.yaw, yawOf(a.dir.x, a.dir.z), 9, dt); if (end) { e._route = undefined; (e as { steers?: boolean }).steers = f.steers; e.vel.set(0, 0, 0); f.o.done?.(e) }
      }
      const t = e._turret; if (!t || !e.alive || t.paused) continue; t.cool -= dt
      const o = t.o, tag = o.at ?? 'enemy', ok = (x: Entity) => x.alive && (!o.can || o.can(x)) && e.dist(x) <= o.range
      if (!t.target || !ok(t.target) || o.pick === 'first') { let best: Entity | undefined, bs = -Infinity; let all = prey.get(tag); if (!all) prey.set(tag, all = g.all(tag).filter((x) => (x.parent as { rider?: Entity } | undefined)?.rider !== x) /* whoever sits in something is hit in there */); for (const x of all) { if (!ok(x)) continue; const s = o.pick === 'near' ? -e.dist(x) : o.pick === 'strong' ? x.hp : o.pick === 'weak' ? -x.hp : x.along; if (s > bs) { bs = s; best = x } } t.target = best }
      const x = t.target; if (!x) continue; const yaw = e._yawTo(x)
      if (o.turns !== false && yaw !== null) { if (typeof o.turns === 'string') { const p = (e as any).part(o.turns) as Object3D; p.rotation.y = dampAngle(p.rotation.y, yaw - e.yaw, 12, dt) } else e.yaw = dampAngle(e.yaw, yaw, 12, dt) }
      if (t.cool > 0) continue; t.cool = 1 / (o.rate * t.boost)
      ;(e as any)._tower = true; if (o.fire) o.fire(x, e); else { const m = o.muzzle ?? [0, ((e as any).height ?? e.data.height ?? 1.6), 0]; g.shoot({ from: e, pos: e.local(m[0], m[1], m[2]), at: x, damage: o.damage, tag, lead: true, speed: 16, homing: 6, push: 0, ...o.shot, hit: (target, p, s) => { if (target) t.total += o.damage; o.shot?.hit?.(target, p, s) } }) } e.emit('fire', x)
    }
  },
}
