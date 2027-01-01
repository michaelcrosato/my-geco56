// The view from behind somebody on foot, as a careful operator with a crane would lead it. He knows what comes next, and goes by that. A hop
// that ends where it began he lets pass; a landing higher up or further down he meets in time. Whoever runs fast is given room, and down a
// slope he looks down it. What is small he lets pass before the lens. Before a wall comes between the two he has closed up; out of a corner
// he goes over the top, and turns only where that does not help, for as the view turns, the stick in the player's hand means another way. So
// he never turns by himself while somebody flies, holds on to something or skids, nor just after. Only whoever runs towards him sees nothing
// of what comes: for him he stands back, looks down at the ground ahead, and goes round by and by to the side with more room. Whoever stops
// where he is hidden is not left there: after a moment he looks for a place from which one sees him, goes there once, gently, and keeps still.
// All of it runs in frames and is seen on this machine only: rules hear of a camera by nothing but its yaw and its pitch.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { Gate } from '../physics/gates'
import type { Physics } from '../physics/physics'
import { angleTo, clamp, damp, lerp, smooth, wrapAngle } from '../core/math'
import type { CameraRig } from './camera'

/** Metres, seconds, radians; rates are 1/s. It is read on every frame, so it may be changed while playing. */
export const OPERATOR = {
  /** Share of a hop that the picture goes along with, and how many metres above and below the ground he left it goes along with all of it. */ hop: [0.35, 2.2, 0.8],
  /** A landing so much higher or lower is another one: the picture sets out for it so many seconds before. */ landing: [0.6, 0.25],
  /** Seconds for which something small may hide him, and metres that must be left between the two for the eye if it cannot look over it. */ small: [0.35, 1.7],
  /** What hides him for no more than so many seconds passes before the lens, however large it is; and if it is so close to him that the eye would have to get into his face to look past it. */ blink: [0.4, 0.65],
  /** How soon it is as high as it wants to be, and down with somebody who has ducked for so many seconds. */ high: 8, duck: [5, 0.25],
  /** Radians a second it comes round behind him at a run: for keys and controllers, and for thumbs on glass, which have more to do. */ turn: [0.9, 1.4],
  /** That needs so many seconds on his feet, and since the player looked about himself. Whoever has used the mouse in the last so many seconds turns the view alone. */ after: [0.5, 1.2, 8],
  /** How soon it has turned to whom he faces, and radians a second at most: he may run past right beside them. */ lock: [7, 3.6],
  /** At a sprint: degrees wider, share further off, share further ahead of him; and how soon. */ sprint: [5, 0.08, 0.64, 1.5],
  /** Whoever runs towards the view sees little of what comes: then it stands so much further off, looks down so many radians more, and looks so many seconds of his way further ahead of him. */ towards: [0.2, 0.18, 0.3],
  /** That begins after so many seconds of it, and is all there so many later: whoever only runs in a circle does not make the picture breathe. */ faces: [0.4, 0.5],
  /** And after so many seconds of it, it comes round to the side where there is more room, slowly at first and all the way so many seconds later: radians a second. */ round: [0.7, 1.3, 0.55],
  /** Share of a slope that it looks down, and up. */ slope: [0.5, 0.3],
  /** From a drop of so many metres on it looks down to where he will land, by so many radians at most: so far that this place, and his feet, are above these shares of the picture, from the top. And how soon, in the air, and before the edge or under a cloth, and how soon it comes up again. */ fall: [1.5, 0.55, 0.85, 0.89], falls: [8, 4, 2.6],
  /** Under a cloth there is a world to look at: down to where that ends it looks by so many radians at most, and only in the last so many seconds: the horizon stays in the picture. */ sails: [0.2, 2.6],
  /** While he swings on something it looks at a calm place under that: shares of his ups and downs and of his to and fro that it goes along with, share further off, and how soon it is there and back with him. */ swing: [0.15, 0.3, 0.14, 2.6, 3.4],
  /** Closes up on him at m/s at most, and moves off again. */ close: 24, open: 3.4,
  /** Radians a second it comes round behind him at most, at the press of a button, and metres of room that it wants there: with a wall at his back it stops beside him. */ home: [16, 2.4],
  /** Metres that it wants behind what it looks at. */ past: 0.8,
  /** Seconds that a post may stand between the two, or a wall that it is going up to look over. */ patience: [0.5, 0.6],
  /** Radians that it looks down by itself without a second thought. What is steeper has to be worth it, until it has been squeezed for so many seconds, as in a pit or in a lane; and so many later it goes straight above him if that helps. */ steep: [0.8, 0.5, 0.9],
  /** Radians a second that it rises or sinks at most to look past something: while he is on his feet, and while he hangs, swims or flies. */ rise: [1.6, 2.6],
  /** Two who greet, hug or help each other it sees from so many radians round, and by such a share nearer; radians a second it goes there at most, and back. */ beside: [0.85, 0.16, 1.4, 0.9],
  /** Whoever goes no faster than so many m/s stands or strolls. If less than such a share of him shows for so many seconds while he stands, or while he strolls, it looks for a place from which he is seen; and if it looks down on him by more than so many radians while he stands. */ lost: [2.4, 0.42, 0.35, 0.8, 1.15],
  /** Seconds in which it goes there, a small step and a long way, and radians a second at most: while he is seen, and while he is not. Only for somebody who is hidden it goes round him. */ finds: [0.55, 1.1, 1.2, 3],
  /** Radians a second it turns out of a corner, with some room and with next to none, once it has found nothing better for so many seconds; at once if no height is of any use, but not for a mouse. If he stops meanwhile and is in sight, it goes on only if no more than so many radians are left. */ corner: [1, 1.8, 0.35, 0.8], /** And at most, where it swings round a corner after him. */ wide: 2.5,
}
/** What the view needs from somebody, whoever he is: a character, a creature, a model of a game's own. */
type Walks = Entity & { hiding?: unknown; eye?: number; height?: number; radius?: number; speed?: number; sprintSpeed?: number; swimming?: boolean; crouching?: boolean; model?: { visible: boolean }; mover?: { grounded: boolean; s: { height: number } }; player?: any; motion?: { name: string; t: number }; skills?: { state: string }; cues?: any; pivot?: any; runner?: any }
/** Where he is, as far as the view minds. rides: somebody or something else moves him. */
type Where = 'ground' | 'down' | 'air' | 'hold' | 'water' | 'rides'
/** Moves in which he has a hold on something: the view goes up and down with him. */
const HOLDS = new Set(['wall', 'hang', 'pull', 'climb', 'rope', 'rail', 'zip', 'glide'])
/** Where it looks for room: so many radians higher, one beside the other, and the place among them of where it would like to be; and so many round, at a few heights. The steepest it ever looks down. */
const RISE = [-0.36, -0.24, -0.12, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2], N = RISE.length, HOME = 3, ROUND = [0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7], AT = [0, 0.3, 0.7], STEEP = 1.38
/** Where it looks for somebody who is hidden, in radians round him and up: first over the top and under what hangs there, then round to both sides; and from which shares of its distance. */
const OVER = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, -0.12, -0.24, -0.36], FROM = [...OVER.map((u) => [0, u] as const), ...[0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, Math.PI].flatMap((a) => [0, 0.3, 0.6, 0.9, -0.5 /* for a swimmer under a raft */].map((u) => [a, u] as const))], FAR = [1, 0.62, 0.42]
/** Places on him, by shares of his height and of half his width, and what each counts: about as much as one sees of him there. */
const BODY = [[0.93, 0, 1.5], [0.76, 1, 1], [0.76, -1, 1], [0.6, 0, 1.5], [0.44, 0.9, 1], [0.44, -0.9, 1], [0.25, 0.4, 0.75], [0.25, -0.4, 0.75], [0.08, 0, 0.5]] as const
/** A look at him: radians round from where it was, how far down, and from how many metres. */
interface Look { round: number; pitch: number; metres: number }
/** A place from which he is seen, and the way there: it sets out from where it is with the speed that it has (going), and by so many metres (dip) it comes nearer on the way, past what stands there. t: 0 to 1. now: where it is, and look and his: how far down the player looked then, and whether he has turned the view since; that is his. */
interface Post extends Readonly<Look> { readonly yaw: number; readonly from: Look; readonly going: Look; readonly dip: number; readonly time: number; t: number; readonly now: Look; readonly speed: Look; readonly look: number; his: boolean; /** It stands on the far side of something that has shut, and comes out through that. */ out: boolean }
/** Metres before an eye that it looks over grass. */ const STEPS = [0, 0.7, 1.4, 2.1]
/** How far a move is that begins and ends softly. Where it goes round and down as well it first goes round, up where nothing stands; and up before it goes round. */
const LEG = 0.8, soft = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t ** 3 * (t * (6 * t - 15) + 10), leg = (t: number, round: number, first: boolean) => Math.abs(round) < 0.3 ? soft(t) : soft(first ? t / LEG : (t - 1 + LEG) / LEG)
/** How soon a move that nobody goes on with comes to rest, 1/s. */
const COAST = 8, STILL: Look = { round: 0, pitch: 0, metres: 0 }, LOOKS = ['round', 'pitch', 'metres'] as const
/** From behind his back nobody sees what his hands do in these. */
const FACED = new Set(['high_five', 'handshake', 'hug', 'pet', 'help_up', 'fives', 'fived', 'shakes', 'shaken', 'hugs', 'hugged', 'pets', 'petted', 'wakes', 'helps_up', 'helped_up'])
const ALWAYS = () => true, NEVER = () => false
/** Radians that the view has to look down from so far away, if something so many metres under what it looks at and so many beyond it shall be no further from the middle of the picture than k times its distance. */
const needs = (down: number, on: number, far: number, k: number) => { const a = down - k * on, b = on + k * down, c = k * far / Math.sqrt(a * a + b * b); return c < 1 ? Math.acos(c) - Math.atan2(b, a) : -9 }
/** Metres a second to go so many metres in so many seconds, or as fast as it can still brake. */
const hurry = (far: number, time: number, brake: number) => far > 0 ? Math.max(far / time, Math.sqrt(2 * brake * far)) : 0
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _e = new Vector3(), _k = new Vector3(), _o = new Vector3(), _p = new Vector3(), _q = new Vector3(), _s = new Vector3(), _t = new Vector3(), UP = new Vector3(0, 1, 0)

/** A spring that does not swing: goes to a place that may move itself, by so much a second, and is as fast as that when it is there. */
export class Ease {
  x = 0; v = 0
  set(x: number) { this.v = 0; return this.x = x }
  to(at: number, rate: number, dt: number, going = 0) { const e = this.x - at + going * dt, w = this.v - going, c = w + rate * e, k = Math.exp(-rate * dt); this.v = (w - c * rate * dt) * k + going; return this.x = at + (e + c * dt) * k }
  /** The same, but never faster than so much a second. */
  calmly(at: number, rate: number, dt: number, most: number) { const x = this.x; this.to(at, rate, dt); if (Math.abs(this.v) > most) { this.v = Math.sign(this.v) * most; this.x = x + this.v * dt } return this.x }
}

/** Carries on over a leap: what is left of it dies away. */
class Glide {
  private readonly was = new Vector3(); private readonly left = new Vector3()
  /** p has come here by its own ways; seen from a place that goes along with him it may have leapt. fast: m/s that it means to go. free: is there nothing in the way from where it was? */
  over(p: Vector3, at: Vector3, dt: number, fresh: boolean, fast: number, free: (from: Vector3, to: Vector3) => boolean, within: (p: Vector3) => boolean) {
    const { was, left } = this, x = p.x - at.x, y = p.y - at.y, z = p.z - at.z, d = Math.hypot(x - was.x, y - was.y, z - was.z); if (fresh) left.set(0, 0, 0); else if (d > 0.1 + (11 + fast) * dt) { _k.copy(p).add(left); if (free(_b.set(at.x + was.x, at.y + was.y, at.z + was.z).add(left), _k)) left.add(_b.set(was.x - x, was.y - y, was.z - z)); else left.set(0, 0, 0) }
    was.set(x, y, z); left.multiplyScalar(Math.exp(-14 * dt)); if (left.lengthSq() < 1e-4) return; p.add(left); if (within(p)) { p.sub(left); left.set(0, 0, 0) }
  }
  /** All of it is turned. */ turn(way: (v: Vector3) => Vector3) { way(this.was); way(this.left) }
}

/** Lifts an eye out of the land, unless what it looks at lies under that: in a crypt, a tunnel, a cave. */
export function overLand(g: Game, eye: Vector3, at: Vector3, by = 0.35) { const high = g.terrainHeight; if (!high) return; const y = high(eye.x, eye.z) + by; if (eye.y < y && at.y > high(at.x, at.z) - 1) eye.y = y }
export class Behind {
  // What he does.
  private on: Where = 'ground'; /** He is at a wall with hands and feet; or has just leapt off one, and in a moment he may be at the one across. */ private clings = false; private shuttles = false; private y = 0; private tall = 1; private size = 1.8; private end: { t: number; y: number } | null = null
  // How high it looks: the feet it goes by, the ground he left, metres a second he goes up on foot, and its own place over his feet.
  private readonly feet = new Ease(); private level = 0; private climb = 0; private was = 0; private wet = false; private readonly head = new Ease(); private ducked = 0
  /** What he swings from, how much that counts, 0..1, and how high his feet are where he hangs straight down from it. */ private readonly pivot = new Vector3(); private swings = false; private calms = 0; private lowest = 0
  private readonly lead = new Vector3(); private quick = 0; private slope = 0; private readonly tilt = new Ease(); /** Radians that it looks down for a fall. */ private deep = 0; /** How much he runs towards the view, 0..1; for how many seconds he has, and to which side it comes round for that: 1 is to the left. */ private toward = 0; private facing = 0; private side = 1
  /** Seconds on his feet; radians a second it turns by itself. */ private free = 0; private spin = 0
  // In water. Does he dive? And does the eye go under with him? How much nearer it has come to him for that, 0..1; on which side of the surface the eye is, and metres that it is held off it.
  private dives = false; private under = false; private near = 0; private above = 1; private off = 0; /** Radians it looks down on whoever swims at the surface, to see more of him than his head. */ private afloat = 0
  // Room: share of the distance it has and m/s it changes; radians higher for more of it, and where that shall go; the yaw it turns to; how long something has been between.
  private share = 1; private pull = 0; private readonly over = new Ease(); private up = 0; private goal = NaN; private wait = 0; private calm = 0; private kept = 1; /** Metres in x and z that it looks past him, away from walls that are right behind his back or beside him. */ private readonly past = new Vector3()
  /** At that height nothing is in the way, nor on the way there: it goes over the top, or down before a tunnel, at its distance, without closing up first. */ private clears = false; private rises = false
  /** How far it can go at each height, where he is and where he will be in a moment; whose turn it is to be looked at again. */ private readonly now = new Float64Array(N); private readonly then = new Float64Array(N); private turnOf = 0
  // The search round about, a few looks on each picture: which come next, the best so far; what the best without turning is worth, and for how long that has been little.
  private j = 0; private other = -9; private otherWay = 0; private worth = 1; private poor = 0
  /** Metres that grass and flowers reach over the ground where the eye is. */ private grass = 0
  private who?: Entity; private thin = 0.18; private dist = 5; /** Metres that it looks lower at a swimmer with something over him. */ private sunk = 0; /** Seconds that it has been close upon him, and how steeply it may look down for that. */ private squeezed = 0; /** What a radian beyond the usual costs it. */ private dear = 0; private readonly seat = new Vector3(); /** The middle of his chest. */ private readonly chest = new Vector3(); private readonly soon = new Vector3(); private readonly later = new Vector3(); /** His chest then. */ private readonly mid = new Vector3(); private readonly next = new Vector3(); /** He goes somewhere; metres that the eye can go from there, at its usual height, and half way there and there at the height it will have. */ private moves = false; private ahead = 0; private half = 0; private whole = 0; /** All that they can be. */ private wide = 0; private odd = false
  /** What is left of a leap of the eye, and of what it looks at, and where both were on the last picture, seen from his chest. */ private readonly eyes = new Glide(); private readonly looks = new Glide()
  // Two who fight: which shoulder it looks over, eased from -1 (left) to 1, how long the other one has been better, radians beside the line between them, and what lies between.
  /** 1 while its hero fights at close quarters. */ brawl = 0; private hand = 1; private handTo = 1; private narrow = 0; private open = 0; private readonly apart = new Vector3()
  constructor(private readonly rig: CameraRig) {}
  private catching = false; /** Seconds that something has stood between the eye and where it should be, and him, and metres to there by then. */ private stuck = 0; private left = Infinity; private readonly previous = new Vector3(); private readonly stood = new Vector3(); private looked = 0; private readonly sight = new Vector3()

  /** He has gone through an opening that stands upright, like the one he came out of: all that it knows of places, ways and heights goes with him, so nobody sees that he is elsewhere. turn: radians he was turned by. */
  through(gate: Gate, turn: number) {
    const place = (p: Vector3) => gate.place(p), way = (v: Vector3) => gate.way(v), up = gate.other.at.y - gate.at.y; for (const p of [this.pivot, this.seat, this.chest, this.soon, this.later, this.mid, this.next, this.previous, this.stood]) place(p); for (const v of [this.lead, this.past, this.apart, this.sight]) way(v); this.eyes.turn(way); this.looks.turn(way)
    this.y += up; this.feet.x += up; this.level += up; this.was += up; this.lowest += up; if (this.end) this.end.y += up; this.goal += turn; this.looked += turn; this.otherWay += turn
  }
  /** He falls out of an opening that lies otherwise than the one he fell into. The view looks on from where it has room when it begins, a tenth of a second later, and in the moment after that, as near behind him as that is: whoever flies fast has the wall far enough at his back by then, else it is at his side. */
  emerges(T: Walks, out: Vector3) {
    const { rig } = this, v = T.vel, fast = Math.hypot(v.x, v.z), way = fast > 1 ? Math.atan2(v.x, v.z) : Math.hypot(out.x, out.z) > 0.5 ? Math.atan2(out.x, out.z) : rig.yaw, from = _a.copy(T.pos).addScaledVector(out, 0.3).addScaledVector(v, 0.1), then = _b.copy(T.pos).addScaledVector(v, 0.3); from.y += (T.height ?? 1.8) * 0.6; then.y += (T.height ?? 1.8) * 0.6
    this.who = T; this.dist = rig.distance; let best = -9; for (const off of [0, 0.5, -0.5, 1, -1, 1.4, -1.4, 1.8, -1.8, 2.4, -2.4, Math.PI]) { const q = 0.6 * this.clear(from, way + off, this.usual) / this.dist + 0.4 * this.clear(then, way + off, this.usual) / this.dist - 0.4 * Math.abs(off); if (q > best + 1e-6) { best = q; rig.yaw = wrapAngle(way + off) } } rig.pitch = this.usual; this.chosen = rig.g.time + 0.3
  }
  /** Until then it has a way to look that was chosen with care, and looks for no other. */ private chosen = 0
  /** A new line of sight can put the eye several metres away in a single picture.
   * Catch up along the face of an obstacle. A cut takes effect at once, and it is
   * no leap to go along with him, however fast he rides, or round him with a turn. True if it had to cut to him. */
  private follow(p: Vector3, him: Vector3, dt: number): boolean {
    const { rig, previous, stood } = this, turned = wrapAngle(rig.yaw - this.looked), along = _a.copy(previous).sub(stood).applyAxisAngle(UP, turned).add(him)
    if (along.distanceToSquared(p) < previous.distanceToSquared(p)) {
      // On his side of a wall that he has at his back.
      if (Math.abs(turned) > 0.02 && !this.open_(along, p) && this.open_(this.chest, p)) { const l = _k.subVectors(along, this.chest).length(), free = l > 0.01 ? this.free_(this.chest, _k.divideScalar(l), 0.12, l) : l; if (free < l - 0.01) along.copy(this.chest).addScaledVector(_k, Math.max(0, free - 0.05)) }
      if (!this.within(along, 0.1)) previous.copy(along)
    }
    stood.copy(him); this.looked = rig.yaw
    const step = _b.copy(p).sub(previous), far = step.lengthSq(), by = (rig.idle > 0.06 ? 19 : 40 /* a hand does not wait */) * dt
    const moved = this.catching || far > (0.03 + 26 * dt) ** 2
    this.catching = false
    // On the far side of a wall it finds no way round: when it has not come nearer for a moment it is on this side all the same. Where one sees him from there as well, as over the edge of a roof that it should be under, it stays if it has been given a place.
    const left = Math.sqrt(far), bars = !rig.fresh && moved && left > by, gains = left < this.left - 0.3 * by; this.left = !bars ? Infinity : gains ? left : this.left; this.stuck = bars ? gains ? this.stuck : this.stuck + dt : 0
    if (this.stuck > 0.06) { const sees = this.open_(this.chest, previous); if (!sees && !this.open_(previous, p) || this.stuck > 0.25) { previous.copy(p); this.stuck = 0; return true } if (sees && this.post && this.stuck > 0.1) { p.copy(previous); this.stands(p) } }
    if (!rig.fresh && moved && dt > 0 && far > by * by && far < 64) {
      step.setLength(by)
      const next = _a.copy(previous).add(step)
      let close = 0.12
      // From above a wall it comes over the top: towards him first, then down.
      if (this.within(next, 0.13) && p.y < previous.y) {
        const x = p.x - previous.x, z = p.z - previous.z, l = Math.hypot(x, z), k = Math.min(1, by / (l || 1))
        if (l > by * 0.5) { next.set(previous.x + x * k, previous.y, previous.z + z * k); close = 0.1 }
      }
      if (this.within(next, 0.1)) {
        const hit = rig.g.physics.sweep(previous, step, 0.13, { max: by + 0.02, ignore: this.who })
        if (hit) {
          const along = step.dot(hit.normal)
          next.addScaledVector(hit.normal, -along + (along < 0 ? 0.009 : -0.009))
        }
        if (this.within(next, 0.125) || next.distanceToSquared(previous) < by * by * 0.25) {
          close = this.within(previous, 0.1) ? 0.06 : 0.1 // it may graze something already
          // In a corner there can still be room to rise or slide sideways, as
          // far as it has to go that way anyhow: over the edge of a wall it
          // comes forward first and then down.
          next.copy(previous)
          for (let i = 0; i < 3; i++) {
            const was = previous.getComponent(i)
            next.setComponent(i, was + clamp(p.getComponent(i) - was, -by, by))
            if (this.within(next, close)) next.setComponent(i, was)
          }
          // No faster aslant than straight on, if there is room on that way too.
          const l = next.distanceTo(previous); if (l > by && !this.within(_k.lerpVectors(previous, next, by / l), close)) next.copy(_k)
          // Too close over an edge to go on: a little higher first.
          if (next.distanceToSquared(previous) <= by * by * 0.2) next.copy(previous).y += by
        }
      }
      if (!this.within(next, close) && next.distanceToSquared(previous) > by * by * 0.2) { p.copy(next); this.catching = true }
    }
    if (!rig.fresh && this.within(p, 0.08) && !this.within(previous, 0.06)) { p.copy(previous); this.catching = true }
    previous.copy(p); return false
  }

  /** Places the eye for this picture. Gives degrees from top to bottom. */
  frame(dt: number, T: Walks, height: number | undefined, base: { distance: number; pitch: number; lag: number; lead: number }, fov: number): number {
    const { rig } = this, { g, o, aim, fresh, three: cam } = rig, at = T.drawnAt, v = T.vel, speed = Math.hypot(v.x, v.z), run = Math.max(2, T.speed ?? 5); this.read(T); this.usual = base.pitch
    const h = height ?? 1.5, still = this.calms, sway = OPERATOR.swing, quick = T.sprintSpeed && !this.swings ? clamp((speed - run) / Math.max(0.5, T.sprintSpeed - run), 0, 1.3) : 0; this.quick = fresh ? quick : damp(this.quick, quick, OPERATOR.sprint[3], dt)
    this.rise(dt, T, h); this.slopes(dt, T, speed, h, fresh ? rig.distance : Math.min(rig.distance, rig.focus))
    const long = (o.lead ?? base.lead) * (1 + OPERATOR.sprint[2] * this.quick) * Math.min(1, speed / run) / Math.max(0.3, speed); if (fresh) this.lead.set(0, 0, 0); else { const k = 1 - Math.exp(-(this.home === this.home ? 10 : 2.5) * dt), s = speed > 0.3 ? long + OPERATOR.towards[2] * this.toward : 0; this.lead.x += (v.x * s - this.lead.x) * k; this.lead.z += (v.z * s - this.lead.z) * k }
    const p = this.pivot, to = _a.set(lerp(at.x + this.lead.x, p.x + sway[1] * (at.x - p.x), still), this.feet.x + this.head.x, lerp(at.z + this.lead.z, p.z + sway[1] * (at.z - p.z), still)), A = rig.asks(to, _b.copy(at), fov, dt); fov = A.fov
    if (fresh) aim.copy(to); else { const k = 1 - Math.exp(-(o.lag ?? base.lag) * dt); aim.x += (to.x - aim.x) * k; aim.z += (to.z - aim.z) * k; aim.y = to.y } if (o.bounds) { aim.x = clamp(aim.x, o.bounds[0], o.bounds[2]); aim.z = clamp(aim.z, o.bounds[1], o.bounds[3]) }
    this.turn(dt, T, speed, run)

    const locked = rig.locked?.alive ? rig.locked : undefined, foe = (locked ?? (rig.rival?.alive ? rig.rival : undefined)) as Walks | undefined; this.brawl = damp(this.brawl, locked ? 1 : rig.duel, 2.6, dt)
    // Whoever runs towards the view needs more room before them, and so does whoever is fast.
    const way = rig.yaw + A.swing + this.aside(dt, T, foe ? 1 : A.firm), [off, down] = OPERATOR.towards, tilt = A.tilt + (this.tilt.x + this.afloat + down * this.toward) * (1 - A.firm), pitch = clamp(rig.pitch + tilt + 0.11 * this.brawl, -1.4, 1.3); this.leans = A.tilt + this.afloat * (1 - A.firm); this.facesUs(dt, v, way, this.swings ? 0 : speed, run, !!foe)
    // Of a swimmer one sees little, and of a diver less: it comes nearer.
    const near = this.dives ? 1 : this.on === 'water' ? 0.45 : 0; this.near = fresh ? near : damp(this.near, near, 2.4, dt); this.afloat = fresh ? 0 : damp(this.afloat, this.on === 'water' && !this.dives ? 0.16 : 0, 3, dt)
    let dist = rig.distance * (1 - 0.36 * this.near) * (1 - OPERATOR.beside[1] * Math.abs(this.beside.x)) * A.far * (1 + sway[2] * still) * (1 + off * this.toward) * (1 + OPERATOR.sprint[1] * this.quick * (1 - this.brawl)) * (locked ? 1.2 : 1 + 0.14 * this.brawl), side = o.shoulder ?? 0, lift = 0
    if (foe && this.brawl > 0.01) { side = this.face(foe, o.shoulder, dist, way, dt); const giant = clamp((foe.height ?? 1.8) / 1.8 - 1, 0, 1.6) * this.brawl; dist *= 1 + 0.2 * giant; lift = 0.07 * giant } else { this.apart.multiplyScalar(fresh ? 0 : Math.exp(-4 * dt)); this.open = 0; if (o.shoulder === undefined) side = 0.62 * this.brawl * this.hand }
    const S = this.seat.copy(aim); if (side) { S.x -= Math.cos(rig.yaw) * side; S.z += Math.sin(rig.yaw) * side }

    let up = Math.min(1.3, pitch + lift), d = dist; if (o.collide !== false) { d = this.room(dt, T, way, up, dist); up = Math.min(STEEP, up + this.over.x) } fov += OPERATOR.sprint[0] * this.quick * (1 - this.brawl)
    const w = fresh ? rig.yaw + A.swing : way, c = Math.cos(up); cam.position.set(S.x - Math.sin(w) * c * d, S.y + Math.sin(up) * d, S.z - Math.cos(w) * c * d); this.surface(cam.position, dt); let cuts = false
    if (o.collide !== false) {
      _a.set(at.x, this.feet.x + this.head.x, at.z)
      this.eyes.over(cam.position, _a, dt, fresh, Math.abs(this.pull), this.open_, this.within)
      this.looks.over(S, _a, dt, fresh, 0, ALWAYS, NEVER)
      cuts = this.follow(cam.position, at, dt); d = cam.position.distanceTo(S)
      // Widen the view at the eye's actual distance.
      if (fov < 75) fov += 20 * clamp((Math.min(2.3, rig.distance * 0.6) - d) / 1.2)
    }
    // Too close to a wall behind it: look past the character instead of into its head.
    if (T.model) T.model.visible = this.offBody(cam.position, at, T) > (T.radius ?? 0.4) + 0.3
    this.lifts(cam.position, S, dt)
    cam.lookAt(_k.copy(S).add(this.apart))
    // Close above him it looks down at him, not past him.
    if (d < 2.4) { const q = this.chest, e = cam.position, on = (q.x - e.x) * Math.sin(w) + (q.z - e.z) * Math.cos(w), dip = (Math.atan2(e.y - q.y, Math.max(0.1, on)) - up) * Math.min(1, 2.4 - d) * 0.7; if (dip > 0) cam.rotateX(-dip) }
    this.keeps(at, T, w, fov)
    // Very close to a wall a few centimetres can turn the view through a
    // right angle. Ease that correction without changing how the stick steers.
    if (o.collide !== false) {
      const f = cam.getWorldDirection(_d), last = this.sight
      if (!fresh && !cuts && rig.idle > 0.1 && (d < 3 || this.catching) && dt > 0) {
        const angle = f.angleTo(last), max = (d < 2.8 ? 8 : 5.8) * dt
        if (angle > max && angle < 1.4) { last.lerp(f, max / angle).normalize(); cam.lookAt(_a.copy(cam.position).add(last)) }
        else last.copy(f)
      } else last.copy(f)
    }
    if (o.collide !== false && !foe) { this.stays(dt, at, T.height ?? 1.8, fresh, way, pitch + lift); this.regains(dt, at, T, way, pitch + lift, speed) } else this.post = undefined; this.lo.x = Infinity /* until the next picture anything may come */; rig.focus = d; return fov
  }

  /** Two who have hold of each other are seen from the side on which there is more room, rather from the one of their right hands. It goes there while he walks up to the other one, and back when they part; the stick means the same ways all the time, and a hand on the view has it back at once. Where the game asks for a view of its own it stays with that, and in a fight with the foe. */
  private aside(dt: number, T: Walks, firm: number): number {
    const [far, , there, back] = OPERATOR.beside, q = T.cues?.now, { rig } = this, on = !!q && rig.idle > 0.4 && firm < 0.3 && (FACED.has(q.body.name) || !!q.job && FACED.has(q.job.name)); if (rig.fresh || !far || !on && !this.besides) return this.beside.set(this.besides = 0)
    if (on && !this.besides) { const room = (s: number) => this.clear(this.chest, rig.yaw + s * far, this.usual), r = room(1), l = room(-1); this.besides = Math.max(l, r) < 0.6 * this.dist ? 0 : l > r + 0.4 ? -1 : 1 }
    this.beside.calmly(on ? this.besides : 0, on ? 9 : 5, dt, (on ? there : back) / far); if (!on && Math.abs(this.beside.x) < 0.01) this.beside.set(this.besides = 0); return this.beside.x * far
  }
  /** To which side it goes for that, 1 is the one of his right hand, and how far it has gone, -1..1. */ private besides = 0; private readonly beside = new Ease()

  /** Small things may pass before the lens, but not stay there: what has hidden him for a while is in the way like a wall, until he has gone on or somebody has turned the view. */
  private stays(dt: number, at: Vector3, tall: number, fresh: boolean, way: number, base: number) {
    const { g, yaw, three: { position: e } } = this.rig, { stays } = g.physics, { late } = this, [long, room] = OPERATOR.small
    const hides = (eye: Vector3, far: number) => this.inOpen(_a.set(at.x, at.y + 0.62 * tall, at.z), 0) && this.inOpen(eye, 0) ? undefined : g.physics.hides(eye, _a, far, this.who)
    // It has its place back when he has gone on and it would no longer stand between the two.
    if (late.on && (fresh || at.distanceToSquared(late.at) > 4 || Math.abs(wrapAngle(yaw - late.yaw)) > 0.7) && (fresh || hides(_b.copy(this.seat).addScaledVector(this.towards(way, base), this.dist), 0.3) !== late.on)) { stays.delete(late.on); late.on = undefined }
    const c = late.on ? undefined : hides(e, 0.3); late.t = c && !fresh && !this.rests /* he is looked for: see regains */ ? late.t + dt : Math.max(0, late.t - 2 * dt)
    if (!c || late.t < long) return; stays.add(c); late.on = c; late.at.copy(at); late.yaw = yaw; late.t = 0; this.wait = Math.max(this.wait, long)
    // What is right behind his back leaves no room for the eye: that one has to be looked over, or it hides him on.
    if (hides(e, room) !== c && !RISE.some((u) => u > 0 && base + u < 1 && this.clear(this.seat, way, base + u) > 0.8 * this.dist)) { stays.delete(c); late.on = undefined; late.t = -1 }
  }
  private readonly late: { t: number; on?: ReturnType<Physics['hides']>; readonly at: Vector3; yaw: number } = { t: 0, at: new Vector3(), yaw: 0 }

  /** Wherever it stands and whatever it looks at, he stays in the picture: it nods to him, down or up, as far as that takes. */
  private keeps(at: Vector3, T: Walks, way: number, fov: number) {
    const cam = this.rig.three, e = cam.position, f = cam.getWorldDirection(_d), y = this.y + (T.height ?? 1.8) * this.tall * 0.55 - e.y, on = Math.max(0.1, (at.x - e.x) * Math.sin(way) + (at.z - e.z) * Math.cos(way))
    const off = Math.atan2(y, on) - Math.asin(clamp(f.y, -1, 1)), most = fov * 0.36 * Math.PI / 180, by = off - clamp(off, -most, most); if (by) cam.rotateX(by)
  }
  /** Where he is, and what comes next. People say so in their cue, others are asked what stands in them. */
  private read(T: Walks) {
    const q = T.cues?.now, M = T.mover, S = T.skills?.state ?? ''; this.y = T.drawnAt.y + (q && !T.parent ? T.pivot.position.y : 0)
    this.size = T.height ?? 1.8; this.on = T.parent || !M ? 'rides' : T.swimming ? 'water' : HOLDS.has(S) || q?.on === 'hold' ? 'hold' : M.grounded ? q?.on === 'down' ? 'down' : 'ground' : 'air'
    const w = this.on === 'water' ? q?.water : undefined, m = T.motion, name = m?.name, deep = w && w.depth > 0.75 * (T.height ?? 1.8) /* else his head is out */ ? w.bed + w.depth - this.y : 0; this.dives = deep > (this.dives || T.vel.y < -0.5 ? 0.5 : 0.9) && name !== 'plunge_in' && name !== 'dive_in'
    // A header under which he glides through for half a second is seen from above; whoever goes on down it follows at once.
    this.under = deep > 0.5 && (this.under || deep > 1.5 || this.dives && deep > 1.05 && T.vel.y < 0.5)
    this.tall = this.on === 'water' ? this.dives ? 0.2 : 0.4 : q ? q.tall : T.runner ? M!.s.height / T.runner.b.full : 1; this.end = this.on === 'air' && !S && q ? q.landing : null
    this.clings = S === 'wall' || name === 'two_steps'; this.shuttles = this.clings || name === 'wall_kick' && m!.t < 0.6
    const from = S === 'rope' && q?.on === 'hold' ? (q.holds.handL ?? q.holds.handR)?.grip.host : undefined; this.swings = !!from
    if (from) { const at = T.drawnAt, up = this.y + 0.56 * (T.height ?? 1.8); if ('matrix' in from) { const m = from.matrix(true); this.pivot.set(m[12], m[13], m[14]) } else this.pivot.copy(from._ob.position); this.lowest = this.pivot.y - Math.hypot(at.x - this.pivot.x, up - this.pivot.y, at.z - this.pivot.z) - up + this.y }
  }

  // ---- how high it looks ----
  /** Right at the surface one sees neither what is over the water nor what is under it. The eye is well above or well below, and goes from the one to the other at once. */
  private surface(p: Vector3, dt: number) {
    // Well above the surface nothing comes of it whether there is water at all, which takes a line through all that stands there to find out.
    const W = this.rig.g.water, over = p.y - (W?.height(p.x, p.z) ?? -Infinity), far = over > 0.3 && !this.under, depth = far ? 0 : W?.depth(p.x, p.z) ?? 0, u = far || depth > 0 ? Math.min(9, over) : 9; if (this.under && depth > 0.8) this.above = -1; else if (this.rig.fresh) this.above = u < 0 ? -1 : 1; else if (u * this.above < -0.12) this.above = -this.above
    const to = this.above * Math.max(0.3, u * this.above) - u; this.off = this.rig.fresh || dt <= 0 ? to : damp(this.off, Math.abs(u) < 9 ? to : 0, 14, dt); p.y += this.off
  }
  /** Lifts an eye out of the land, and out of the grass and the flowers that grow where it is and over the next steps before it: or these are all that one sees. dt: it is that of this picture, and goes there softly; else it only asks. */
  private lifts(eye: Vector3, at: Vector3, dt = -1) {
    const { g, fresh } = this.rig, land = g.terrainHeight, { grassHeight: grass } = g; if (!land || at.y <= land(at.x, at.z) - 1 /* in a crypt, a tunnel, a cave */) return; const x = at.x - eye.x, z = at.z - eye.z, l = Math.hypot(x, z) || 1; let high = 0, up = 0
    if (grass) for (const s of STEPS) high = Math.max(high, grass(eye.x + x / l * s, eye.z + z / l * s)); if (dt >= 0) high = this.grass = fresh ? high : damp(this.grass, high, 5, dt)
    for (const s of STEPS) if (!s || high > 0.01 && s < l) up = Math.max(up, land(eye.x + x / l * s, eye.z + z / l * s) + high + 0.35 - 0.15 * s - eye.y - (at.y - eye.y) * s / l); eye.y += up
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
    // Whatever hangs still stands still in the picture, and he swings in it. As he lets go it comes over to him by and by.
    const [up, , , soon, back] = OPERATOR.swing; this.calms = fresh ? +this.swings : damp(this.calms, +this.swings, this.swings ? soon : back, dt); if (this.calms > 1e-3) { want = lerp(want, this.lowest + up * (y - this.lowest), this.calms); going *= 1 - this.calms * (1 - up) }
    if (on === 'air') this.climb = 0; this.wet = on === 'water'; this.was = y; if (dt > 0) feet.to(want, OPERATOR.high, dt, going)
    // Down with whoever ducks: at once with a crouch and a slide, for they go under something; a roll is over before the view could follow.
    const H = T.height ?? 1.8, low = this.tall < 0.95, tall = low && (this.ducked += dt) < OPERATOR.duck[1] && on !== 'water' && !T.crouching && T.skills?.state !== 'slide' ? 1 : this.tall; if (!low) this.ducked = 0; const to = Math.min(h * tall, Math.max(0.2, H * tall - 0.2)); if (fresh) this.head.set(h); else if (dt > 0) this.head.to(to, T.skills?.state === 'slide' ? 9 : OPERATOR.duck[0], dt)
  }
  /** Down a slope it looks down, up a slope a little up; over an edge and in a deep fall to where he will land. */
  private slopes(dt: number, T: Walks, speed: number, height: number, dist: number) {
    const { rig, on } = this, v = T.vel, [air, edge, back] = OPERATOR.falls; if (rig.fresh) this.slope = this.deep = this.tilt.set(0)
    if ((on === 'ground' || on === 'down') && speed > 1.2) this.slope = damp(this.slope, clamp(this.climb / speed, -1.2, 1.2) * (v.x * Math.sin(rig.yaw) + v.z * Math.cos(rig.yaw)) / speed, 4, dt); else if (on !== 'air') this.slope = damp(this.slope, 0, 0.7, dt)
    const a = Math.atan(-this.slope), own = a * OPERATOR.slope[a > 0 ? 0 : 1], sails = T.skills?.state === 'glide', want = clamp(this.fate(T, speed, height, dist, sails) - rig.pitch - Math.max(0, own), 0, sails ? OPERATOR.sails[0] : OPERATOR.fall[1]) * (1 - smooth(0.15, 0.3, this.calms) /* off a swing it first comes out from under what that hangs from */)
    // What it has seen of a fall it keeps until he is down. The two are never added up: where it goes up over a wall anyway it looks down from there.
    this.deep = on === 'air' ? Math.max(this.deep, want) : want; const to = own + Math.max(0, this.deep - Math.max(0, this.over.x, this.up)); if (dt > 0) this.tilt.to(to, on === 'air' ? to < this.tilt.x ? back : air : to < this.tilt.x && !sails ? back : edge, dt)
  }
  /** How far down it has to look, in radians, so that the place where he comes down is in the picture and he does not sink out of it, if that place is far below. In a flight it is known; under a cloth it is what lies on his way, once that is near; on foot it is what lies behind the edge that he runs at: so it looks over that before he is in the air. */
  private fate(T: Walks, speed: number, height: number, dist: number, sails: boolean): number {
    const { rig, on, y, end } = this, v = T.vel, P = rig.g.physics, [least, , low, feet] = OPERATOR.fall, k = Math.tan(rig.three.fov * Math.PI / 360) * 2, at = T.drawnAt, sin = Math.sin(rig.yaw), cos = Math.cos(rig.yaw), top = this.feet.x + height; let t = 0, floor = y
    const wet = () => ((rig.g as any).water?.height?.(at.x + v.x * t, at.z + v.z * t) ?? -Infinity) - 2 /* whoever falls into water goes on for as much */; if (end) { t = end.t; floor = Math.max(end.y, wet()) } else if (sails) { const h = v.y < -0.3 && !P.dirty ? P.ray(at, v, { max: OPERATOR.sails[1] * v.length(), ignore: T }) : undefined; if (h) { t = (at.y - h.point.y) / -v.y; floor = Math.max(h.point.y, wet()) } }
    else if (on === 'air' ? v.y < -13 : on === 'ground' && speed > 1.5) {
      t = 0.35; floor = P.dirty ? y : Math.max(P.ground(at.x + v.x * t, at.z + v.z * t, y + 0.5, T)?.y ?? y - 9, wet()); t += Math.sqrt(Math.max(0, y - floor) / 14.5)
    }
    const deep = Math.max(this.level, y) - floor; if (deep < least) return -9 /* or whoever looks up would be turned back to the horizon */; const ahead = (v.x * sin + v.z * cos) * t - (rig.aim.x - at.x) * sin - (rig.aim.z - at.z) * cos
    const there = needs(top - floor, ahead, dist, k * (low - 0.5)); if (sails) return there
    // The view comes after him: so much he will have sunk in it at the most.
    return Math.max(there, needs(height + Math.min(deep, OPERATOR.hop[2] + 0.5), -Math.hypot(rig.aim.x - at.x, rig.aim.z - at.z), dist, k * (feet - 0.5)))
  }

  // ---- towards the view ----
  /** How much he runs towards the view, eased, and for how long: somebody who only throws himself about soon goes another way. */
  private facesUs(dt: number, v: Vector3, way: number, speed: number, run: number, fights: boolean) {
    const to = speed > 1 ? -(v.x * Math.sin(way) + v.z * Math.cos(way)) / speed : 0, tight = !this.calm /* a wall close behind it: there is no room to stand back */, want = fights || tight || this.deep > 0.1 /* a fall has the picture for itself */ ? 0 : clamp((to - 0.3) / 0.6) * Math.min(1, speed / run); if (this.rig.fresh) this.toward = this.facing = 0
    this.facing = to > 0.8 && speed > 0.4 * run && !fights ? this.facing + dt : Math.max(0, this.facing - 3 * dt); const [after, by] = OPERATOR.faces, most = want * smooth(after, after + by, this.facing); this.toward = damp(this.toward, most, most > this.toward ? 2.4 : tight ? 7 : 2.2, dt)
  }
  /** Radians a second that it comes round for that. As long as he has just begun it finds out on which side there is more room. */
  private comesRound(off: number, at: Vector3): number {
    const [after, by, most] = OPERATOR.round, k = smooth(after, after + by, this.facing); if (this.facing < after * 0.6 || k > 0) return this.side * most * k
    const room = (s: number) => this.clear(at, this.rig.yaw + s, 0.3), l = room(1), r = room(-1); this.side = Math.abs(l - r) > 0.6 ? Math.sign(l - r) : Math.abs(Math.sin(off)) > 0.1 ? Math.sign(Math.sin(off)) : this.side; return 0
  }

  // ---- at the press of a button ----
  /** Where it looks when it is behind him, until it is there; and how far down it looks as a rule. */ private home = NaN; private usual = 0.28
  /** Comes round behind him now, however he is steered: the way he goes, or looks while he stands. Where there is no room it goes as near to that as there is some, on the side from which it comes. */
  recenter(T: Walks) {
    const to = T.vel.x ** 2 + T.vel.z ** 2 > 1 ? Math.atan2(T.vel.x, T.vel.z) : T.yaw, side = Math.sign(angleTo(to, this.rig.yaw)) || 1; this.who = T; this.home = to; this.post = undefined
    for (let i = 0; i < 13; i++) { const way = to + (i + 1 >> 1) * (i % 2 ? side : -side) * 0.26; if (this.clear(this.chest, way, this.usual) > OPERATOR.home[1]) { this.home = wrapAngle(way); return } }
  }
  /** One picture of that: quickly and in one go. Whoever looks about himself meanwhile has other plans. True while it lasts. */
  private returns(dt: number, pitch: number): boolean {
    const { rig, home } = this; if (home !== home) return false; const off = angleTo(rig.yaw, home), [most] = OPERATOR.home; if (rig.idle < 0.05 || Math.abs(off) < 0.01) { this.home = NaN; this.spin = 0; return false }
    this.spin = 0; rig.yaw = wrapAngle(rig.yaw + clamp(off * (1 - Math.exp(-14 * dt)), -most * dt, most * dt)); rig.pitch = damp(rig.pitch, pitch, 12, dt); this.toward = damp(this.toward, 0, 14, dt); this.facing = 0; return true
  }

  // ---- turning ----
  private turn(dt: number, T: Walks, speed: number, run: number) {
    const { rig, on } = this, { o, locked } = rig, v = T.vel, steady = on !== 'air' && on !== 'hold' && on !== 'down' && T.motion?.name !== 'skid'; this.free = steady ? this.free + dt : 0
    if (locked?.alive) {
      const p = locked.drawnAt, x = p.x - rig.aim.x, z = p.z - rig.aim.z, to = Math.atan2(x, z) + this.hand * this.open, [soon, most] = OPERATOR.lock, off = -angleTo(rig.yaw, to), c = this.spin + soon * off, k = Math.exp(-soon * dt)
      if (rig.fresh) { rig.yaw = wrapAngle(to); this.spin = 0 } else { rig.yaw = wrapAngle(rig.yaw + clamp((off + c * dt) * k - off, -most * dt, most * dt)); this.spin = clamp((this.spin - c * soon * dt) * k, -most, most) }
      rig.pitch = damp(rig.pitch, clamp(0.3 - (p.y - rig.aim.y) * 0.05, 0.05, 0.7), 3, dt); return
    }
    if (this.returns(dt, o.pitch ?? this.usual)) return
    if (this.post) { this.sets(this.post, steady || on === 'down' || on === 'hold' && Math.abs(this.post.round) < 0.1 /* over him, or nearer */ ? dt : 0); return }
    const [ground, look] = OPERATOR.after, may = o.turn === false ? 0 : clamp((this.free - ground) / 0.3); let want = 0
    // The further he runs to the side, the more: straight away from it and straight towards it there is nothing to turn.
    const course = angleTo(rig.yaw, Math.atan2(v.x, v.z)), round = this.facing ? this.comesRound(course, this.chest) : 0; if (round && may || this.goal === this.goal || this.swing === this.swing) rig.keeps() /* a stick that is held goes on meaning the same way */; if (speed > 1.5) want = (Math.sin(course) + round) * this.own(T) * Math.min(1.2, speed / run) * clamp(rig.idle - look) * (this.calm ? 1 : 1 + clamp((2.8 - this.dist * this.share) / 1.4) /* squeezed at a wall there is most room right behind him */)
    if (this.goal === this.goal) { const [some, none] = OPERATOR.corner; want += clamp(angleTo(rig.yaw, this.goal) * 2.5, -1, 1) * lerp(some, this.plain ? some : none, clamp((1.9 - this.dist * this.share) / 1.2)) * clamp((rig.idle - 0.5) * 2) }
    // It sets out softly, and stops at once where he leaves the ground.
    const most = OPERATOR.wide, swings = this.swing === this.swing; if (swings) want = clamp(angleTo(rig.yaw, this.swing) * 8, -most, most); this.spin = rig.fresh ? 0 : damp(this.spin, clamp(want, -most, most) * may, may ? swings ? 16 : 4 : 20, dt); rig.yaw = wrapAngle(rig.yaw + this.spin * dt)
  }
  /** How fast it comes round by itself for what this player has in the hands. */
  private own(T: Walks): number { const p = T.player, [keys, glass] = OPERATOR.turn; if (!p || !p.local || p.bot) return keys; return p.device === 'touch' ? glass : p.device === 'keyboard' && performance.now() - this.rig.g.inputs.devices.keys.movedAt < OPERATOR.after[2] * 1000 ? 0 : keys }

  // ---- room ----
  /** Two corners of a box about him in which nothing stands that could be in its way, for as long as this picture is made: as far as the eye goes, or only close by; or no box at all. */ private readonly lo = new Vector3(Infinity, 0, 0); private readonly hi = new Vector3()
  /** Finds that box. Out in the open one question for all of it does instead of a dozen lines. low: whatever hides him from there up. */
  private about(own: Vector3, v: Vector3, way: number, base: number, low: number) {
    const { lo, hi, seat: S, past, dist } = this, P = this.rig.g.physics, wide = OPERATOR.past + past.length() + 0.3; _k.copy(own).addScaledVector(v, 0.3); lo.copy(own).min(S).min(_k); hi.copy(own).max(S).max(_k); lo.x -= wide; lo.z -= wide; lo.y = Math.min(lo.y - 0.3, low - 0.05); hi.x += wide; hi.z += wide; hi.y += 0.3
    if (this.calm > 0) {
      const { x: x0, y: y0, z: z0 } = lo, { x: x1, y: y1, z: z1 } = hi; for (let i = 0; i < 4; i++) { this.towards(way + (i & 1) * 0.3 * this.spin, Math.min(STEEP, base + (i & 2 ? this.over.x : 0))).multiplyScalar(dist); lo.min(_e.addVectors(S, _d).subScalar(0.3)).min(_e.addVectors(_k, _d).subScalar(0.3)); hi.max(_e.addVectors(S, _d).addScalar(0.3)).max(_e.addVectors(_k, _d).addScalar(0.3)) }
      if (P.bare(lo, hi, this.who)) return; lo.set(x0, y0, z0); hi.set(x1, y1, z1)
    } if (!P.bare(lo, hi, this.who)) lo.x = Infinity
  }
  /** Does a ball lie in it? */ private inOpen(p: Vector3, r: number) { const { lo, hi } = this; r += 0.01; return p.x - r > lo.x && p.x + r < hi.x && p.z - r > lo.z && p.z + r < hi.z && p.y - r > lo.y && p.y + r < hi.y }
  /** Metres that a ball can go along a line. */
  private free_(from: Vector3, dir: Vector3, thin: number, max: number): number { return this.inOpen(from, thin) && this.inOpen(_o.copy(from).addScaledVector(dir, max), thin) ? max : this.rig.g.physics.room(from, dir, thin, max, this.who) }
  /** Metres that the eye can go away from a place, round to a yaw and up by so many radians. */
  private clear(from: Vector3, way: number, up: number): number { return this.free_(from, this.towards(way, up), this.thin, this.dist) }
  /** The same, if from there it shall see him too: what it looks at may lie before him, and a wall between the two. */
  private sees(from: Vector3, him: Vector3, way: number, up: number): number {
    const f = this.clear(from, way, up), x = from.x - him.x, z = from.z - him.z; if (x * x + z * z < 1e-3) return f
    const p = this.towards(way, up); if (this.shown(from, him, p, f)) return f; let near = 0, far = f; for (let i = 0; i < 5; i++) { const mid = (near + far) / 2; if (this.shown(from, him, p, mid)) near = mid; else far = mid } return near
  }
  /** Is he to be seen from so far along a line? */
  private shown(from: Vector3, him: Vector3, p: Vector3, f: number): boolean { const l = _k.copy(from).addScaledVector(p, f).sub(him).length(); return l < 0.2 || this.free_(him, _k.divideScalar(l), 0.06, l) > l - 0.03 }
  /** Metres that something may go from a place, and still stand clear there: what touches a wall cannot be moved away from it. */
  private reach(from: Vector3, dir: Vector3, max: number): number { return max > 0 ? Math.min(max, Math.max(0, this.free_(from, dir, this.thin, max + 0.04) - 0.04)) : 0 }
  /** What it lacks behind a place, straight and to both sides, as a way out of there: the eye has to stand somewhere, so it looks a little past him, and he is seen low in the picture or at its side. */
  private short(at: Vector3, way: number, out: Vector3) {
    const { past } = OPERATOR; out.set(0, 0, 0); for (let i = -1; i < 2; i++) { const x = Math.sin(way + i * 0.8), z = Math.cos(way + i * 0.8), lack = (past - this.reach(at, _k.set(-x, 0, -z), past)) * (i ? 0.5 : 1); out.x += x * lack; out.z += z * lack } const l = out.length(); if (l > past) out.multiplyScalar(past / l); return out
  }
  /** Moves a place on by so much, as far as there is room. */ private shift(at: Vector3, by: Vector3) { const l = by.length(); if (l > 0.01) { _k.copy(by).divideScalar(l); at.addScaledVector(_k, this.reach(at, _k, l)) } }
  /** Is it only a post, a sign, a beam? Then he is seen close beside it on both sides, or over and under it. */
  private slight(from: Vector3, way: number, up: number, near: number): boolean {
    if (near < 1.1 || this.clear(from, way, up) > near + 0.1 /* something hides him from there, but nothing on this line */) return false; const a = Math.asin(1 / near), far = Math.min(this.dist, near + 1) - 0.02; return this.clear(from, way + a, up) >= far && this.clear(from, way - a, up) >= far || this.clear(from, way, up + a) >= far && this.clear(from, way, up - a) >= far
  }
  /** What it costs to look down steeply by itself just now. near: metres that it is away from him. Seen from straight above nobody knows where he runs, so in the open it stops half way, if it is not on top of him there; a wall that has only come between is gone before it could get up. While he hangs on something it may not turn, and there is no other way; and into water one looks from above. */
  private steepest(dt: number, near: number) { const [, after, by] = OPERATOR.steep; this.squeezed = this.rig.fresh ? 0 : near < 1.9 ? this.squeezed + dt : Math.max(0, this.squeezed - 2 * dt); this.dear = this.on === 'hold' || this.on === 'water' || this.shuttles ? 0 : 2 * (1 - smooth(after, after + by, this.squeezed)) }
  /** Where he will be in a moment counts as well, so that it is on its way before a wall comes between: half of that, and all of it. */
  private foresee(own: Vector3, T: Walks, way: number, base: number) {
    const { soon, later, mid, next, seat: S } = this, off = this.clings ? -1.1 * (T.speed ?? 5) /* off the wall that he faces, by the leap that comes next */ : 0, x = off ? Math.sin(T.yaw) * off : T.vel.x, z = off ? Math.cos(T.yaw) * off : T.vel.z, y = this.on === 'hold' ? clamp(this.feet.v, -3, 3) /* whoever lets himself down stops where his hands hold */ : this.feet.v, fast = Math.hypot(x, y, z), moves = this.moves = fast > 0.2
    if (moves) later.copy(own).addScaledVector(_k.set(x / fast, y / fast, z / fast), this.reach(own, _k, fast * 0.3)); else later.copy(S)
    next.copy(moves ? later : own); mid.copy(own).add(next).multiplyScalar(0.5); if (moves) this.shift(later, this.short(later, way, _s)); soon.copy(S).add(later).multiplyScalar(0.5)
    // A clear path from where the view leads him can still hide him behind a lid or a low wall.
    this.first = moves ? this.sees(soon, mid, way, base) : this.dist; this.second = moves ? this.sees(later, next, way, base) : this.dist; this.ahead = Math.min(this.first, this.second)
  }
  /** How far it sees him in a moment, and a moment later. */ private first = 0; private second = 0; /** What is between them, or will be, is gone again at once. */ private passing = false; /** Where it looks when it has swung round a corner after him, as long as it does. */ private swing = NaN
  /** Is what hides him now, or will in a moment, so soon gone again that nobody misses him, if the view comes round by so many radians meanwhile? Then it passes before the lens, however large it is, if the eye does not go through it. A thing that he runs into he will slip past. Gives how long that takes, in looks, or Infinity. */
  private passes(d: number, f0: number, own: Vector3, v: Vector3, way: number, up: number, round = 0): number {
    const { first, second, seat: S } = this, rise = this.on === 'air' ? 0 /* a hop is over soon */ : clamp(this.feet.v, -3, 3), all = d - 0.01, near = Math.min(f0, first, second); if (near > 0.7 * d /* a little closer up will do */) return Infinity
    // Looks ahead, a seventh of a second apart: hidden from which on, and until which?
    const from = f0 < all ? 0 : first < all ? 1 : 2, most = OPERATOR.blink[near < 1.5 ? 1 : 0], out = _e.copy(this.towards(way, up)).multiplyScalar(d), eye = _p.copy(S).add(out)
    const fast = Math.hypot(v.x, v.z), far = fast * 0.6, on = this.reach(own, _k.set(v.x / fast, 0, v.z / fast), far), walled = on < far - 0.05 && ![0.9, -0.9].some((k) => this.free_(_q.set(own.x + v.z / fast * k, own.y, own.z - v.x / fast * k), _k.set(v.x / fast, 0, v.z / fast), this.thin, far) >= far - 0.01)
    for (let i = 1, t = 0.15; this.wait + (i - from) * 0.15 < most + 0.01; i++, t += 0.15) {
      const m = walled ? Math.min(t, on / fast) : t, him = _b.set(own.x + v.x * m, own.y + rise * m, own.z + v.z * m), seat = _a.copy(S).sub(own).add(him), by = Math.sign(round) * Math.min(Math.abs(round), OPERATOR.wide * Math.max(0, t - 0.07)); if (round) out.copy(this.towards(way + by, up)).multiplyScalar(d); if (!this.open_(eye, _q.copy(seat).add(out))) return Infinity; eye.copy(_q)
      if (i > from && (!round && (i === 1 && first >= all || i === 2 && second >= all) || this.sees(seat, him, way + by, up) >= all)) return i - from
    } return Infinity
  }
  /** Under a lintel or a beam that would come between it looks through below, if it finds a place there and gets to it: so many radians lower. */
  private ducks(way: number, base: number): number {
    const { seat: S, chest, later, next, moves } = this, all = this.dist - 0.01
    for (let i = HOME - 1; i >= 0; i--) { const u = base + RISE[i]; if (this.sees(S, chest, way, u) >= all && (!moves || this.sees(later, next, way, u) >= all)) return this.open_(this.rig.three.position, _a.copy(S).addScaledVector(this.towards(way, u), this.dist)) ? RISE[i] : 0 } return 0
  }
  private room(dt: number, T: Walks, way: number, base: number, dist: number): number {
    const { rig, seat: S, over } = this, { fresh, o } = rig, P = rig.g.physics, v = T.vel, p = T.drawnAt; this.who = T; this.thin = Math.min(0.18, (T.radius ?? 0.4) * 0.8); this.dist = dist
    // What it looks at may lag behind him or lie beside him: it must not be on the other side of a wall, nor so close to one that the eye cannot leave it.
    const own = this.chest.set(p.x, this.y + Math.min(this.head.x, Math.max(0.2, (T.height ?? 1.8) * this.tall - 0.2)), p.z), wet = this.on === 'water'; this.about(own, v, way, base, p.y + 0.62 * (T.height ?? 1.8)); if (this.free_(own, UP, this.thin, 0.02) < 0.02) this.thin = 0.07 /* in a crack */
    // Under a raft or beside a dock it looks at a swimmer lower down: from there the eye finds a way out below them.
    if (wet || this.sunk > 0.01) { const low = wet && this.free_(own, UP, 0.1, 0.6) < 0.6 ? 0.45 : 0; this.sunk = fresh ? low : damp(this.sunk, low, 5, dt); own.y -= this.sunk; S.y -= this.sunk }
    const x0 = S.x - own.x, y0 = S.y - own.y, z0 = S.z - own.z, gap = Math.hypot(x0, z0); S.copy(own); if (gap > 1e-4) { const k = this.reach(own, _k.set(x0 / gap, 0, z0 / gap), gap) / gap; this.kept = fresh || k < this.kept ? k : damp(this.kept, k, 5, dt); S.addScaledVector(_k.set(x0, 0, z0), this.kept) }
    S.y += Math.sign(y0) * this.reach(S, _k.set(0, Math.sign(y0), 0), Math.abs(y0))
    this.short(S, way, _s); if (fresh) this.past.copy(_s); else this.past.lerp(_s, 1 - Math.exp(-(_s.lengthSq() > this.past.lengthSq() ? 12 : 5) * dt)); this.shift(S, this.past)
    if (this.post) { if (!fresh) return this.goes(this.post, dt, way, base, dist); this.post = undefined }
    // In the open every second look ahead is enough.
    const { soon, later, mid, next } = this, looks = fresh || this.calm < 0.3 || (this.odd = !this.odd); if (looks) this.foresee(own, T, way, base); const { moves } = this
    let up = Math.min(STEEP, base + over.x), d = this.share * dist, f0 = this.sees(S, own, way, up)
    // What had made way for it has shut while he stands there, as a roof does over whoever has gone out: it need not dart through that, a place will be found (see regains).
    if (!fresh && this.rests > 0.1 && !moves && f0 < d - 0.3 && (this.shut || this.calm > 0.2 && !P.ray(S, this.towards(way, up), { max: d, ignore: T })?.entity?.body)) { this.shut = true; return d } this.shut = false; const turns = o.turn !== false && !rig.locked; this.steepest(dt, d); const comes = turns && rig.idle > 0.5 /* it may come round by itself */, quick = comes && moves && this.own(T) > 0 /* at once, but not for a mouse */
    if (looks) {
      const may = !fresh && moves && !this.clings && up < OPERATOR.steep[0] /* from higher up it is on its way down */ && (this.on !== 'air' || this.y > this.level - 0.2 /* whoever falls over an edge is gone behind it */); let soonest = may ? this.passes(d, f0, own, v, way, up) : Infinity; this.swing = NaN
      // Round a corner it swings after him, wide and quickly, if that shows him sooner.
      if (may && soonest + this.wait / 0.15 > 1 && quick && this.free > OPERATOR.after[0] && Math.hypot(v.x, v.z) > 1.5) { const off = clamp(angleTo(way, Math.atan2(v.x, v.z)), -1.9, 1.9), round = Math.abs(off) > 0.3 ? this.passes(d, f0, own, v, way, up, off) : Infinity; if (round < soonest + this.wait / 0.15 /* so long already */) { soonest = round; this.swing = wrapAngle(way + off) } }
      this.passing = soonest < Infinity
    }

    // ---- squeezed, it looks for a better place: higher up, and where that is not enough round to the side, while the player does not turn the view ----
    const hid = Math.min(Math.abs(over.x) < 0.02 ? f0 : this.clear(S, way, base), this.ahead), dips = this.passing || fresh || hid >= dist - 0.05 ? 0 : this.ducks(way, base), tight = !this.passing && !dips && hid <= Math.min(dist * 0.7, 3), first = this.calm > 0 || fresh; this.calm = tight || dips ? 0 : this.calm + dt
    if (dips) { this.up = dips; this.worth = 1; this.clears = true }
    if (tight) { if (first || !this.turnOf) this.look(S, own, way, base, this.now); if (first || this.turnOf) this.look(moves ? later : S, next, way, base, this.then); this.turnOf ^= 1; this.higher(moves ? later : S, way, base) }
    if (fresh) {
      this.poor = this.wait = this.pull = 0; this.goal = NaN; if (!tight) this.up = 0; else if (turns && o.yaw === undefined && this.worth < 0.45 && !(rig.g.time < this.chosen)) { this.j = 0; while (!this.rounder(S, way, base, T, 0)); if (this.goal === this.goal) { rig.yaw = wrapAngle(rig.yaw + angleTo(way, this.goal)); way = this.goal; this.goal = NaN; this.look(S, own, way, base, this.now); this.then.set(this.now); this.higher(S, way, base) } }
      over.set(this.up); up = Math.min(STEEP, base + over.x); d = Math.max(0.12, this.sees(S, own, way, up) - 0.05); const { best } = this; best.worth = -9; if (T.alive && T.visible && !T.hiding) this.tries(p, T, way, base, 0, up, d, 0.1)
      // The first picture shows him, and not from right behind his ears.
      if (T.alive && T.visible && !T.hiding && (best.shows < OPERATOR.lost[1] || d < 2)) { this.seek = 0; while (!this.seeks(99, p, T, way, base, o.yaw === undefined)); this.seek = -1; if (best.worth > 0) { rig.yaw = wrapAngle(rig.yaw + best.round); over.set(this.up = best.pitch - base); d = best.metres } }
      this.share = d / dist; return d
    }
    // Back to where it was, if nothing stands in that way: the roof of a tunnel that he has just left.
    if (this.calm > (this.shuttles ? 1.2 : 0.35) && this.up) { const some = Math.min(d - 0.05, dist * 0.7); if (this.clear(S, way, base + over.x * 0.3) < some || this.clear(S, way, base + over.x * 0.65) < some || this.rests && this.shows(this.place(way, base), p, T) < OPERATOR.lost[1]) this.calm = 0.2; else { this.up = 0; this.worth = 1 } }
    this.poor = tight && this.worth < (quick ? 0.65 : 0.45) ? this.poor + dt : tight && this.up > 0.7 ? this.poor + dt * 0.3 /* from straight above one sees little */ : 0; if (!this.poor) { this.goal = NaN; this.j = 0 } else if (comes && !this.plain && this.poor > (quick && this.worth < 0.3 ? 0 : OPERATOR.corner[2])) for (let n = 0; n < 5 && !this.rounder(soon, way, base, T, Math.hypot(v.x, v.z)); n++);
    // Over a bank it looks straight down into the water while there is still room.
    if (tight && this.up > 0.3 && this.on === 'water' && this.clear(S, way, STEEP) > 1.6) this.up = STEEP - base
    const go = this.up - over.x; if (looks || tight) { const m = moves && !this.clings /* he is still there */; this.half = m ? this.sees(soon, mid, way + this.spin * 0.15, Math.min(STEEP, up + go * 0.4)) : f0; this.whole = m ? this.sees(later, next, way + this.spin * 0.3, Math.min(STEEP, up + go * 0.8)) : f0; this.wide = dist - 0.001 }
    const f1 = this.half >= this.wide ? dist : this.half, f2 = this.whole >= this.wide ? dist : this.whole
    const fast = this.plain ? OPERATOR.finds[2] : OPERATOR.rise[+(this.on !== 'ground' && this.on !== 'down')]; if (dt > 0) over.calmly(this.up, d < 2.3 && go > 0 ? 13 : this.calm ? 3 : this.clears ? f0 < d - 0.05 ? 12 : 9 : clamp(4.5 / Math.abs(go), 5, 12), dt, fast)

    // Use the pitch of this picture for the last clearance check.
    const raised = Math.min(STEEP, base + over.x)
    if (Math.abs(raised - up) * d > 0.003) { up = raised; f0 = this.sees(S, own, way, up) }
    // ---- how close ----
    /** In a quarter of a second it is up there: what it closes up now it would have to go back. */ const nearly = tight && this.clears && Math.abs(go) < 0.25 * fast
    const close = clamp((1.7 - d) / 0.7) /* on top of him it sees nothing: away from there it goes faster */, near = f0 < d ? f0 : f1 < d ? f1 : f2, brief = near < d && (this.passing || !this.late.on /* that has had its time */ && this.slight(f0 < d ? S : f1 < d ? soon : later, way, up, near)), rises = this.rises = !!dips && Math.abs(go) > 0.03 || tight && this.clears && Math.abs(go) > 0.05 && (Math.min(f0, f1, f2) < (base + this.up < 1.15 ? 2.6 : 1.25) /* so near it would see little; but from straight above it sees no more */ || nearly) && !(f1 < d && this.within(_k.copy(soon).addScaledVector(this.towards(way, Math.min(STEEP, up + go * 0.2)), d), 0.35)); let need = 0
    this.wait = f0 < d - 0.05 ? this.wait + dt : Math.max(0, this.wait - dt)
    if (f0 < d && this.wait > (rises ? OPERATOR.patience[1] : brief ? OPERATOR.patience[0] : 0)) need = (d - f0 + 0.05) / 0.07
    // In time, and braking late: whoever goes the slower the nearer he is comes too late.
    if (!this.passing && !dips && (!brief && !rises || f1 > 1.8 && f2 > 1.8 && !nearly)) need = Math.max(need, hurry(d - f1, 0.15, 90), hurry(d - f2, 0.3, 35))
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
  private readonly within = (p: Vector3, r = 0.12): boolean => !this.inOpen(p, r) && this.rig.g.physics.tight(p, r, this.who)
  private readonly open_ = (from: Vector3, to: Vector3) => { const l = _d.copy(to).sub(from).length(); return l < 1e-4 || this.free_(from, _d.divideScalar(l), this.thin * 0.8, l) >= l - 0.01 }
  private towards(way: number, up: number) { const c = Math.cos(up); return _d.set(-Math.sin(way) * c, Math.sin(up), -Math.cos(way) * c) }
  /** How far the eye can go at each height. */
  private look(from: Vector3, him: Vector3, way: number, base: number, out: Float64Array) { for (let i = 0; i < N; i++) { const p = base + RISE[i]; out[i] = p > -0.5 && p < STEEP + 0.1 ? this.sees(from, him, way, Math.min(STEEP, p)) : 0 } }
  /** What it is worth to look from there, if it has to go so many radians up and round for it: it counts how far the eye is from him then, and right at his body it sees nothing; and that he is in the picture, for what it looks at may lie above him, as over somebody who has gone under. */
  private value(far: number, way: number, pitch: number, up: number, round: number, S = this.seat, q = this.chest) {
    const p = this.towards(way, pitch), x = q.x - S.x - p.x * far, y = q.y - S.y - p.y * far, z = q.z - S.z - p.z * far, s = Math.hypot(x, y, z), aside = s > 0.3 ? Math.acos(clamp(-(p.x * x + p.y * y + p.z * z) / s, -1, 1)) : 0
    return Math.min(1, s / Math.min(this.dist, 4.2)) - Math.max(0, 1.3 - s) * 1.2 - Math.max(0, aside - 0.42) * 1.5 - Math.abs(up) * 0.3 - Math.max(0, pitch - Math.max(OPERATOR.steep[0], pitch - up)) * this.dear - Math.abs(round) * 0.2
  }
  /** Takes the best height, both for now and for then, when what it looks at is at a place. What stands in the way there counts against it. */
  private higher(from: Vector3, way: number, base: number) {
    const { now, then } = this, far = (i: number) => Math.min(now[i], then[i]); let at = 0, best = -9, to = HOME; for (let i = 1; i < N; i++) if (Math.abs(RISE[i] - this.over.x) < Math.abs(RISE[at] - this.over.x)) at = i
    for (const step of [1, -1]) for (let i = at + (step < 0 ? step : 0), least = Infinity; i >= 0 && i < N; i += step) {
      const f = far(i), u = RISE[i], p = Math.min(STEEP, base + u); if (f > 0) { const q = Math.min(this.value(i === at && this.moves ? Math.min(now[i], this.half) /* half way there something may come between */ : now[i], way, p, u, 0), this.value(then[i], way, p, u, 0, from, this.moves ? this.next : this.chest)) + (u === this.up ? 0.04 : 0) - (least < 0.8 * Math.min(f, far(at)) ? 0.2 : 0); if (q > best) { best = q; to = i } } if (i !== at) least = Math.min(least, f)
    }
    // Whoever leaps to and fro between two walls is seen from above until he is through: from behind, each of them would push it at him. And where he runs into something no height is worth much in a moment: it does not come down for that.
    const { shuttles } = this
    if ((shuttles || best < 0.1) && RISE[to] < this.up) { let k = N - 1; while (k > to && RISE[k] > this.up + 0.02) k--; if (shuttles && far(k) > 1.6 || far(k) > far(to) - 0.3) { best = this.value(far(k), way, Math.min(STEEP, base + RISE[k]), RISE[k], 0); to = k } }
    this.up = RISE[to]; this.worth = best; this.clears = far(to) > 0.8 * this.dist && this.open_(this.rig.three.position, _a.copy(from).addScaledVector(this.towards(way, Math.min(STEEP, base + RISE[to])), this.dist))
  }
  /** Tries one more place beside him. Where it is much better there than here it turns to it. */
  private rounder(from: Vector3, way: number, base: number, T: Walks, speed: number): boolean {
    const y = ROUND[Math.floor(this.j / AT.length)], u = AT[this.j % AT.length]; if (!this.j) this.other = -9
    if (base + u < STEEP) { const go = speed > 1.5 ? Math.abs(angleTo(way + y, Math.atan2(T.vel.x, T.vel.z))) * 0.05 : 0, same = this.goal === this.goal && Math.abs(angleTo(way + y, this.goal)) < 0.35, q = this.value(this.clear(from, way + y, base + u), way + y, base + u, u, y) - go + (same ? 0.1 : 0); if (q > this.other) { this.other = q; this.otherWay = way + y } }
    if (++this.j < ROUND.length * AT.length) return false; this.j = 0; this.goal = this.other > Math.min(this.worth, 0.66) + 0.12 ? wrapAngle(this.otherWay) : NaN; return true
  }

  // ---- whoever stands there, or strolls ----
  /** Seconds he has stood or strolled, and has not; seconds of that in which too little of him showed, and until it looks again; how often it has searched all round, and how often one look after another has said that he would be seen from the usual place. */ private rests = 0; private away = 0; private blind = 0; private due = 0; private tired = 0; private outside = 0; /** He strolls no more, he stands; and is in sight, so that no turn is begun for him. */ private halts = false; private plain = false; /** Something has shut between the two. */ private shut = false
  /** Where it stands until he goes on, if it has been given a place. */ private post?: Post; /** How far down it looks in this picture, and is about to while it has no such place, and how much more than the player says once all has come to rest. */ private steep = 0; private heads = 0; private leans = 0
  /** The search, a few looks on each picture: which comes next, below 0 if there is none; and the best so far: what it is worth, how much of him shows, where that is, and by how many metres it has to come nearer on its way there. */ private seek = -1; /** He was hidden when it began, and so it may look round him as well. */ private lost = false; private readonly best = { worth: 0, shows: 0, round: 0, pitch: 0, metres: 0, dip: 0 }; /** What it would look at from there. */ private readonly stand = new Vector3()
  /** How tall he is as he stands or hangs there, and where his feet are. In the water his place is where his neck is, and he hangs from that. */ private get long() { return this.size * (this.on === 'water' ? 0.9 : this.tall) } private get foot() { return this.y - (this.on === 'water' ? 0.78 * this.size : 0) }
  /** Metres from a place to the middle of his body. */
  private offBody(p: Vector3, at: Vector3, T: Walks) { const { foot } = this; return Math.hypot(p.x - at.x, p.y - clamp(p.y, foot + (T.radius ?? 0.4), foot + this.long - 0.1), p.z - at.z) }
  /** How much of him shows from a place, 0 to 1. */
  private shows(eye: Vector3, at: Vector3, T: Walks): number {
    const P = this.rig.g.physics, { long, foot } = this, r = T.radius ?? 0.4, x = at.x - eye.x, z = at.z - eye.z, w = r * 0.6 / (Math.hypot(x, z) || 1); if (this.offBody(eye, at, T) < r + 0.35 /* into his face */) return 0; let all = 0, n = 0
    for (const [up, side, k] of BODY) { all += k; if (!P.veiled(eye, _b.set(at.x - z * w * side, foot + up * long, at.z + x * w * side), this.who)) n += k } return n / all
  }
  /** Does too little of him show? Or nothing but his hair, because it is squeezed at its place, or looks down on him where he stands from straight above? */
  private hides(at: Vector3, T: Walks, shows = this.shows(this.rig.three.position, at, T)) { return shows < OPERATOR.lost[1] || this.halts && this.heads > OPERATOR.lost[4] || !!this.post && this.share * this.dist < Math.min(1.4, 0.5 * this.post.metres) }
  /** Looks from a place, so far round, so far down and from so many metres if there is room, and keeps it if it is worth more than the best so far: the less it has to go up, near and round for it the better, and least of all it likes to turn, for whoever holds a mouse even less. plus: what else speaks for it. */
  private tries(at: Vector3, T: Walks, way: number, base: number, round: number, pitch: number, far: number, plus = 0, from = this.seat, free = this.clear(from, way + round, pitch)) {
    const { rig, best } = this, metres = Math.min(far, free < this.dist ? free - 0.05 : free); if (metres < 0.9) return; const eye = _q.copy(from).addScaledVector(this.towards(way + round, pitch), metres); this.lifts(eye, from); if (this.within(eye, 0.17)) return
    const shows = this.shows(eye, at, T), turns = round ? (0.12 + 0.14 * Math.abs(round) + 0.03 * (1 - Math.cos(rig.yaw + round - T.yaw)) /* rather behind his back */) * (this.own(T) ? 1 : 2) : 0
    const worth = Math.min(1, shows / 0.9) - 0.45 * (1 - Math.min(1, metres / Math.min(this.dist, 4.6))) - Math.max(0, 1.7 - metres) * 0.8 - 0.2 * Math.abs(pitch - base) - Math.max(0, pitch - 0.85) * 0.9 - turns + plus; if (worth <= best.worth) return
    // A place that it only gets to by squeezing past something is worth less: rather a step to the side than round the edge of a roof.
    const dip = rig.fresh || this.shut || !round && Math.abs(pitch - this.steep) < 0.1 ? 0 : this.narrows(way, round, pitch, metres), all = worth - (this.plain ? 0.3 /* it can stay where it is */ : 0.1) * dip - 0.1 * Math.max(0, dip - 1.2) - 0.6 * Math.max(0, 1.2 - Math.min(this.share * this.dist, metres) + dip) * +(dip > 0) /* nor through his hair */; if (all > best.worth) Object.assign(best, { worth: all, shows, round, pitch, metres, dip })
  }
  /** Tries the place where it is, or where it comes to a stop if nobody holds it. */
  private here(at: Vector3, T: Walks, way: number, base: number, plus: number) { const goes = +!this.post; this.tries(at, T, way, base, 0, this.steep + goes * this.over.v / COAST, this.share * this.dist + goes * Math.max(0, this.pull) / COAST, plus) }
  /** Tries the next few places; true when that was all. Where the top is good enough it looks no further. */
  private seeks(n: number, at: Vector3, T: Walks, way: number, base: number, may = true): boolean {
    const { rig, best, stand } = this, turns = may && rig.o.turn !== false && !rig.led && this.on !== 'rides' && this.on !== 'hold'
    for (; n > 0 && this.seek < FROM.length; n--, this.seek++) {
      const [round, u] = FROM[this.seek], pitch = base + u; if (round && (!turns || this.seek === OVER.length && best.shows > 0.75 && best.worth > 0.6)) return true; if (!round) stand.copy(this.seat); else if (!u) this.shift(stand.copy(this.chest), this.short(this.chest, way + round, _s)); if (pitch < -0.45 || pitch > STEEP || round && u < 0 && this.on !== 'water') continue
      const free = this.clear(stand, way + round, pitch); let last = Infinity; for (const k of FAR) { const far = Math.min(free, k * this.dist); if (far < last - 0.4) { last = far; this.tries(at, T, way, base, round, pitch, far, 0, stand, free) } }
    } return this.seek >= FROM.length
  }
  /** By how many metres it has to come nearer on its way to a place, past walls and the edges of roofs. */
  private narrows(way: number, round: number, pitch: number, metres: number): number {
    const { steep, seat: S } = this, to = _t.copy(S), far = this.share * this.dist; if (round) this.shift(to.copy(this.chest), this.short(this.chest, way + round, _s)); let dip = 0
    for (let i = 1; i < 12; i++) {
      const t = i / 12, u = soft(t), falls = pitch < steep, w = way + round * leg(t, round, falls), up = lerp(steep, pitch, leg(t, round, !falls)), all = lerp(far, metres, u), from = _s.lerpVectors(S, to, u), free = this.clear(from, w, up); let m = free < this.dist ? Math.min(all, free - 0.1) : all
      for (; m > 1 && this.within(_q.copy(from).addScaledVector(this.towards(w, up), m), 0.25 /* or it is cut open by the lens */); m -= 0.3); if (m < all) dip = Math.max(dip, (all - m) / Math.sin(Math.PI * u) ** 2)
    } return Math.min(dip, 0.7 * Math.min(far, metres))
  }
  /** Sets out for the best place that it has found. */
  private settles(hid: boolean) {
    const { rig, best: { round, pitch, metres, dip }, post: was } = this, from = { round: 0, pitch: this.steep, metres: this.share * this.dist }, going = was ? { ...was.speed } : { round: this.spin, pitch: this.over.v, metres: this.pull }, [quick, slow, calm, soon] = OPERATOR.finds
    this.post = { round: round || going.round / COAST, pitch, metres, yaw: rig.yaw, from, going, dip, time: Math.max(Math.min(slow, quick + 0.3 * Math.abs(pitch - from.pitch) + 0.05 * (Math.abs(metres - from.metres) + dip)), 1.875 * Math.max(Math.abs(round) / LEG, Math.abs(pitch - from.pitch)) / (hid ? soon : calm)), t: 0, now: { ...from }, speed: { ...going }, look: rig.pitch, his: false, out: this.shut }; this.shut = false
  }
  /**
   * Whoever stops where the view is not at its usual place, or where he is hidden, is given one, and there it stands still until he goes on: the usual one if he is seen from there, else the one it was on its way to, or where it is. If none of these will do it looks for one: over the
   * top first, then from nearer, then round to the side with more room. It does so too when he strolls and is hidden for longer than a moment, or when something has come between. It goes there once, in one gentle move.
   */
  private regains(dt: number, at: Vector3, T: Walks, way: number, base: number, speed: number) {
    const { rig, on, post, over, best } = this, [pace, least, stands, strolls] = OPERATOR.lost, holds = on === 'hold', busy = on === 'air' || T.motion?.name === 'skid', fast = holds ? T.vel.length() : speed, goes = fast > (holds ? 0.4 : post ? 1.15 * pace : pace), still = fast < 0.4; this.steep = Math.min(STEEP, base + over.x); this.heads = post ? 0 /* that has been weighed */ : base + Math.max(over.x, this.up)
    if (rig.fresh || !T.alive || T.hiding || !T.visible && (this.away += dt) > 0.6) { this.rests = this.away = this.blind = this.tired = 0; this.seek = -1; this.plain = false; this.post = undefined; return } if (!T.visible) return /* he flickers, for he has been hit: its place is still its place */
    if (goes || busy) { this.away += dt; this.rests = this.blind = this.tired = 0; this.seek = -1; this.plain = false; if (post && this.away > (goes ? 0.05 : 0.6)) { this.spin = post.speed.round; over.v = post.speed.pitch; this.pull = post.speed.metres; this.post = undefined; this.calm = 1 /* back to where it was, if nothing stands in that way */ } return } this.away = 0; this.rests += dt; if (still !== this.halts) { this.halts = still; this.tired = 0; this.blind = Math.max(0, this.blind) }
    if (this.seek >= 0) { if (this.seeks(5, at, T, way, base, this.lost)) { const hid = this.hides(at, T); this.seek = -1; if (!hid && best.round) return /* seen by now: it looks again, without a turn */; this.blind = -1.5 * this.tired++ /* there is not always a better one: it looks for it less and less often */; if (best.worth > 0) this.settles(this.shows(rig.three.position, at, T) < least) } return }
    if (this.rests < 0.12 || (this.due -= dt) > 0 || post && post.t < 1 || rig.idle < 0.5) return; const shows = this.shows(rig.three.position, at, T), hid = this.hides(at, T, shows), rest = clamp(rig.pitch + this.leans, -1.4, 1.3); best.worth = -9; this.due = shows > 0.9 && this.rests > 1 && (still || !post) ? 0.3 : 0.1
    this.plain = still && !hid
    if (!post && still && !holds) {
      // It was turning already as he stopped, and the rest is small: that it ends, calmly. A long way round it lets be.
      const left = this.goal === this.goal ? Math.abs(angleTo(way, this.goal)) : 0; if (!hid && left > 0.03 && left < OPERATOR.corner[3]) return
      // It is there, or on its way there: nothing to be done.
      if (!hid && !this.shut && !this.up && this.clear(this.seat, way, rest) > 0.9 * this.dist && (Math.abs(base + over.x - rest) < 0.03 || this.shows(this.place(way, rest), at, T) > 0.6)) return
      const goal = hid && this.goal === this.goal; this.tries(at, T, way, base, 0, rest, this.dist, 0.1); this.here(at, T, way, base, hid ? 0.05 : 0.15); if (goal || Math.abs(this.up - over.x) > 0.02) this.tries(at, T, way, base, goal ? angleTo(way, this.goal) : 0, Math.min(STEEP, base + this.up), this.dist)
      if (best.shows > 0.75 && best.worth > 0.6) this.settles(shows < least); else if (this.blind >= 0) { this.seek = 0; this.lost = hid /* whoever is in sight is not turned round for a better place */ } else this.blind += 0.1; return
    }
    // On a hold he is only looked for if he is hidden for longer, and without a turn: over the top, or from nearer.
    this.blind = hid ? this.blind + 0.1 : 0; if (this.blind > (still && !holds ? stands : strolls)) { this.here(at, T, way, base, 0.12); this.seek = 0; this.lost = true }
    // He strolls on, and would be seen from the usual place: back there.
    else if (post && !still && !hid && (this.outside = this.shows(this.place(way, base), at, T) > 0.9 ? this.outside + 1 : 0) > 4) this.post = undefined
  }
  /** Where the eye would be, looking so far round and down. */ private place(way: number, up: number) { return _q.copy(this.seat).addScaledVector(this.towards(way, up), Math.min(this.dist, this.clear(this.seat, way, up))) }
  /** Where it is just now is its place. */
  private stands(eye: Vector3) {
    const { rig, seat: S } = this, yaw = Math.atan2(S.x - eye.x, S.z - eye.z), metres = eye.distanceTo(S), at = { round: 0, pitch: Math.asin(clamp((eye.y - S.y) / metres, -1, 1)), metres }; rig.keeps(); rig.yaw = yaw; this.stuck = 0; this.share = metres / this.dist
    this.post = { ...this.post!, ...at, yaw, from: at, going: STILL, speed: STILL, now: { ...at }, dip: 0, t: 1, look: rig.pitch, out: false }
  }
  /** One picture of its way there; none while he flies. What the player turns meanwhile is his. */
  private sets(p: Post, dt: number) {
    const { rig } = this, { now, speed, from, going } = p; if (dt <= 0 || p.t >= 1 && !speed.round && !speed.pitch && !speed.metres) { this.spin = 0; return } p.t = Math.min(1, p.t + dt / p.time); const { t } = p, u = soft(t), falls = p.pitch < from.pitch, old = t < 1 ? t * p.time * Math.exp(-COAST * t * p.time) * (1 - u) : 0
    for (const k of LOOKS) { const x = lerp(from[k], p[k], k === 'metres' ? u : leg(t, p.round, falls === (k === 'round'))) + going[k] * old - (k === 'metres' ? p.dip * Math.sin(Math.PI * u) ** 2 : 0); speed[k] = (x - now[k]) / dt; now[k] = x }
    this.spin = 0; if (rig.idle < 0.05) p.his = true; if (!p.his && (speed.round || p.round)) { if (Math.abs(p.round) > 0.02 && p.t < 1) rig.keeps(); rig.yaw = wrapAngle(p.yaw + now.round) }
  }
  /** How high and how near it is on that way: nearer at once where something comes between. */
  private goes(p: Post, dt: number, way: number, base: number, dist: number): number {
    const { over, seat: S } = this, up = clamp(p.now.pitch + this.rig.pitch - p.look, -1.4, STEEP), was = this.share * dist; let free = this.clear(S, way, up); if (p.out) if (p.t < 1 && free < p.now.metres) free = dist; else p.out = false
    // Something has come between while it stands there, such as a door: that may pass, and else it looks for another place. It does not dart into his face for it.
    if (p.t >= 1 && free < was - 0.3 && !this.within(_k.copy(S).addScaledVector(this.towards(way, up), was))) { this.shut = true; free = dist }
    const to = Math.min(p.now.metres, free < dist ? Math.max(0.12, free - 0.05) : dist); over.set(up - base); this.up = over.x
    let d = to < was ? Math.max(to, was - OPERATOR.close * dt) : Math.min(to, was + Math.max(6, p.speed.metres) * dt); if (d > to && this.within(_k.copy(S).addScaledVector(this.towards(way, up), d))) d = to
    this.pull = this.calm = this.poor = this.wait = 0; this.goal = this.swing = NaN; this.share = d / dist; return d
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
