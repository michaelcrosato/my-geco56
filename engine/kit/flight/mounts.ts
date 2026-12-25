// What sits on big hulls and can be shot off: turrets that defend them, and weak spots.
import { Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { check, fail } from '../../core/errors'
import { clamp } from '../../core/math'
import { finishSculpt, Maker, Sculpture } from '../../render/sculpt'
import { Vehicle } from '../vehicle'
import { hostile, middle, sizeOf } from './arms'
import { t } from '../../ui/lines'

export interface MountOptions {
  /** 'turret' turns and shoots by itself, 'weak' is a spot that hurts the whole hull when it goes. Default 'turret'. */
  kind?: 'turret' | 'weak'
  /** Where on the hull, as [x, y, z] in the hull's own space. Below its middle it hangs upside down. */
  at?: [number, number, number]
  /** Size: radius in metres. Default 1.6 for a turret, 3 for a weak spot. */
  r?: number
  /** Default 40 for a turret, 100 for a weak spot. */
  hp?: number
  /** Shown on its bracket. */
  name?: string
  /** Metres it shoots. Default 420. */
  range?: number
  /** Per shot. Default 3. */
  damage?: number
  /** Shots per second in a burst. Default 5. */
  rate?: number
  /** Metres per second. Default 260: slow enough to fly around. */
  speed?: number
  /** How well it aims, 0 to 1. Default from the difficulty. */
  skill?: number
  color?: any
  /** Share of the hull's full health that is lost with it. Default 0.05 for a turret, 0.3 for a weak spot. */
  pays?: number
  /** Your own model; a part called 'gun' turns towards the target, its barrel along +Z. */
  model?: Sculpture | Object3D
}
const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), FLIP = new Quaternion(0, 0, 1, 0), models = new Map<string, Object3D>()
const shape = (g: Game, kind: string, color: string) => {
  const key = `${kind}${color}${g.render.quality.name}`; let ob = models.get(key); if (ob) return ob.clone(true); const m = new Maker(4)
  if (kind === 'turret') { m.paint('#6d727a', 'hull'); m.cylinder(1, 0.5, { top: 0.82, sides: 12 }).at(0, 0.2); m.part('gun', [0, 0.65, 0], () => { m.paint('#8a9098', 'hull'); m.loft([[-0.85, 0.9, 0.6], [0, 1.25, 0.8], [0.75, 0.8, 0.45]], { square: 4 }).at(0, 0.75); m.paint('#3a3e45', 'metal'); m.both(() => { m.cylinder(0.11, 1.7).turn(Math.PI / 2).at(0.3, 0.75, 1.4); m.cylinder(0.16, 0.3).turn(Math.PI / 2).at(0.3, 0.75, 2.1) }); m.paint(color, 'neon'); m.box(0.5, 0.08, 0.1).at(0, 1.13, 0.2) }) }
  else { m.paint('#4c5159', 'hull'); m.cylinder(1, 0.35, { top: 0.85, sides: 10 }).at(0, 0.1); m.around(6, 0.72, () => m.box(0.16, 0.5, 0.3).at(0, 0.3)); m.paint(color, 'neon'); m.ball(0.55).at(0, 0.3) }
  models.set(key, ob = finishSculpt(m, { fade: 0.1, plates: 0.35 }, 10)); return ob.clone(true)
}
/** A turret or a weak spot on a hull. */
export class Mount extends Entity {
  /** What it sits on. */ readonly hull: Entity; readonly kind: 'turret' | 'weak'; readonly r: number; readonly spot = new Vector3(); /** Whom it shoots at. */ target?: Entity
  private o: MountOptions; private under: boolean; private gun?: Object3D; private cool: number; private left = 0; private pick = 0; private yaw_ = 0; private pitch_ = 0; private side = 1; private bursts = 0; private err = new Vector3()
  constructor(hull: Entity, o: MountOptions) {
    const g = hull.g, kind = o.kind ?? 'turret', r = o.r ?? (kind === 'weak' ? 3 : 1.6), holder = new Object3D(), color = o.color ?? (kind === 'weak' ? '#ffb23a' : '#ff4a5e'), ob = o.model instanceof Sculpture ? o.model.copy() : o.model ?? shape(g, kind, String(color)); if (!o.model) ob.scale.setScalar(r); holder.add(ob)
    super(g, { hp: o.hp ?? (kind === 'weak' ? 100 : 40), team: hull.team, name: o.name ?? (kind === 'weak' ? t`Weak spot` /* a part of a large ship that has to be hit */ : t`Turret` /* a gun on a large ship */), tag: ['mount', kind] }, holder)
    this.hull = hull; this.kind = kind; this.r = r; this.o = o; this.spot.fromArray(o.at ?? [0, 0, 0]); this.under = this.spot.y < (hull instanceof Vehicle ? hull.mid.y : 0); this.gun = ob.getObjectByName('gun'); this.cool = g.range(0.5, 2); this.sit(); this._snap(); hull.on('death', () => { if (this.alive) this.remove() }); hull.on('remove', () => { if (this.alive) this.remove() })
  }
  /** @internal */ _struck(from: Vector3, dir: Vector3, dist: number, r: number) { const R = this.r * 1.15 + r, t = _a.copy(this.pos).sub(from).dot(dir), c = clamp(t, 0, dist), d2 = _a.addScaledVector(dir, -c).lengthSq(); return d2 > R * R ? -1 : Math.max(1e-3, t - Math.sqrt(Math.max(0, R * R - d2)) * 0.9) }
  private sit() { const h = this.hull; this.quat.copy(h.quat); if (this.under) this.quat.multiply(FLIP); this._yaw = null; this.pos.copy(this.spot).applyQuaternion(h.quat).add(h.pos); this.vel.copy(h.vel) }
  /** @internal */ _move(dt: number) {
    this.sit(); if (this.kind === 'weak') return; const g = this.g, o = this.o, skill = clamp(o.skill ?? g.ai.skill), range = o.range ?? 420, speed = o.speed ?? 260, up = _b.set(0, 1, 0).applyQuaternion(this.quat).clone(); this.cool -= dt
    if ((this.pick -= dt) <= 0) { this.pick = 0.8; let best: Entity | undefined, bs = range; for (const e of g.entities) { if (e.maxHp <= 0 || !hostile(this, e) || (e as any).hull) continue; const d = middle(e, _a).sub(this.pos).length(); if (d < bs && _a.dot(up) > -0.1 * d) { bs = d; best = e } } if (best !== this.target) { this.target = best; this.bursts = 0 } }
    const T = this.target; if (!T?.alive) return; const d = middle(T, _a).distanceTo(this.pos), t = d / speed; _a.addScaledVector(T.vel, t).sub(this.pos).normalize(); const L = _b.copy(_a).applyQuaternion(_q.copy(this.quat).invert()), want = Math.atan2(L.x, L.z), rate = 2.6 * dt, off = Math.atan2(Math.sin(want - this.yaw_), Math.cos(want - this.yaw_)); this.yaw_ += clamp(off, -rate, rate); this.pitch_ += clamp(-Math.asin(clamp(L.y, -0.15, 1)) - this.pitch_, -rate, rate)
    if (this.cool <= 0 && Math.abs(off) < 0.12 && d - sizeOf(T) < range && a_dot(_a, up)) {
      if (this.left <= 0) { // Not all at once: a few speak while the others follow.
        let busy = 0; for (const e of g.all('turret')) if (e !== this && e.hull === this.hull && e.target === T && e.left > 0) busy++; if (busy > 1 + skill * 2.4) { this.cool = g.range(0.3, 0.9); return } this.left = 4 + Math.round(skill * 3); this.bursts++; const e = 0.006 + (1 - skill) * 0.03 + 0.04 / this.bursts ** 1.7; this.err.set(g.rng.bell(), g.rng.bell(), g.rng.bell()).multiplyScalar(e) } this.left--; this.cool = this.left > 0 ? 1 / (o.rate ?? 5) : g.range(1.1, 2.4) * (1.35 - skill * 0.6); this.side = -this.side
      const y = this.yaw_, p = this.pitch_, dir = new Vector3(Math.sin(y) * Math.cos(p), -Math.sin(p), Math.cos(y) * Math.cos(p)), from = new Vector3(0.3 * this.side, 0.75, 0).multiplyScalar(this.r).addScaledVector(dir, this.r * 2.2).applyQuaternion(this.quat).add(this.pos); dir.applyQuaternion(this.quat).add(this.err).normalize()
      g.shoot({ from: this.hull, pos: from, dir, speed, damage: o.damage ?? 3, r: 0.16, push: 0, color: o.color ?? '#ff4a5e', life: range * 1.3 / speed, sfx: false, length: 7, kind: 'turret' }); this.emit('fire', { from, dir }); if (this.side > 0) g.sfx?.('laser', { at: this, volume: 0.4, pitch: 0.75, range: 260 })
    }
  }
  /** @internal */ _place(alpha: number) { super._place(alpha); if (this.gun) { this.gun.rotation.order = 'YXZ'; this.gun.rotation.y = this.yaw_; this.gun.rotation.x = this.pitch_ } }
  /** @internal */ _afterDeath() {
    const { g, hull } = this; g.fx?.('explosion', this.pos.clone(), { scale: Math.max(1.5, this.r * (this.kind === 'weak' ? 1.6 : 0.9)) }); if (hull.alive) { g.fx?.('smoke', this.pos.clone(), { on: hull, seconds: 14, scale: this.r } as any); hull.emit('lost', this); const pays = this.o.pays ?? (this.kind === 'weak' ? 0.3 : 0.05); if (hull.maxHp > 0 && pays > 0) hull.hurt(hull.maxHp * pays, { point: this.pos.clone(), kind: 'mount', force: true }) } this.remove()
  }
}
const a_dot = (d: Vector3, up: Vector3) => d.dot(up) > -0.12
declare module '../../game' {
  interface Game {
    /** Puts a turret or a weak spot on a hull: g.mount(cruiser, { at: [0, 6, 20] }), g.mount(cruiser, { kind: 'weak', at: [0, 0, -40], hp: 150 }). It can be shot off by itself; the hull sends 'lost'. */
    mount(hull: Entity, o?: MountOptions): Mount
  }
}
export function mount(hull: Entity, o: MountOptions = {}) {
  if (!(hull instanceof Entity)) fail('g.mount() needs a hull first.', "Example: g.mount(cruiser, { at: [0, 6, 20] })."); check(o, 'MountOptions', 'g.mount')
  if (o.kind && o.kind !== 'turret' && o.kind !== 'weak') fail(`g.mount(): there is no kind "${o.kind}".`, "Use 'turret' or 'weak'."); if (!o.at) fail('g.mount() was not told where on the hull.', 'Give at: [x, y, z] in the hull\'s own space, for example at: [0, 6, 20].')
  return new Mount(hull, o)
}
