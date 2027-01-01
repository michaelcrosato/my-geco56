// Moves an upright body through the world: walks up steps and slopes, slides along walls, rides platforms, pushes loose things.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Gate } from '../physics/gates'
import { GROUPS, type Land } from '../physics/physics'
import { angleTo, clamp } from '../core/math'
import { gripAt, slowed } from '../kit/grip'

export interface MoverShape { /** Half as wide as it is. */ radius: number; /** Feet to top. Less while it crouches. */ height: number; /** Highest step it walks up. */ step: number; /** Steepest slope it can stand on, in radians. */ slope: number }
const _d = new Vector3(), _c = new Vector3(), _n = new Vector3(), RING = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]] as const
const LAND = { point: new Vector3(), isInside: false, collider: { parent: () => null } }
/** Whether one of the last things asked about is of those that a walker cannot pass: see GROUPS.walkQuery. */ let bars = false
/** Cosine of the steepest ground that one slides down: beside what is steeper one falls. */ const CLIFF = 0.42
const _half = new Vector3(), BARS = GROUPS.walkQuery & 0xffff, inWay = (c: { collisionGroups(): number }) => !(bars ||= (c.collisionGroups() >>> 16 & BARS) !== 0)

export class Mover {
  grounded = false
  /** Seconds since it last stood on something. */
  air = 0
  readonly normal = new Vector3(0, 1, 0)
  /** What it stands on, if that is an entity. */
  ground?: Entity
  /** Pressing against a wall now, and that wall's direction. */
  wall = false; readonly wallNormal = new Vector3()
  /** Two walls pressed against at once, as in a corner, and the direction of the other one. */
  nook = false; readonly nookNormal = new Vector3()
  /** @internal In the air something thin caught it beside its middle, the edge of a board say: which way it slips off that. */ readonly edge = new Vector3()
  /** @internal The loose thing it runs against on this step. */ loose?: Entity
  /** Height the model still has to catch up after a step, so stairs look smooth. */
  lift = 0
  /** Heaviest loose thing it can shove, in kilograms. */
  strength = 90
  /** @internal Loose things that are a wall for it although it is strong enough: its hands are for those. */ spares?: (e: Entity, mass: number) => boolean
  /** Stops it from sticking to the ground for a moment, set when jumping. */
  free = 0
  /** Moves along one line only, as in side-scrollers. */ plane?: 'x' | 'z'
  /** Seconds in which it falls through platforms that can be jumped through. */ drop = 0
  /** Speed of what it stands on or has just jumped off: jumps from a moving platform or a belt keep it. */ readonly carry = new Vector3()
  /** How firmly feet hold where it stands: 1 is firm ground, below that they slide, above it they stick (kit/grip.ts). */ grip = 1
  /** What blows on it on this step, in metres per second: it is carried along, unless it leans against that. */ readonly blown = new Vector3(); /** And what blew on the last one, for its feet and for the picture. */ readonly gust = new Vector3()
  /** @internal It dashes: its feet hardly touch the ground, whatever that is. */ sure = false
  /** @internal Whoever skims a slope in the air that it could stand on goes up it and keeps its speed. */ skims = false
  /** @internal Ground too steep to stand on that it touches: which way that looks, and seconds that it has done so. slides: it lets itself down there on this step, instead of falling along it. */ readonly slope = new Vector3(); leant = 0; slides = false; private leans = false
  /** @internal */ ignore?: (e: Entity) => boolean
  /** @internal The unseen walls round a land do not stop it: it flies over them, or comes back from beyond (world/rim.ts). */ over = false
  private cosSlope: number; private ride = { on: undefined as Entity | undefined, at: new Vector3(), yaw: 0 }
  constructor(readonly g: Game, readonly e: Entity, readonly s: MoverShape) { this.cosSlope = Math.cos(s.slope) }

  /** Cosine of the steepest slope that it stands on. Roof tiles say how steep they may be (data.steep) for whoever is played: he finds hold there. Everybody else slides off, for no way of theirs leads down again. */
  /** @internal */ firm(on?: Entity) { const s = on?.data.steep as number | undefined; return s !== undefined && (this.e as { player?: unknown }).player ? Math.min(this.cosSlope, Math.cos(s)) : this.cosSlope }

  /** How strong gravity is for it. High jumpers fall harder, or their jumps would feel like the moon. */
  get heavy() { const j = (this.e as any).jumpHeight ?? 1.5; return 1.15 * clamp(j / (1.85 * Math.max(1, this.s.height / 1.8)), 1, 2.4) }
  /** Speed that carries it up this many metres. Out of glue nobody jumps as high. */
  rise(height: number) { return Math.sqrt(2 * this.g.physics.gravity * this.heavy * height * (this.grip > 1 && this.air < 0.12 ? slowed(this.grip) : 1)) }
  /** Gravity for one step. held: the jump is still held, which makes the top of it a little rounder. */
  fall(dt: number, held = false) { const v = this.e.vel; v.y = Math.max(this.plane ? -26 : -45, v.y - this.pull(v.y, held) * dt) }
  /** @internal m/s² downwards at this speed upwards. Whoever works out an arc ahead asks here too. */ pull(v: number, held: boolean) { return this.g.physics.gravity * this.heavy * (held && Math.abs(v) < 1.7 ? 0.6 : v < 0 ? 1.26 : 1) }
  /** May it stand on this or bump into it now? */
  private solid(o: Entity, feet: number) { const t = o.data.through; return t === undefined || (this.drop <= 0 && this.e.vel.y < 6 && feet >= o.pos.y + t - 0.14) }

  /** Adds to out how far what it stands on has taken it since the last step, whether that moves by its speed, by a tween, as a belt, or because a game sets its place. Whoever stands on a turntable turns with it. */
  ferry(dt: number, out: Vector3) {
    const { e, ride, ground: on } = this; if (!on) return
    if (on.alive && ride.on === on) {
      out.x += on.pos.x - ride.at.x; out.z += on.pos.z - ride.at.z; out.y += on.pos.y - ride.at.y
      const turn = angleTo(ride.yaw, on.yaw)
      if (Math.abs(turn) > 1e-5 && Math.abs(turn) < 0.5) { const x = e.pos.x - on.pos.x, z = e.pos.z - on.pos.z, c = Math.cos(turn), k = Math.sin(turn); out.x += x * c + z * k - x; out.z += -x * k + z * c - z; e.yaw += turn }
    }
    const b = on.data.belt as { x: number; z: number } | undefined; if (b) { out.x += b.x * dt; out.z += b.z * dt }
  }
  /** Remembers where that is now, for the next step. */
  note() { const on = this.ground, r = this.ride; r.on = on; if (on) { r.at.copy(on.pos); r.yaw = on.yaw } }
  /** On ice feet find little to push with: what it changes of its speed by itself in one step is cut short, while a blow has its full effect. Mud and glue hold it back, however fast it came. */
  private grasp(dt: number) {
    const { e, grip, normal: n } = this, x = e as any, v = e.vel, v0 = e._v0; if (this.sure || x.burst || x.skills?.state) return
    if (grip > 1) { const top = (x.speed ?? 5) * slowed(grip), now = Math.hypot(v.x, v.z), k = now > top ? Math.max(top, Math.hypot(v0.x, v0.z) - 45 * dt) / now : 1; if (k < 1) { v.x *= k; v.z *= k } return }
    const dx = v.x - v0.x, dz = v.z - v0.z, l = Math.hypot(dx, dz), most = grip * 50 * dt; if (l > most) { v.x = v0.x + dx / l * most; v.z = v0.z + dz / l * most }
    if (n.y < 0.996) { const pull = this.g.physics.gravity * n.y * dt; v.x += n.x * pull; v.z += n.z * pull }
  }

  /** Moves by e.vel for one step and corrects e.pos and e.vel for what was in the way. */
  move(dt: number) {
    const { e, s, g } = this, P = g.physics, R = P.R, w = P.world, r = s.radius, was = this.grounded, fresh = !was && !this.air, y0 = e.pos.y
    P.flush(); this.wall = this.nook = this.steep = false; this.edge.set(0, 0, 0); this.loose = undefined; if (this.free > 0) this.free -= dt; if (this.drop > 0) this.drop -= dt; if (was && this.grip !== 1) this.grasp(dt)
    const flat = this.plane, px = e.pos.x, pz = e.pos.z; if (flat) e.vel[flat === 'x' ? 'z' : 'x'] = 0
    if (was && !this.slides) { if (P.land) for (let k = 0; k < 2 && this.banks(P.land); k++); if ((e as { player?: unknown }).player) this.toes() }
    _d.copy(e.vel).multiplyScalar(dt)
    const plat = was ? this.ground : undefined, x0 = _d.x, z0 = _d.z, y1 = _d.y
    if (plat) { this.ferry(dt, _d); this.carry.set(_d.x - x0, _d.y - y1, _d.z - z0).divideScalar(dt); if (this.carry.lengthSq() > 400) this.carry.set(0, 0, 0) }
    else if (was) this.carry.set(0, 0, 0)
    else { const k = Math.exp(-0.7 * dt); this.carry.x *= k; this.carry.z *= k; _d.x += this.carry.x * dt; _d.z += this.carry.z * dt }
    const wind = this.blown; this.gust.copy(wind); if (wind.x || wind.z) { _d.x += wind.x * dt; _d.z += wind.z * dt; wind.set(0, 0, 0) }
    if (flat) _d[flat === 'x' ? 'z' : 'x'] = 0
    const own = e.body?.rb, feet = e.pos.y, n = clamp(Math.ceil(_d.length() / (r * 0.45)), 1, 10), { gates } = P; let gate: Gate | undefined; _d.divideScalar(n)
    const skip = (c: any) => { const o = P.owners.get(c.handle); if (this.over && !o && c.collisionGroups() === GROUPS.fence) return false; return (!o || (o !== e && !this.ignore?.(o) && this.solid(o, feet))) && !(gate && gates!.behind(gate, c)) }
    for (let i = 0; i < n; i++) {
      if (gates?.all.length) gate = gates.round(e, r, s.height, _d); e.pos.add(_d); if (gate) gates!.hold(gate, e, r, s.height)
      const low = was && this.free <= 0 ? s.step : 0.06, bottom = Math.min(s.height - r, low + r), top = s.height - r, balls = Math.max(1, Math.ceil((top - bottom) / (r * 1.3)) + 1)
      for (let it = 0; it < 4; it++) {
        // As a rule nothing is near by. Then one question, asked from its middle, answers for all of these balls; and before it one that costs a tenth: does the box of anything reach so far?
        let hit = false, near = true, mid: ReturnType<typeof w.projectPoint> = null; const half = balls > 1 ? (top - bottom) / 2 : 0; _c.copy(e.pos); _c.y += bottom + half; bars = false; w.collidersWithAabbIntersectingAabb(_c, _half.setScalar(r + half + 0.01), inWay); near = bars
        if (near && balls > 1) { mid = w.projectPoint(_c, false, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.walkQuery, undefined, own, skip); near = !!mid && (mid.isInside || _c.distanceTo(mid.point as Vector3) < r + half + 1e-3) } const land = gate?.flat ? undefined /* there is a hole in it */ : P.land; if (!near && !land) break
        for (let b = 0; b < balls; b++) {
          _c.copy(e.pos); _c.y += balls === 1 ? bottom : bottom + (top - bottom) * b / (balls - 1)
          let p: typeof LAND | ReturnType<typeof w.projectPoint> = !near ? null : b * 2 === balls - 1 && balls > 1 && !hit ? mid : w.projectPoint(_c, false, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.walkQuery, undefined, own, skip)
          if (land?.touch(_c.x, _c.y, _c.z, r, LAND) && (!p || !p.isInside && (LAND.isInside || LAND.point.distanceToSquared(_c) < _n.copy(p.point as Vector3).distanceToSquared(_c)))) p = LAND; if (!p) continue
          _n.set(_c.x - p.point.x, _c.y - p.point.y, _c.z - p.point.z); let dist = _n.length()
          if (!p.isInside && dist >= r - 1e-4) continue
          // Small as he makes himself in a roll or a slide, he reaches down to where only steps are: what is no higher than one he goes up, and it is no wall.
          if (this.skims && was && !p.isInside && this.free <= 0 && bottom < low + r - 1e-6 && p.point.y <= (p.point.y > feet + low ? this.tread(feet, own, skip) : feet) + low + 0.01) continue
          if (dist < 1e-6) { _n.copy(e.vel).multiplyScalar(-1).setY(0); if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0); _n.normalize(); dist = 0 } else _n.divideScalar(p.isInside ? -dist : dist)
          if (flat) { _n[flat === 'x' ? 'z' : 'x'] = 0; const l = _n.length(); if (l < 0.2) continue; _n.divideScalar(l) }
          let push = p.isInside ? dist + r : r - dist; hit = true
          const body = p.collider.parent(), loose = body?.isDynamic(), mass = loose ? body!.mass() : Infinity, what = loose ? P.owners.get((p.collider as { handle: number }).handle) : undefined, gives = mass < this.strength && !(what && this.spares?.(what, mass))
          if (loose && Math.abs(_n.y) < 0.5) this.loose = what
          if (gives) {
            // Loose things give way: shove them and give a little ourselves.
            const into = -(e.vel.x * _n.x + e.vel.z * _n.z), bv = body!.linvel(), rel = into + bv.x * _n.x + bv.z * _n.z
            if (rel > 0) { const k = Math.min(rel, 4) * mass * 0.55; body!.applyImpulseAtPoint({ x: -_n.x * k, y: 0, z: -_n.z * k }, p.point, true) }
            push *= clamp(mass / this.strength, 0.15, 1)
          }
          const holds = _n.y > this.firm(P.owners.get((p.collider as { handle: number }).handle))
          if (holds) { if (e.vel.y < 0) e.vel.y = 0; e.pos.y += push * _n.y; this.edge.copy(_n) }
          else if (_n.y < -0.35) { if (e.vel.y > 0) e.vel.y = was || _n.y < -0.86 ? 0 : e.vel.y * 0.94; if (was) { _n.y = 0; if (_n.lengthSq() > 1e-4) e.pos.addScaledVector(_n.normalize(), push) } else e.pos.addScaledVector(_n, push) }
          else {
            if (_n.y > CLIFF) { this.leans = true; this.slope.copy(_n) } const flat = Math.hypot(_n.x, _n.z); _n.y = 0; _n.divideScalar(flat || 1); push = Math.min(push / Math.max(0.25, flat), r * 1.5); e.pos.addScaledVector(_n, push)
            if (!loose) { if (this.wall && _n.dot(this.wallNormal) < 0.95) { this.nook = true; this.nookNormal.copy(this.wallNormal) } this.wall = true; this.wallNormal.copy(_n); if (!was && this.carry.x * _n.x + this.carry.z * _n.z < 0) this.carry.set(0, 0, 0) }
          }
          if (this.skims && holds) continue
          const vn = e.vel.x * _n.x + e.vel.z * _n.z; if (vn < 0 && !gives) { e.vel.x -= _n.x * vn; e.vel.z -= _n.z * vn }
        }
        if (!hit) break
      }
    }
    if (flat) { if (flat === 'x') e.pos.z = pz; else e.pos.x = px } else if (fresh && e.pos.y < y0 - 0.3 && e.vel.y > -9) this.beside(px, y0, pz, own, skip)
    if (gates?.all.length) gate = gates.round(e, r, s.height, _d.copy(e.vel).multiplyScalar(dt)) /* looking for a floor reaches as far as the next step: there may be a hole in it */; this.stand(was, own, dt, skip); if (this.wall && this.grounded && !flat && !this.steep /* no way leads round a hill */) this.round(dt, own, skip); else if (this.aside > 0) this.aside -= dt; this.note()
    this.air = this.grounded ? 0 : this.air + dt
    // A step up or down moves the body at once and the picture smoothly.
    if (this.grounded && was && !(plat && (plat.body?.kind ?? 'static') !== 'static')) { const dy = e.pos.y - y0 - e.vel.y * dt; if (Math.abs(dy) > 0.06) this.lift = clamp(this.lift - dy, -s.step * 1.2, s.step * 1.2) }
    this.lift *= Math.exp(-14 * dt); if (Math.abs(this.lift) < 0.002) this.lift = 0
  }
  /** Land before its toes that is too steep and goes on so for more than a step is a wall, though its feet would take it for steps: else it would run on the spot with its legs in the rock. */
  private banks(land: Land): boolean {
    const { e: { pos: p, vel: v }, s } = this, l = Math.hypot(v.x, v.z); if (l < 0.05) return false; const x = v.x / l, z = v.z / l, a = s.radius * 0.5, tall = Math.tan(s.slope), at = (d: number) => land.height(p.x + x * d, p.z + z * d), y = at(a)
    if (at(a + 0.3) - y < 0.3 * tall || at(a + 0.6) - p.y < Math.max(s.step, 0.6 * tall)) return false
    const X = p.x + x * (a + 0.2), Z = p.z + z * (a + 0.2), gx = land.height(X - 0.12, Z) - land.height(X + 0.12, Z), gz = land.height(X, Z - 0.12) - land.height(X, Z + 0.12), g = Math.hypot(gx, gz); if (g < 1e-6) return false
    return this.stops(gx / g, gz / g)
  }
  /** The same for the smooth side of a rock, of which only whoever is played keeps his feet out. */
  private toes() {
    const { e: { pos: p, vel: v, body }, s, g: { physics: P } } = this, l = Math.hypot(v.x, v.z); if (l < 0.05) return
    const x = v.x / l, z = v.z / l, low = s.step * 0.25, meets = (up: number, far: number) => P.world.castRayAndGetNormal(new P.R.Ray({ x: p.x, y: p.y + up, z: p.z }, { x, y: 0, z }), far, true, P.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, body?.rb), h = meets(low, s.radius * 0.7 + 0.12); if (!h || h.timeOfImpact < 1e-3) return
    const n = h.normal, flat = Math.hypot(n.x, n.z); if (n.y < 0.2 || n.y >= this.firm(P.owners.get(h.collider.handle)) || !meets(s.step + 0.05, h.timeOfImpact + s.step * n.y / flat + 0.1)) return; this.stops(n.x / flat, n.z / flat)
  }
  /** It has met ground too steep to go up. */ private steep = false
  /** Goes no further up something that looks that way. */
  private stops(x: number, z: number) {
    const { vel: v } = this.e, into = v.x * x + v.z * z; if (into > -1e-3) return false; this.steep = true; _n.set(x, 0, z); if (this.wall && _n.dot(this.wallNormal) < 0.95) { this.nook = true; this.nookNormal.copy(this.wallNormal) } this.wall = true; this.wallNormal.copy(_n); v.x -= x * into; v.z -= z * into; return true
  }
  /** How high he is about to stand: on the next step already, if his middle is over that. */
  private tread(feet: number, own: any, skip: (c: any) => boolean) { const { e: { pos }, s, g: { physics: P } } = this, up = s.step + 0.08, h = P.world.castRay(new P.R.Ray({ x: pos.x, y: feet + up, z: pos.z }, { x: 0, y: -1, z: 0 }), up, true, P.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, own, skip); return h && h.timeOfImpact > 1e-4 ? feet + up - h.timeOfImpact : feet }
  /** Whoever was put into a thing, a table say, is not pushed out of it through the floor: the nearest place beside it that has room and a floor as high as here, or on top of it. */
  private beside(x: number, y: number, z: number, own: any, skip: (c: any) => boolean) {
    const { e, s } = this, k = s.radius; for (let d = 1; d <= 12; d++) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, X = x + Math.sin(a) * k * d, Z = z + Math.cos(a) * k * d, floor = this.g.physics.ground(X, Z, y + s.step, e)?.y; if (floor !== undefined && Math.abs(floor - y) < s.step - 1e-3 /* there the ray began in the thing itself */ && this.fits(X, floor, Z, own, skip)) { e.pos.set(X, floor, Z); return } }
    e.pos.set(x, this.g.physics.ground(x, z, y + s.height * 2, e)?.y ?? y, z)
  }
  /** Is there room for it to stand here? */
  private fits(x: number, y: number, z: number, own: any, skip: (c: any) => boolean) { const { s, g } = this, P = g.physics, r = s.radius; for (const h of [Math.min(s.height - r, s.step + r), s.height / 2, s.height - r]) { const p = P.world.projectPoint(_c.set(x, y + h, z), false, P.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.walkQuery, undefined, own, skip); if (p && (p.isInside || _c.distanceToSquared(p.point as Vector3) < r * r * 0.96)) return false } return true }
  private aside = 0; private way = 0; /** Where that has led, in the world. */ private readonly led = { x: 0, z: 0 }
  /** Somebody who walks straight against a post or a corner that nearly lets them by is led round it, instead of running on the spot. Never over an edge. */
  private round(dt: number, own: any, skip: (c: any) => boolean) {
    const { e, s, g } = this, w = (e as any).wish as Vector3 | undefined, l = w ? Math.hypot(w.x, w.z) : 0; if (this.aside > 0) this.aside -= dt; if (l < 0.3) return
    const x = w!.x / l, z = w!.z / l, n = this.wallNormal; if (-(x * n.x + z * n.z) < 0.55) return
    const P = g.physics, R = P.R, r = s.radius, low = Math.min(s.height - r, s.step + r), top = s.height - r, free = (X: number, Z: number) => { for (let i = 0; i < 3; i++) { _c.set(X, e.pos.y + (i === 2 ? (low + top) / 2 : i ? top : low), Z); const p = P.world.projectPoint(_c, false, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.walkQuery, undefined, own, skip); if (p && (p.isInside || _c.distanceToSquared(p.point as Vector3) < r * r * 0.96) || P.land?.touch(_c.x, _c.y, _c.z, r * 0.98, LAND)) return false; if (top - low < r * 0.5) break } return true }
    const deep = e.pos.y - s.step - 0.4, firm = (X: number, Z: number) => (P.ground(X, Z, e.pos.y + s.step, e)?.y ?? -Infinity) > deep || (g.terrainHeight?.(X, Z) ?? -Infinity) > deep
    if (this.aside <= 0 || (this.led.z * n.x - this.led.x * n.z) * this.way < 0.7 /* another wall */) this.way = 0
    // Along the wall: first a little to the side the wall already turns it to, then the other, then further.
    const tx = -n.z, tz = n.x, by = x * tx + z * tz, lean = by >= 0 ? 1 : -1, back = Math.abs(by) > 0.2 && !!(e as { player?: unknown }).player // whoever is played and pushes aslant along it does not mean to go back
    let shut = back ? -lean : 0; if (!this.way) look: for (const k of [0.5, 1, 1.5, 2]) for (const a of [lean, -lean]) {
      const X = e.pos.x + tx * a * r * k, Z = e.pos.z + tz * a * r * k; if (shut === a || shut === 2) continue; if (!free(X + n.x * 0.03, Z + n.z * 0.03)) { shut = shut ? 2 : a; continue } // what stands beside it is in the way further on as well
      if (free(X + x * r * 1.1, Z + z * r * 1.1) && firm(X, Z) && firm(X + x * r * 1.1, Z + z * r * 1.1)) { this.way = a; break look }
    }
    if (this.way) { this.led.x = tx * this.way; this.led.z = tz * this.way; if (this.aside <= 0) this.aside = 0.3; const v = l * Math.min(3.2, (e as any).speed ?? 3) * this.way, now = e.vel.x * tx + e.vel.z * tz; if (now * this.way < Math.abs(v)) { e.vel.x += tx * (v - now); e.vel.z += tz * (v - now) } }
  }
  private stand(was: boolean, own: any, dt: number, skip: (c: any) => boolean) {
    const { e, s, g } = this, P = g.physics, R = P.R, up = s.step + 0.08, reach = up + (this.slides ? 2 * s.step : was && this.free <= 0 ? s.step : 0.03 + Math.max(0, -e.vel.y * dt))
    const { slides, leans } = this; this.slides = this.leans = this.grounded = false; this.leant = leans && !was ? this.leant + dt : 0; this.ground = undefined; if (this.free > 0 || e.vel.y > 0.5 + (was ? 3 : 0)) { this.edge.y = 0; return }
    let best = -Infinity, steep: Vector3 | null = null, other: Vector3 | null = null, owner: Entity | undefined
    for (let i = 0; i < RING.length; i++) {
      const x = e.pos.x + RING[i][0] * s.radius, z = e.pos.z + RING[i][1] * s.radius
      const h = P.world.castRayAndGetNormal(new R.Ray({ x, y: e.pos.y + up, z }, { x: 0, y: -1, z: 0 }), reach, true, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, own, skip)
      if (!h || h.timeOfImpact <= 1e-4) continue
      const y = e.pos.y + up - h.timeOfImpact
      const on = P.owners.get(h.collider.handle); if (h.normal.y < (slides && !i ? CLIFF : this.firm(on))) { if (i === 0) steep = new Vector3(h.normal.x, h.normal.y, h.normal.z); else if (steep && !other && h.normal.y > 0.05 && h.normal.x * steep.x + h.normal.z * steep.z < -0.05) other = new Vector3(h.normal.x, h.normal.y, h.normal.z); continue }
      // The middle decides; the ring only helps at edges.
      if (i === 0) { best = y; owner = on; this.normal.set(h.normal.x, h.normal.y, h.normal.z); break }
      if (y > best && (!was || y - e.pos.y < s.step * 0.6)) { best = y; owner = on; this.normal.set(0, 1, 0) }
    }
    // Between two slopes, each too steep to stand on: it has come to rest there and stands, unless the cleft itself runs down as steeply. Else it would fall for good, on the spot.
    if (best === -Infinity && steep && other) { other.add(steep).normalize(); if (other.y >= this.cosSlope) { best = e.pos.y; this.normal.copy(other) } }
    // Its round foot rests on something too thin for it to stand on: nothing would ever take it down from there.
    if (best > -Infinity || steep || this.edge.x ** 2 + this.edge.z ** 2 < 1e-4) this.edge.y = 0; else steep = this.edge
    if (best > -Infinity) { e.pos.y = best; e.vel.y = 0; this.grounded = true; this.ground = owner; this.grip = gripAt(g, owner, e.pos) }
    else if (steep) { const k = 18 * dt; e.vel.x += steep.x * k; e.vel.z += steep.z * k; if (e.vel.y > -6) e.vel.y = Math.min(e.vel.y, -2) }
  }
}
