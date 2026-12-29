// The view from behind somebody on foot, as a careful operator with a crane would lead it. He knows what comes next, and goes by that. A hop
// that ends where it began he lets pass; a landing higher up or further down he meets in time. Whoever runs fast is given room, and down a
// slope he looks down it. Before a wall comes between the two he has closed up; out of a corner he goes over the top, and turns only where
// that does not help, for as the view turns, the stick in the player's hand means another way. So he never turns by himself while somebody
// flies, holds on to something or skids, nor just after. All of it runs in frames and is seen on this machine only: rules hear of a camera
// by nothing but its yaw and its pitch.
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { angleTo, clamp, damp, lerp, smooth, wrapAngle } from '../core/math'
import type { CameraRig } from './camera'

/** Metres, seconds, radians; rates are 1/s. It is read on every frame, so it may be changed while playing. */
export const OPERATOR = {
  /** Share of a hop that the picture goes along with, and how many metres above and below the ground he left it goes along with all of it. */ hop: [0.35, 2.2, 0.8],
  /** A landing so much higher or lower is another one: the picture sets out for it so many seconds before. */ landing: [0.6, 0.25],
  /** How soon it is as high as it wants to be, and down with somebody who has ducked for so many seconds. */ high: 8, duck: [5, 0.25],
  /** Radians a second it comes round behind him at a run: for keys and controllers, and for thumbs on glass, which have more to do. */ turn: [0.9, 1.4],
  /** That needs so many seconds on his feet, and since the player looked about himself. Whoever has used the mouse in the last so many seconds turns the view alone. */ after: [0.5, 1.2, 8],
  /** How soon it has turned to whom he faces, and radians a second at most: he may run past right beside them. */ lock: [7, 3.6],
  /** At a sprint: degrees wider, share further off, share further ahead of him; and how soon. */ sprint: [5, 0.08, 0.64, 1.5],
  /** Share of a slope that it looks down, and up. */ slope: [0.5, 0.3],
  /** From a drop of so many metres on it looks down to where he will land, by so many radians at most: so far that this place, and his feet, are above these shares of the picture, from the top. And how soon, in the air and before the edge, and how soon it comes up again. */ fall: [1.5, 0.55, 0.85, 0.89], falls: [8, 4, 2.6],
  /** Closes up on him at m/s at most, and moves off again. */ close: 24, open: 3.4,
  /** Metres that it wants behind what it looks at. */ past: 0.8,
  /** Seconds that a post may stand between the two, or a wall that it is going up to look over. */ patience: [0.5, 0.6],
  /** Radians a second it turns out of a corner, with some room and with next to none, once it has found nothing better for so many seconds. */ corner: [1, 1.8, 0.35],
}
/** What the view needs from somebody, whoever he is: a character, a creature, a model of a game's own. */
type Walks = Entity & { eye?: number; height?: number; radius?: number; speed?: number; sprintSpeed?: number; swimming?: boolean; crouching?: boolean; model?: { visible: boolean }; mover?: { grounded: boolean; s: { height: number } }; player?: any; motion?: { name: string }; skills?: { state: string }; cues?: any; pivot?: any; runner?: any }
/** Where he is, as far as the view minds. rides: somebody or something else moves him. */
type Where = 'ground' | 'down' | 'air' | 'hold' | 'water' | 'rides'
/** Moves in which he has a hold on something: the view goes up and down with him. */
const HOLDS = new Set(['wall', 'hang', 'pull', 'climb', 'rope', 'rail', 'zip', 'glide'])
/** Where it looks for room: so many radians higher, one beside the other, and the place among them of where it would like to be; and so many round, at a few heights. The steepest it ever looks down. */
const RISE = [-0.36, -0.24, -0.12, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2], N = RISE.length, HOME = 3, ROUND = [0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7], AT = [0, 0.3, 0.7], STEEP = 1.38
const ALWAYS = () => true, NEVER = () => false
/** Radians that the view has to look down from so far away, if something so many metres under what it looks at and so many beyond it shall be no further from the middle of the picture than k times its distance. */
const needs = (down: number, on: number, far: number, k: number) => { const a = down - k * on, b = on + k * down, c = k * far / Math.sqrt(a * a + b * b); return c < 1 ? Math.acos(c) - Math.atan2(b, a) : -9 }
/** Metres a second to go so many metres in so many seconds, or as fast as it can still brake. */
const hurry = (far: number, time: number, brake: number) => far > 0 ? Math.max(far / time, Math.sqrt(2 * brake * far)) : 0
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _k = new Vector3()

/** A spring that does not swing: goes to a place that may move itself, by so much a second, and is as fast as that when it is there. */
export class Ease {
  x = 0; v = 0
  set(x: number) { this.v = 0; return this.x = x }
  to(at: number, rate: number, dt: number, going = 0) { const e = this.x - at + going * dt, w = this.v - going, c = w + rate * e, k = Math.exp(-rate * dt); this.v = (w - c * rate * dt) * k + going; return this.x = at + (e + c * dt) * k }
}

/** Carries on over a leap: what is left of it dies away. */
class Glide {
  private readonly was = new Vector3(); private readonly left = new Vector3()
  /** p has come here by its own ways; seen from a place that goes along with him it may have leapt. fast: m/s that it means to go. free: is there nothing in the way from where it was? */
  over(p: Vector3, at: Vector3, dt: number, fresh: boolean, fast: number, free: (from: Vector3, to: Vector3) => boolean, within: (p: Vector3) => boolean) {
    const { was, left } = this, x = p.x - at.x, y = p.y - at.y, z = p.z - at.z, d = Math.hypot(x - was.x, y - was.y, z - was.z); if (fresh) left.set(0, 0, 0); else if (d > 0.1 + (11 + fast) * dt) { _k.copy(p).add(left); if (free(_b.set(at.x + was.x, at.y + was.y, at.z + was.z).add(left), _k)) left.add(_b.set(was.x - x, was.y - y, was.z - z)); else left.set(0, 0, 0) }
    was.set(x, y, z); left.multiplyScalar(Math.exp(-14 * dt)); if (left.lengthSq() < 1e-4) return; p.add(left); if (within(p)) { p.sub(left); left.set(0, 0, 0) }
  }
}

export class Behind {
  // What he does.
  private on: Where = 'ground'; private y = 0; private tall = 1; private end: { t: number; y: number } | null = null
  // How high it looks: the feet it goes by, the ground he left, metres a second he goes up on foot, and its own place over his feet.
  private readonly feet = new Ease(); private level = 0; private climb = 0; private was = 0; private wet = false; private readonly head = new Ease(); private ducked = 0
  private readonly lead = new Vector3(); private quick = 0; private slope = 0; private readonly tilt = new Ease(); /** Radians that it looks down for a fall. */ private deep = 0; private toward = 0
  /** Seconds on his feet; radians a second it turns by itself. */ private free = 0; private spin = 0
  // In water. Does he dive? How much nearer it has come to him for that, 0..1; on which side of the surface the eye is, and metres that it is held off it.
  private dives = false; private near = 0; private side = 1; private off = 0; /** Radians it looks down on whoever swims at the surface, to see more of him than his head. */ private afloat = 0
  // Room: share of the distance it has and m/s it changes; radians higher for more of it, and where that shall go; the yaw it turns to; how long something has been between.
  private share = 1; private pull = 0; private readonly over = new Ease(); private up = 0; private goal = NaN; private wait = 0; private calm = 0; private kept = 1; /** Metres it looks past him, where a wall is right behind his back. */ private past = 0
  /** At that height nothing is in the way, nor on the way there: it goes over the top, or down before a tunnel, at its distance, without closing up first. */ private clears = false; private rises = false
  /** How far it can go at each height, where he is and where he will be in a moment; whose turn it is to be looked at again. */ private readonly now = new Float64Array(N); private readonly then = new Float64Array(N); private turnOf = 0
  // The search round about, a few looks on each picture: which come next, the best so far; what the best without turning is worth, and for how long that has been little.
  private j = 0; private other = -9; private otherWay = 0; private worth = 1; private poor = 0
  private who?: Entity; private thin = 0.18; private dist = 5; private readonly seat = new Vector3(); /** The middle of his chest. */ private readonly chest = new Vector3(); private readonly soon = new Vector3(); private readonly later = new Vector3(); /** His chest then. */ private readonly mid = new Vector3(); private readonly next = new Vector3(); /** He goes somewhere; metres that the eye can go from there, at its usual height, and half way there and there at the height it will have. */ private moves = false; private ahead = 0; private half = 0; private whole = 0; /** All that they can be. */ private wide = 0; private odd = false
  /** What is left of a leap of the eye, and of what it looks at, and where both were on the last picture, seen from his chest. */ private readonly eyes = new Glide(); private readonly looks = new Glide()
  // Two who fight: which shoulder it looks over, eased from -1 (left) to 1, how long the other one has been better, radians beside the line between them, and what lies between.
  /** 1 while its hero fights at close quarters. */ brawl = 0; private hand = 1; private handTo = 1; private narrow = 0; private open = 0; private readonly apart = new Vector3()
  constructor(private readonly rig: CameraRig) {}
  private catching = false; private readonly previous = new Vector3(); private readonly sight = new Vector3()

  /** A new line of sight can put the eye several metres away in a single picture.
   * Catch up along the face of an obstacle. A cut or a turn by hand takes effect at once. */
  private follow(p: Vector3, dt: number) {
    const { rig, previous } = this, step = _b.copy(p).sub(previous), far = step.lengthSq(), by = 22 * dt
    const moved = this.catching || far > (0.14 + 30 * dt) ** 2
    this.catching = false
    if (!rig.fresh && rig.idle > 0.06 && moved && dt > 0 && far > by * by && far < 64) {
      step.setLength(by)
      const next = _a.copy(previous).add(step)
      if (this.within(next, 0.13)) {
        const hit = rig.g.physics.sweep(previous, step, 0.13, { max: by + 0.02, ignore: this.who })
        if (hit) {
          const along = step.dot(hit.normal)
          next.addScaledVector(hit.normal, -along + (along < 0 ? 0.009 : -0.009))
        }
        if (this.within(next, 0.125)) {
          // In a corner there can still be room to rise or slide sideways.
          next.copy(previous)
          for (let i = 0; i < 3; i++) {
            next.setComponent(i, previous.getComponent(i) + step.getComponent(i))
            if (this.within(next, 0.125)) next.setComponent(i, previous.getComponent(i))
          }
        }
      }
      if (!this.within(next) && next.distanceToSquared(previous) > by * by * 0.2) { p.copy(next); this.catching = true }
    }
    if (!rig.fresh && this.within(p, 0.08) && !this.within(previous, 0.06)) { p.copy(previous); this.catching = true }
    previous.copy(p)
  }

  /** Places the eye for this picture. Gives degrees from top to bottom. */
  frame(dt: number, T: Walks, height: number | undefined, base: { distance: number; pitch: number; lag: number; lead: number }, fov: number): number {
    const { rig } = this, { g, o, aim, fresh, three: cam } = rig, at = T.drawnAt, v = T.vel, speed = Math.hypot(v.x, v.z), run = Math.max(2, T.speed ?? 5); this.read(T)
    const h = height ?? 1.5, quick = T.sprintSpeed ? clamp((speed - run) / Math.max(0.5, T.sprintSpeed - run), 0, 1.3) : 0; this.quick = fresh ? quick : damp(this.quick, quick, OPERATOR.sprint[3], dt)
    this.rise(dt, T, h); this.slopes(dt, T, speed, h, fresh ? rig.distance : Math.min(rig.distance, rig.focus))
    const long = (o.lead ?? base.lead) * (1 + OPERATOR.sprint[2] * this.quick) * Math.min(1, speed / run) / Math.max(0.3, speed); if (fresh) this.lead.set(0, 0, 0); else { const k = 1 - Math.exp(-2.5 * dt), s = speed > 0.3 ? long : 0; this.lead.x += (v.x * s - this.lead.x) * k; this.lead.z += (v.z * s - this.lead.z) * k }
    const to = _a.set(at.x + this.lead.x, this.feet.x + this.head.x, at.z + this.lead.z), A = rig.asks(to, _b.copy(at), fov, dt); fov = A.fov
    if (fresh) aim.copy(to); else { const k = 1 - Math.exp(-(o.lag ?? base.lag) * dt); aim.x += (to.x - aim.x) * k; aim.z += (to.z - aim.z) * k; aim.y = to.y } if (o.bounds) { aim.x = clamp(aim.x, o.bounds[0], o.bounds[2]); aim.z = clamp(aim.z, o.bounds[1], o.bounds[3]) }
    this.turn(dt, T, speed, run)

    const locked = rig.locked?.alive ? rig.locked : undefined, foe = (locked ?? (rig.rival?.alive ? rig.rival : undefined)) as Walks | undefined; this.brawl = damp(this.brawl, locked ? 1 : rig.duel, 2.6, dt)
    // Whoever runs towards the view needs more room before them, and so does whoever is fast.
    const way = rig.yaw + A.swing, tilt = A.tilt + (this.tilt.x + this.afloat) * (1 - A.firm), pitch = clamp(rig.pitch + tilt + 0.11 * this.brawl, -1.4, 1.3); this.toward = damp(this.toward, speed > 1 ? clamp(-(v.x * Math.sin(way) + v.z * Math.cos(way)) / Math.max(3, run)) : 0, 1.8, dt)
    // Of a swimmer one sees little, and of a diver less: it comes nearer.
    const near = this.dives ? 1 : this.on === 'water' ? 0.45 : 0; this.near = fresh ? near : damp(this.near, near, 2.4, dt); this.afloat = fresh ? 0 : damp(this.afloat, this.on === 'water' && !this.dives ? 0.16 : 0, 3, dt)
    let dist = rig.distance * (1 - 0.36 * this.near) * A.far * (1 + 0.16 * this.toward) * (1 + OPERATOR.sprint[1] * this.quick * (1 - this.brawl)) * (locked ? 1.2 : 1 + 0.14 * this.brawl), side = o.shoulder ?? 0, lift = 0
    if (foe && this.brawl > 0.01) { side = this.face(foe, o.shoulder, dist, way, dt); const giant = clamp((foe.height ?? 1.8) / 1.8 - 1, 0, 1.6) * this.brawl; dist *= 1 + 0.2 * giant; lift = 0.07 * giant } else { this.apart.multiplyScalar(fresh ? 0 : Math.exp(-4 * dt)); this.open = 0; if (o.shoulder === undefined) side = 0.62 * this.brawl * this.hand }
    const S = this.seat.copy(aim); if (side) { S.x -= Math.cos(rig.yaw) * side; S.z += Math.sin(rig.yaw) * side }

    let up = Math.min(1.3, pitch + lift), d = dist; if (o.collide !== false) { d = this.room(dt, T, way, up, dist); up = Math.min(STEEP, up + this.over.x) } fov += OPERATOR.sprint[0] * this.quick * (1 - this.brawl)
    const w = fresh ? rig.yaw + A.swing : way, c = Math.cos(up); cam.position.set(S.x - Math.sin(w) * c * d, S.y + Math.sin(up) * d, S.z - Math.cos(w) * c * d); this.surface(cam.position, dt)
    if (o.collide !== false) {
      _a.set(at.x, this.feet.x + this.head.x, at.z)
      this.eyes.over(cam.position, _a, dt, fresh, Math.abs(this.pull), this.open_, this.within)
      this.looks.over(S, _a, dt, fresh, 0, ALWAYS, NEVER)
      this.follow(cam.position, dt); d = cam.position.distanceTo(S)
      // Widen the view at the eye's actual distance.
      if (fov < 75) fov += 20 * clamp((Math.min(2.3, rig.distance * 0.6) - d) / 1.2)
    }
    // Too close to a wall behind it: look past the character instead of into its head.
    if (T.model) { const p = cam.position, r = T.radius ?? 0.4, high = clamp(p.y, this.y + r, this.y + (T.height ?? 1.8) * this.tall - 0.1); T.model.visible = (p.x - at.x) ** 2 + (p.y - high) ** 2 + (p.z - at.z) ** 2 > (r + 0.3) ** 2 }
    const floor = g.terrainHeight?.(cam.position.x, cam.position.z); if (floor !== undefined && cam.position.y < floor + 0.35) cam.position.y = floor + 0.35
    cam.lookAt(_k.copy(S).add(this.apart))
    // Close above him it looks down at him, not past him.
    if (d < 2.4) { const q = this.chest, e = cam.position, on = (q.x - e.x) * Math.sin(w) + (q.z - e.z) * Math.cos(w), dip = (Math.atan2(e.y - q.y, Math.max(0.1, on)) - up) * Math.min(1, 2.4 - d) * 0.7; if (dip > 0) cam.rotateX(-dip) }
    // Very close to a wall a few centimetres can turn the view through a
    // right angle. Ease that correction without changing how the stick steers.
    if (o.collide !== false) {
      const f = cam.getWorldDirection(_d), last = this.sight
      if (!fresh && rig.idle > 0.1 && (d < 3 || this.catching) && dt > 0) {
        const angle = f.angleTo(last), max = (d < 2.8 ? 8 : 5.8) * dt
        if (angle > max && angle < 1.4) { last.lerp(f, max / angle).normalize(); cam.lookAt(_a.copy(cam.position).add(last)) }
        else last.copy(f)
      } else last.copy(f)
    }
    rig.focus = d; return fov
  }

  /** Where he is, and what comes next. People say so in their cue, others are asked what stands in them. */
  private read(T: Walks) {
    const q = T.cues?.now, M = T.mover, S = T.skills?.state ?? ''; this.y = T.drawnAt.y + (q && !T.parent ? T.pivot.position.y : 0)
    this.on = T.parent || !M ? 'rides' : T.swimming ? 'water' : HOLDS.has(S) || q?.on === 'hold' ? 'hold' : M.grounded ? q?.on === 'down' ? 'down' : 'ground' : 'air'
    const w = this.on === 'water' ? q?.water : undefined, name = T.motion?.name; this.dives = !!w && w.bed + w.depth - this.y > (this.dives || T.vel.y < -0.5 ? 0.5 : 0.9) && name !== 'plunge_in' && name !== 'dive_in'
    this.tall = this.on === 'water' ? this.dives ? 0.2 : 0.4 : q ? q.tall : T.runner ? M!.s.height / T.runner.b.full : 1; this.end = this.on === 'air' && !S && q ? q.landing : null
  }

  // ---- how high it looks ----
  /** Right at the surface one sees neither what is over the water nor what is under it. The eye is well above or well below, and goes from the one to the other at once. */
  private surface(p: Vector3, dt: number) {
    const W = this.rig.g.water, u = W?.depth(p.x, p.z) > 0 ? p.y - W.height(p.x, p.z) : 9; if (this.rig.fresh) this.side = u < 0 ? -1 : 1; else if (u * this.side < -0.12) this.side = -this.side
    const to = this.side * Math.max(0.3, u * this.side) - u; this.off = this.rig.fresh || dt <= 0 ? to : damp(this.off, Math.abs(u) < 9 ? to : 0, 14, dt); p.y += this.off
  }
  private rise(dt: number, T: Walks, h: number) {
    const { feet, y, on } = this, [hop, over, under] = OPERATOR.hop, [other, before] = OPERATOR.landing, { fresh } = this.rig, vy = T.vel.y; let want = y, going = 0
    // Seen from high above, whoever leaps comes at the eye: there it goes up with him all the way.
    const part = lerp(hop, 1, smooth(0.55, 1.05, this.rig.pitch + this.over.x + this.tilt.x))
    // In the water his place is that of his hips, on land that of his feet: what it looks at stays where it was.
    if (!fresh && T.cues && (on === 'water') !== this.wet) { const by = y - this.was - vy * dt; feet.x += by; this.head.x -= by; this.level += by }
    if (fresh || Math.abs(y - feet.x) > 14) { feet.set(this.level = y); this.climb = 0 }
    else if (on === 'air' || on === 'water') {
      // Whoever goes under and comes up again is seen from above meanwhile: only with a diver it goes down.
      const L = this.end, wet = on === 'water', low = wet ? over : under; if (wet) this.level = this.wet ? damp(this.level, y, this.dives ? 8 : 1.2, dt) : y; else if (L && L.t < before && Math.abs(L.y - this.level) > other) this.level = L.y
      // In the middle of its zone he may move about in the picture; at its rim he takes it along.
      const u = y - this.level, out = u > over ? u - over : u < -low ? u + low : 0; want = this.level + part * (u - out) + out; going = vy * (out ? 1 : part)
    } else {
      const s = dt > 0 ? (y - this.was) / dt : 0; if (Math.abs(y - this.was) < 0.35) this.climb = damp(this.climb, clamp(s, -12, 12), 10, dt); going = this.climb; this.level = y
    }
    if (on === 'air') this.climb = 0; this.wet = on === 'water'; this.was = y; if (dt > 0) feet.to(want, OPERATOR.high, dt, going)
    // Down with whoever ducks: at once with a crouch and a slide, for they go under something; a roll is over before the view could follow.
    const H = T.height ?? 1.8, low = this.tall < 0.95, tall = low && (this.ducked += dt) < OPERATOR.duck[1] && on !== 'water' && !T.crouching && T.skills?.state !== 'slide' ? 1 : this.tall; if (!low) this.ducked = 0; const to = Math.min(h * tall, Math.max(0.2, H * tall - 0.2)); if (fresh) this.head.set(h); else if (dt > 0) this.head.to(to, T.skills?.state === 'slide' ? 9 : OPERATOR.duck[0], dt)
  }
  /** Down a slope it looks down, up a slope a little up; over an edge and in a deep fall to where he will land. */
  private slopes(dt: number, T: Walks, speed: number, height: number, dist: number) {
    const { rig, on } = this, v = T.vel, [air, edge, back] = OPERATOR.falls; if (rig.fresh) this.slope = this.deep = this.tilt.set(0)
    if ((on === 'ground' || on === 'down') && speed > 1.2) this.slope = damp(this.slope, clamp(this.climb / speed, -1.2, 1.2) * (v.x * Math.sin(rig.yaw) + v.z * Math.cos(rig.yaw)) / speed, 4, dt); else if (on !== 'air') this.slope = damp(this.slope, 0, 0.7, dt)
    const a = Math.atan(-this.slope), own = a * OPERATOR.slope[a > 0 ? 0 : 1], sails = T.skills?.state === 'glide', flies = on === 'air' || sails, want = clamp(this.fate(T, speed, height, dist, sails) - rig.pitch - Math.max(0, own), 0, OPERATOR.fall[1])
    // What it has seen of the fall it keeps until he is down.
    this.deep = flies ? Math.max(this.deep, want) : want; if (dt > 0) this.tilt.to(own + this.deep, own + this.deep < this.tilt.x ? back : flies ? air : edge, dt)
  }
  /** How far down it has to look, in radians, so that the place where he comes down is in the picture and he does not sink out of it, if that place is far below. In a flight it is known; under a cloth it is the ground before him; on foot it is what lies behind the edge that he runs at: so it looks over that before he is in the air. */
  private fate(T: Walks, speed: number, height: number, dist: number, sails: boolean): number {
    const { rig, on, y, end } = this, v = T.vel, P = rig.g.physics, [least, , low, feet] = OPERATOR.fall, k = Math.tan(rig.three.fov * Math.PI / 360) * 2, at = T.drawnAt, sin = Math.sin(rig.yaw), cos = Math.cos(rig.yaw), top = this.feet.x + height; let t = 0, floor = y
    if (end) { t = end.t; floor = end.y } else if (on === 'air' ? v.y < -13 : sails || on === 'ground' && speed > 1.5) {
      t = sails ? 0.6 : 0.35; const x = at.x + v.x * t, z = at.z + v.z * t; floor = P.dirty ? y : Math.max(P.ground(x, z, y + 0.5, T)?.y ?? y - 9, (rig.g as any).water?.height?.(x, z) ?? -Infinity); if (!sails) t += Math.sqrt(Math.max(0, y - floor) / 14.5)
    }
    const deep = Math.max(this.level, y) - floor; if (deep < least) return 0; const ahead = (v.x * sin + v.z * cos) * t - (rig.aim.x - at.x) * sin - (rig.aim.z - at.z) * cos
    // The view comes after him: so much he will have sunk in it at the most.
    return Math.max(needs(top - floor, ahead, dist, k * (low - 0.5)), needs(height + Math.min(deep, OPERATOR.hop[2] + 0.5), -Math.hypot(rig.aim.x - at.x, rig.aim.z - at.z), dist, k * (feet - 0.5)))
  }

  // ---- turning ----
  private turn(dt: number, T: Walks, speed: number, run: number) {
    const { rig, on } = this, { o, locked } = rig, v = T.vel, steady = on !== 'air' && on !== 'hold' && on !== 'down' && T.motion?.name !== 'skid'; this.free = steady ? this.free + dt : 0
    if (locked?.alive) {
      const p = locked.drawnAt, x = p.x - rig.aim.x, z = p.z - rig.aim.z, to = Math.atan2(x, z) + this.hand * this.open, [soon, most] = OPERATOR.lock, off = -angleTo(rig.yaw, to), c = this.spin + soon * off, k = Math.exp(-soon * dt)
      if (rig.fresh) { rig.yaw = wrapAngle(to); this.spin = 0 } else { rig.yaw = wrapAngle(rig.yaw + clamp((off + c * dt) * k - off, -most * dt, most * dt)); this.spin = clamp((this.spin - c * soon * dt) * k, -most, most) }
      rig.pitch = damp(rig.pitch, clamp(0.3 - (p.y - rig.aim.y) * 0.05, 0.05, 0.7), 3, dt); return
    }
    const [ground, look] = OPERATOR.after, may = o.turn === false ? 0 : clamp((this.free - ground) / 0.3); let want = 0
    // The further he runs to the side, the more: straight away from it and straight towards it there is nothing to turn.
    if (speed > 1.5) want = Math.sin(angleTo(rig.yaw, Math.atan2(v.x, v.z))) * this.own(T) * Math.min(1.2, speed / run) * clamp(rig.idle - look)
    if (this.goal === this.goal) { const [some, none] = OPERATOR.corner; want += clamp(angleTo(rig.yaw, this.goal) * 2.5, -1, 1) * lerp(some, none, clamp((1.9 - this.dist * this.share) / 1.2)) * clamp((rig.idle - 0.5) * 2) }
    // It sets out softly, and stops at once where he leaves the ground.
    this.spin = rig.fresh ? 0 : damp(this.spin, want * may, may ? 4 : 20, dt); rig.yaw = wrapAngle(rig.yaw + this.spin * dt)
  }
  /** How fast it comes round by itself for what this player has in the hands. */
  private own(T: Walks): number { const p = T.player, [keys, glass] = OPERATOR.turn; if (!p || !p.local || p.bot) return keys; return p.device === 'touch' ? glass : p.device === 'keyboard' && performance.now() - this.rig.g.inputs.devices.keys.movedAt < OPERATOR.after[2] * 1000 ? 0 : keys }

  // ---- room ----
  /** Metres that the eye can go away from a place, round to a yaw and up by so many radians. */
  private clear(from: Vector3, way: number, up: number): number { const c = Math.cos(up); return this.rig.g.physics.room(from, _d.set(-Math.sin(way) * c, Math.sin(up), -Math.cos(way) * c), this.thin, this.dist, this.who) }
  /** The same, if from there it shall see him too: what it looks at may lie before him, and a wall between the two. */
  private sees(from: Vector3, him: Vector3, way: number, up: number): number {
    const f = this.clear(from, way, up), x = from.x - him.x, z = from.z - him.z; if (x * x + z * z < 0.06) return f
    const p = this.towards(way, up), k = this.shown(from, him, p, f); return k > 0.999 ? f : f > 1.3 && this.shown(from, him, p, 1.3) > 0.999 ? 1.3 : f * k
  }
  /** How much of the way to him is free, from so far along a line. */
  private shown(from: Vector3, him: Vector3, p: Vector3, f: number): number { const l = _k.copy(from).addScaledVector(p, f).sub(him).length(); return l < 0.2 ? 1 : Math.min(1, this.rig.g.physics.room(him, _k.divideScalar(l), this.thin, l, this.who) / (l - 0.02)) }
  /** Metres that something may go from a place, and still stand clear there: what touches a wall cannot be moved away from it. */
  private reach(from: Vector3, dir: Vector3, max: number): number { return max > 0 ? Math.min(max, Math.max(0, this.rig.g.physics.room(from, dir, this.thin, max + 0.04, this.who) - 0.04)) : 0 }
  /** Metres that it lacks behind a place. */ private short(at: Vector3, way: number) { return OPERATOR.past - this.reach(at, _k.set(-Math.sin(way), 0, -Math.cos(way)), OPERATOR.past) }
  /** Moves a place on, the way the view looks. */ private shift(at: Vector3, way: number, by: number) { if (by > 0.01) { _k.set(Math.sin(way), 0, Math.cos(way)); at.addScaledVector(_k, this.reach(at, _k, by)) } }
  /** Is it only a post, a sign, a beam? Then he is seen close beside it on both sides, or over and under it. */
  private slight(from: Vector3, way: number, up: number, near: number): boolean {
    if (near < 1.1 || this.clear(from, way, up) > near + 0.1 /* something hides him from there, but nothing on this line */) return false; const a = Math.asin(1 / near), far = Math.min(this.dist, near + 1) - 0.02; return this.clear(from, way + a, up) >= far && this.clear(from, way - a, up) >= far || this.clear(from, way, up + a) >= far && this.clear(from, way, up - a) >= far
  }
  /** Where he will be in a moment counts as well, so that it is on its way before a wall comes between: half of that, and all of it. */
  private foresee(own: Vector3, v: Vector3, way: number, base: number) {
    const { soon, later, mid, next, seat: S } = this, y = this.on === 'hold' ? clamp(this.feet.v, -3, 3) /* whoever lets himself down stops where his hands hold */ : this.feet.v, fast = Math.hypot(v.x, y, v.z), moves = this.moves = fast > 0.2
    if (moves) later.copy(own).addScaledVector(_k.set(v.x / fast, y / fast, v.z / fast), this.reach(own, _k, fast * 0.3)); else later.copy(S)
    next.copy(moves ? later : own); mid.copy(own).add(next).multiplyScalar(0.5); if (moves) this.shift(later, way, this.short(later, way)); soon.copy(S).add(later).multiplyScalar(0.5)
    // A clear path from where the view leads him can still hide him behind a lid or a low wall.
    this.ahead = moves ? Math.min(this.sees(later, next, way, base), this.sees(soon, mid, way, base)) : this.dist
  }
  private room(dt: number, T: Walks, way: number, base: number, dist: number): number {
    const { rig, seat: S, over } = this, { fresh, o } = rig, P = rig.g.physics, v = T.vel, p = T.drawnAt; this.who = T; this.thin = Math.min(0.18, (T.radius ?? 0.4) * 0.8); this.dist = dist
    // What it looks at may lag behind him or lie beside him: it must not be on the other side of a wall, nor so close to one that the eye cannot leave it.
    const own = this.chest.set(p.x, this.y + Math.min(this.head.x, Math.max(0.2, (T.height ?? 1.8) * this.tall - 0.2)), p.z); if (P.room(own, _k.set(0, 1, 0), this.thin, 0.02, T) < 0.02) this.thin = 0.07 /* in a crack */
    const x0 = S.x - own.x, y0 = S.y - own.y, z0 = S.z - own.z, gap = Math.hypot(x0, z0); S.copy(own); if (gap > 1e-4) { const k = this.reach(own, _k.set(x0 / gap, 0, z0 / gap), gap) / gap; this.kept = fresh || k < this.kept ? k : damp(this.kept, k, 5, dt); S.addScaledVector(_k.set(x0, 0, z0), this.kept) }
    S.y += Math.sign(y0) * this.reach(S, _k.set(0, Math.sign(y0), 0), Math.abs(y0))
    // With a wall right at his back it looks a little past him: the eye has to stand somewhere, and he is seen in the lower half.
    const tightly = this.short(S, way); this.past = fresh ? tightly : damp(this.past, tightly, tightly > this.past ? 12 : 5, dt); this.shift(S, way, this.past)
    // In the open every second look ahead is enough.
    const { soon, later, mid, next } = this, looks = fresh || this.calm < 0.3 || (this.odd = !this.odd); if (looks) this.foresee(own, v, way, base); const { moves } = this
    let up = Math.min(STEEP, base + over.x), d = this.share * dist, f0 = this.sees(S, own, way, up); const turns = o.turn !== false && !rig.locked

    // ---- squeezed, it looks for a better place: higher up, and where that is not enough round to the side, while the player does not turn the view ----
    const tight = Math.min(Math.abs(over.x) < 0.02 ? f0 : this.clear(S, way, base), this.ahead) <= Math.min(dist * 0.7, 3), first = this.calm > 0 || fresh; this.calm = tight ? 0 : this.calm + dt
    if (tight) { if (first || !this.turnOf) this.look(S, own, way, base, this.now); if (first || this.turnOf) this.look(moves ? later : S, next, way, base, this.then); this.turnOf ^= 1; this.higher(moves ? later : S, way, base) }
    if (fresh) {
      this.poor = this.wait = this.pull = 0; this.goal = NaN; if (!tight) this.up = 0; else if (turns && o.yaw === undefined && this.worth < 0.45) { this.j = 0; while (!this.rounder(S, way, base, T, 0)); if (this.goal === this.goal) { rig.yaw = wrapAngle(rig.yaw + angleTo(way, this.goal)); way = this.goal; this.goal = NaN; this.look(S, own, way, base, this.now); this.then.set(this.now); this.higher(S, way, base) } }
      over.set(this.up); up = Math.min(STEEP, base + over.x); return (this.share = Math.max(0.12, this.sees(S, own, way, up) - 0.05) / dist) * dist
    }
    // Back to where it was, if nothing stands in that way: the roof of a tunnel that he has just left.
    if (this.calm > (this.on === 'air' || this.on === 'hold' ? 1.2 /* between two walls he will be at the other one in a moment */ : 0.35) && this.up) { if (this.clear(S, way, base + over.x * 0.3) < d - 0.05 || this.clear(S, way, base + over.x * 0.65) < d - 0.05) this.calm = 0.2; else { this.up = 0; this.worth = 1 } }
    this.poor = tight && this.worth < 0.45 ? this.poor + dt : tight && this.up > 0.7 ? this.poor + dt * 0.3 /* from straight above one sees little */ : 0; if (!this.poor) { this.goal = NaN; this.j = 0 } else if (turns && rig.idle > 0.5 && this.poor > OPERATOR.corner[2]) for (let n = 0; n < 5 && !this.rounder(soon, way, base, T, Math.hypot(v.x, v.z)); n++);
    // Go over a close obstacle while there is still room, especially at a bank.
    if (tight && this.up > 0.1) {
      const bank = this.on === 'water' && this.up > 0.3
      if ((bank || f0 < 1.8 || d < 2.35) && this.clear(S, way, STEEP) > (bank ? 1.6 : 2.3)) this.up = STEEP - base
    }
    const go = this.up - over.x; if (looks || tight) { this.half = moves ? this.sees(soon, mid, way + this.spin * 0.15, Math.min(STEEP, up + go * 0.4)) : f0; this.whole = moves ? this.sees(later, next, way + this.spin * 0.3, Math.min(STEEP, up + go * 0.8)) : f0; this.wide = dist - 0.001 }
    const f1 = this.half >= this.wide ? dist : this.half, f2 = this.whole >= this.wide ? dist : this.whole
    if (dt > 0) over.to(this.up, d < 2.3 && go > 0 ? 13 : this.calm ? 3 : this.clears ? f0 < d - 0.05 ? 12 : 9 : clamp(4.5 / Math.abs(go), 5, 12), dt)

    // Use the pitch of this picture for the last clearance check.
    const raised = Math.min(STEEP, base + over.x)
    if (Math.abs(raised - up) * d > 0.003) { up = raised; f0 = this.sees(S, own, way, up) }
    // ---- how close ----
    const close = clamp((1.7 - d) / 0.7) /* on top of him it sees nothing: away from there it goes faster */, near = f0 < d ? f0 : f1 < d ? f1 : f2, brief = near < d && this.slight(f0 < d ? S : f1 < d ? soon : later, way, up, near), rises = this.rises = tight && this.clears && Math.abs(go) > 0.05 && Math.min(f0, f1, f2) < (base + this.up < 1.15 ? 2.6 : 1.25) /* so near it would see little; but from straight above it sees no more */ && !(f1 < d && this.within(_k.copy(soon).addScaledVector(this.towards(way, Math.min(STEEP, up + go * 0.2)), d), 0.35)); let need = 0
    this.wait = f0 < d - 0.05 ? this.wait + dt : Math.max(0, this.wait - dt)
    if (f0 < d && this.wait > (rises ? OPERATOR.patience[1] : brief ? OPERATOR.patience[0] : 0)) need = (d - f0 + 0.05) / 0.07
    // In time, and braking late: whoever goes the slower the nearer he is comes too late.
    if (!brief && !rises || f1 > 1.8 && f2 > 1.8) need = Math.max(need, hurry(d - f1, 0.15, 90), hurry(d - f2, 0.3, 35))
    // When ducking under something that has started to fall, get to his
    // side of it before it cuts across the line of sight.
    if (over.x < -0.04 && d > 2.5 && up < 0.8 && f0 > d - 0.12) {
      _k.copy(S); _k.y += 0.45
      const hit = P.ray(_k, this.towards(way, up), { max: d + 0.32, ignore: T }), e = hit?.entity
      if (hit && hit.dist > 1.65 && e?.body?.kind === 'kinematic' && e._p0.y - e.pos.y > 0.003) need = Math.max(need, hurry(d - hit.dist + 0.32, 0.1, 90))
    }
    this.pull = need > 0 ? damp(this.pull, -Math.min(need, OPERATOR.close), 30, dt) : damp(this.pull, clamp((Math.min(f0, f1, f2) - d) * lerp(2.4, 6, close), 0, OPERATOR.open * (1 + 1.5 * close)), this.pull < 0 ? 16 : lerp(4, 14, close), dt)
    d = clamp(d + this.pull * dt, 0.12, dist); if (need <= 0 && d > dist - 0.02 && Math.min(f0, f1, f2) >= dist) { d = dist; this.pull = Math.min(0, this.pull) }
    // What stands in the way pushes it along; and never does it go by way of the inside of a wall.
    if (!brief && !rises && d > f0 - 0.05 && d < f0 + 0.35) d = Math.max(0.12, f0 - 0.05); else if (f0 < d && this.within(_k.copy(S).addScaledVector(this.towards(way, up), d))) { d = Math.max(0.12, f0 - 0.05); this.pull = 0 }
    this.share = d / dist; return d
  }
  private readonly within = (p: Vector3, r = 0.12): boolean => this.rig.g.physics.overlap(p, r).some((e: any) => e !== this.who && e.body?.kind !== 'dynamic' && !e.mover)
  private readonly open_ = (from: Vector3, to: Vector3) => { const l = _d.copy(to).sub(from).length(); return l < 1e-4 || this.rig.g.physics.room(from, _d.divideScalar(l), this.thin * 0.8, l, this.who) >= l - 0.01 }
  private towards(way: number, up: number) { const c = Math.cos(up); return _d.set(-Math.sin(way) * c, Math.sin(up), -Math.cos(way) * c) }
  /** How far the eye can go at each height. */
  private look(from: Vector3, him: Vector3, way: number, base: number, out: Float64Array) { for (let i = 0; i < N; i++) { const p = base + RISE[i]; out[i] = p > -0.5 && p < STEEP + 0.1 ? this.sees(from, him, way, Math.min(STEEP, p)) : 0 } }
  /** What it is worth to look from there, if it has to go so many radians up and round for it: it counts how far the eye is from him then, and right at his body it sees nothing. */
  private value(far: number, way: number, pitch: number, up: number, round: number) { const p = this.towards(way, pitch), q = this.chest, S = this.seat, s = Math.hypot(S.x + p.x * far - q.x, S.y + p.y * far - q.y, S.z + p.z * far - q.z); return Math.min(1, s / Math.min(this.dist, 4.2)) - Math.max(0, 1.3 - s) * 0.5 - Math.abs(up) * 0.3 - Math.abs(round) * 0.2 }
  /** Takes the best height, both for now and for then, when what it looks at is at a place. What stands in the way there counts against it. */
  private higher(from: Vector3, way: number, base: number) {
    const { now, then } = this, far = (i: number) => Math.min(now[i], then[i]); let at = 0, best = -9, to = HOME; for (let i = 1; i < N; i++) if (Math.abs(RISE[i] - this.over.x) < Math.abs(RISE[at] - this.over.x)) at = i
    for (const step of [1, -1]) for (let i = at + (step < 0 ? step : 0), least = Infinity; i >= 0 && i < N; i += step) {
      const f = far(i), u = RISE[i]; if (f > 0) { const q = this.value(f, way, Math.min(STEEP, base + u), u, 0) + (u === this.up ? 0.04 : 0) - (least < 0.8 * Math.min(f, far(at)) ? 0.2 : 0); if (q > best) { best = q; to = i } } if (i !== at) least = Math.min(least, f)
    }
    // Whoever leaps to and fro between two walls is seen from above until he is through: from behind, each of them would push it at him. And where he runs into something no height is worth much in a moment: it does not come down for that.
    const flies = this.on === 'air' || this.on === 'hold'
    if ((flies || best < 0.1) && RISE[to] < this.up) { let k = N - 1; while (k > to && RISE[k] > this.up + 0.02) k--; if (flies && far(k) > 1.6 || far(k) > far(to) - 0.3) { best = this.value(far(k), way, Math.min(STEEP, base + RISE[k]), RISE[k], 0); to = k } }
    this.up = RISE[to]; this.worth = best; this.clears = far(to) > 0.8 * this.dist && this.open_(this.rig.three.position, _a.copy(from).addScaledVector(this.towards(way, Math.min(STEEP, base + RISE[to])), this.dist))
  }
  /** Tries one more place beside him. Where it is much better there than here it turns to it. */
  private rounder(from: Vector3, way: number, base: number, T: Walks, speed: number): boolean {
    const y = ROUND[Math.floor(this.j / AT.length)], u = AT[this.j % AT.length]; if (!this.j) this.other = -9
    if (base + u < STEEP) { const go = speed > 1.5 ? Math.abs(angleTo(way + y, Math.atan2(T.vel.x, T.vel.z))) * 0.05 : 0, same = this.goal === this.goal && Math.abs(angleTo(way + y, this.goal)) < 0.35, q = this.value(this.clear(from, way + y, base + u), way + y, base + u, u, y) - go + (same ? 0.1 : 0); if (q > this.other) { this.other = q; this.otherWay = way + y } }
    if (++this.j < ROUND.length * AT.length) return false; this.j = 0; this.goal = this.other > Math.min(this.worth, 0.6) + 0.12 ? wrapAngle(this.otherWay) : NaN; return true
  }

  // ---- two who fight ----
  /**
   * Neither may hide the other. The eye goes so far to the side that their outlines part, and looks at a place between them, higher the taller the foe is.
   * Gives the metres to the side, to the right above 0.
   */
  private face(foe: Walks, own: number | undefined, dist: number, way: number, dt: number): number {
    const { rig } = this, { aim, fresh, locked } = rig, at = foe.drawnAt, tall = foe.height ?? 1.8, wide = Math.max(foe.radius ?? 0.45, tall * 0.2), ahead = Math.max(1.4, (at.x - aim.x) * Math.sin(way) + (at.z - aim.z) * Math.cos(way)), ease = (l: number) => fresh ? 1 : 1 - Math.exp(-l * dt)
    // Seen from the eye, the middle of the hero and that of the foe must lie as far apart as half of the one and most of the half of the other. A step to the side does it while there is room between the two; at arm's length a locked view turns round them as well.
    const gap = 0.42 / dist + 0.75 * wide / (dist + ahead), most = (dist * (dist + ahead)) / ahead, need = clamp(gap * most, 0.62, 1.7), P = rig.g.physics, room = (k: number) => P.room(aim, _k.set(-Math.cos(way) * k, 0, Math.sin(way) * k), 0.2, need, rig.target as Entity)
    this.open += ((locked ? Math.asin(clamp((gap - need / most) * (dist + ahead) / ahead, 0, 0.6)) : 0) - this.open) * ease(2.2)
    if (own === undefined && (fresh || (this.narrow += room(this.handTo) < need * 0.6 && room(-this.handTo) > need * 0.8 ? dt : -this.narrow) > 0.5)) { if (room(this.handTo) < need * 0.6 && room(-this.handTo) > need * 0.8) this.handTo = -this.handTo; this.narrow = 0 } // a wall at this shoulder: over the other one
    this.hand += (this.handTo - this.hand) * ease(2.4); const between = _k.set(at.x - aim.x, Math.max(0, tall * 0.55 - 1.1), at.z - aim.z).multiplyScalar(0.3 * this.brawl); if (between.length() > 2.6) between.setLength(2.6); this.apart.lerp(between, ease(3.5))
    return own ?? need * this.hand * this.brawl
  }
}
