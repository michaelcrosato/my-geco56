// Four limbs that hold: a foot on the ground, a hand on a ledge, a rung, a wall or a door are the same. A limb is on a place in the space of
// a thing until its move lets go or it runs out. Only the way there is eased; the hold is exact, also when the thing moves or turns. When it
// gets tight the limb yields before the body does: a heel comes up, then the hips sink, then the foot lets go and catches up in the air; an
// arm stretches, then collarbone and chest go with it, then the hips, then it lets go.
//
// What solve() takes: the pose after joins and springs, in G and P. Of a leg count the places of hip, foot and ball and the turns of all four
// bones, not the place of the knee: whoever moves a hip or a foot leaves the rest to this. What it leaves: G and P, right for all 22 bones.
// The turns in the parent (q) and hip stay as they were, so the bones have to be written from G.
import { Matrix4, Quaternion, Vector2, Vector3, type Object3D } from 'three'
import { clamp, damp, lerp, smooth, wrapAngle } from '../../core/math'
import { AT_ONCE, type Cue, type Hold } from './cue'
import type { Senses } from './around'
import type { Footing } from './steel'
import { LEAPS, SHORT, stepsAt } from './drive'
import { GAITS } from './gaits'
import { knobDrawn } from './grips'
import type { Care } from './halves'
import { gripPlace, RimKnob } from './knobs'
import type { Grip, LimbName, Rungs, V3 } from './move'
import { TOE_BEND, type BodyPose } from './pose'

/** Bones by their number in every table and pose. All that hangs on a bone stands behind it in a row. */
export const B = { hips: 0, spine: 1, middle: 2, chest: 3, neck: 4, head: 5, shoulderL: 6, armL: 7, handL: 9, shoulderR: 10, armR: 11, handR: 13, thighL: 14, footL: 16, toeL: 17, thighR: 18, footR: 20, toeR: 21 } as const
/** What never changes in a body: each joint from the one it hangs on, and the place of the hips, at rest: upright, arms out to the sides, palms down. */
export interface Measures {
  readonly off: ArrayLike<number>
  readonly hip: V3
  readonly front?: number
  readonly elbow?: number
  readonly palm?: number
  lift?(p: BodyPose, floor: number, x: number, z: number, y: number): number
  glove?(i: number, x: number, y: number): number
}
/** Looks straight down at a place of the world as it is drawn, from so many metres over it to so many under it, for what holds a foot up, and fills in a grip on it. False: nothing there. */
export type Below = (at: V3, up: number, down: number, g: Grip) => boolean

const AHEAD = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0), xyz = (y = 0): V3 => ({ x: 0, y, z: 0 }), grip = (): Grip => ({ host: undefined, kind: 'point', at: xyz(), out: xyz(1), palm: 'flat' })
const put = (to: V3, v: V3) => { to.x = v.x; to.y = v.y; to.z = v.z }

// ---- places on things, as they are drawn ----
const _m = new Matrix4(), _n = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _h = new Vector3()
const by = (v: Vector3, m: Matrix4, place: boolean) => { const e = m.elements, { x, y, z } = v, w = place ? 1 : 0; return v.set(e[0] * x + e[4] * y + e[8] * z + e[12] * w, e[1] * x + e[5] * y + e[9] * z + e[13] * w, e[2] * x + e[6] * y + e[10] * z + e[14] * w) }
/** From the space of what a grip is on to the world, as it is drawn on this frame. Nothing: it is in the world already. */
function drawn(g: Grip): Matrix4 | null { const h = g.host; if (!h) return null; if ('matrix' in h) return _m.fromArray(knobDrawn(h)); h._ob.updateWorldMatrix(true, false); return h._ob.matrixWorld }
const out = (g: Grip, m: Matrix4 | null, v: Vector3, place: boolean) => { if (!m) return v; const h = g.host!; if (!('matrix' in h)) v.divide(h.scale); return by(v, m, place) }
const into = (g: Grip, m: Matrix4 | null, v: Vector3, place: boolean) => { if (!m) return v; by(v, _n.copy(m).invert(), place); const h = g.host!; return 'matrix' in h ? v : v.multiply(h.scale) }
/** Where a grip is in the world on this frame. For rules: gripPlace in knobs.ts. */
export const gripDrawn = (g: Grip, to: Vector3) => g.taken ? to.copy(g.taken) : out(g, drawn(g), to.set(g.at.x, g.at.y, g.at.z), true)
/** Which way something of a grip points on this frame: its out, or its along. */
export const wayDrawn = (g: Grip, way: V3, to: Vector3) => out(g, drawn(g), to.set(way.x, way.y, way.z), false)

/**
 * The middle of each closed hand from its wrist, for Limbs: where a model says that things are held (sockets), in the axes of root, which is the space of its poses. To be asked while the model still
 * stands as it was stored. Nothing if it does not say so.
 */
export function palmsOf(root: Object3D, sockets: Record<string, { bone?: string; pos?: readonly number[] }> | undefined, wrists: readonly (Object3D | undefined)[], find: (bone: string) => Object3D | undefined): [V3, V3] | undefined {
  root.updateWorldMatrix(true, true); const undo = new Matrix4().copy(root.matrixWorld).invert(), at = (o: Object3D, p: readonly number[]) => new Vector3(p[0], p[1], p[2]).applyMatrix4(o.matrixWorld).applyMatrix4(undo)
  const [L, R] = (['left', 'right'] as const).map((side, i) => { const so = sockets?.[side], bone = so?.bone ? find(so.bone) : undefined, wrist = wrists[i]; return bone && wrist && so?.pos ? at(bone, so.pos).sub(at(wrist, [0, 0, 0])) : undefined }); return L && R ? [L, R] : undefined
}

// ---- limbs ----
/** What is left of a difference in place and speed: it dies away without a swing, alike at every rate of pictures. */
class Rest {
  readonly x = new Vector3(); readonly v = new Vector3()
  /** half: seconds until half of it is gone. */
  fade(dt: number, half: number) { const y = 1.678 / half, e = Math.exp(-y * dt), { x, v } = this, c = _f.copy(v).addScaledVector(x, y); x.addScaledVector(c, dt).multiplyScalar(e); v.addScaledVector(c, -y * dt).multiplyScalar(e) }
  clear() { this.x.set(0, 0, 0); this.v.set(0, 0, 0) }
}
/** Where a limb is on something long, along it and across it, in metres from where that begins; where it goes, how far it has come on the way there and how long that takes; and where he is himself, and how fast. */
class Track { readonly on = new Vector2(NaN); readonly to = new Vector2(); /** Metres that both places stand out from the wall. */ onOut = 0; toOut = 0; /** For which of his legs being high it was chosen: see Limbs.knee. */ leg = 0; done = 1; lasts = 0.1; readonly me = new Vector2(); readonly speed = new Vector2(); clear() { this.on.x = NaN; this.done = 1; this.speed.set(0, 0) } }
/** Are two grips on the same thing, and no further apart than a hand is wide? */
const same = (a: Grip, b: Grip) => { if (a.kind !== b.kind || a.host !== b.host) return false; const d = _a.set(b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z); if (b.along) d.addScaledVector(_b.set(b.along.x, b.along.y, b.along.z), -d.dot(_b)); return d.lengthSq() < 0.01 }
export class Limb {
  /** Is it on its place, not only on the way there? */ held = false
  /** What it holds or goes to by name: a grip of a rule, a job or a habit. A foot on the ground needs none. */ grip: Grip | null = null
  /** Seconds since it set out, and seconds the way takes. */ t = 0; way = 0
  /** Seconds until it is back with the pose when it has let go. */ home = 0.12
  /** @internal Hand over hand. */ readonly track = new Track()
  /** The step on which a rule sent it. */ private sent = -1; /** @internal The rule has taken hold of what a habit had it on already: it stays there. */ kept = false
  constructor(readonly name: LimbName) {}
  /** Sets out for a place, is there after so many seconds and stays on it wherever that goes. Whoever fills in the same grip anew on every frame may call this again and again. */
  hold(g: Grip, seconds: number) { if (g !== this.grip) { this.grip = g; this.t = 0; this.held = false; this.track.clear() } this.way = seconds }
  drop(seconds = 0.12) { this.grip = null; this.home = seconds }
  /** @internal Heeds what the rules say of it. */
  heed(h: Hold | null, now: Cue, dt: number) {
    if (h) { if (h.from !== this.sent || h.grip !== this.grip) { const g = this.grip, there = g && this.sent < 0 && same(g, h.grip) ? this.t / this.way : 0; this.kept = there > 0; this.sent = h.from; this.grip = null; this.hold(h.grip, h.way); this.t = Math.max(there * h.way, (now.tick - h.from) / 60 - dt, 0) } } else if (this.sent >= 0) { this.sent = -1; this.drop() }
    if (this.grip) this.t += dt
  }
}
/** How a foot is moved: by the pose alone, by the round of a gait, on its place while he stands, on a small step to where he stands now, by name on a rung or a wall, or over the ground with the pose while he rolls, slides or is pushed. */
const FREE = 0, GAIT = 1, STAND = 2, STEP = 3, NAMED = 4, SLIDE = 5
class Foot extends Limb {
  // Its own shape at rest: toys and cartoon figures splay their feet, and not both alike.
  /** Its ball and its heel, from the ankle. */ readonly toe = new Vector3(); readonly heel = new Vector3(); /** Metres from the heel to the ball, and from the ball to the ground. */ readonly size: number; readonly sole: number; /** How far round it points from straight ahead, in radians. */ readonly splay: number
  mode = FREE; /** Frames in this mode. Below 0: nothing is known of it. */ age = -1; /** It has a place on the ground, and is on it or a moment from it. */ on = false

  // As the pose has it on this frame, in the world.
  /** Ball of the foot over the ground, and its speed. */ readonly asked = new Vector3(); readonly pace = new Vector3()
  /** Which way it points, from heel to ball, and how high its ball and its lowest point are over the floor of the model. */ head = 0; high = 0; low = 0
  /** In the model: the way from hip to ankle, its length, and on which side of it the knee is. */ readonly line = new Vector3(); long = 0; readonly knee = new Vector3()

  // As it is drawn, in the world.
  /** Its ball, and the speed of that. */ readonly ball = new Vector3(); readonly speed = new Vector3()
  /** Its ankle, its turn, and what was laid over the turn of the pose. */ readonly ankle = new Vector3(); readonly turn = new Quaternion(); readonly over = new Quaternion()
  /** What it is off the pose: place, and radians round. */ readonly rest = new Rest(); twist = 0

  // The ground that it is on or has left, and that on which it comes down next.
  here = grip(); next = grip(); /** Has it been on any? */ stood = false; /** Has a ray been cast on this swing, where, and did it meet anything? */ asks = false; readonly looked = new Vector3(); again = 0; told = false; /** It is a step up or down. */ rough = false; /** What he stands on himself is off the line from the one to the other, like a landing between two flights of stairs. */ ridge = false; /** Metres it goes further, or less far, so that all of it has room there; how much of that has been done; and how much it was for the place it stands on. */ room = 0; moved = 0; shift = 0; /** Metres it is picked up over what is in its way. */ picked = 0; /** Metres from where its own way ends to the place that was foretold: on steps it keeps to that. */ readonly aims = new Vector2(); /** Seconds for which it has really been on its place. */ firm = 0
  /** Both as planes in the world, on this frame. */ readonly at = new Vector3(); readonly up = new Vector3(); readonly to = new Vector3(); readonly then = new Vector3()
  /** The ground that counts for it on this frame: a place, and which way it faces. */ readonly mid = new Vector3(); readonly lie = new Vector3(); /** Where it left its place, seen from where he was then, and how much higher that is than the way behind him, as the ground is and as a line through steps. */ readonly from = new Vector3(); readonly lag = [0, 0]; free = true;
  /** Its heading there, in the space of the ground. */ readonly toes = xyz()
  /** What it still lacks to its place when it has come down. */ readonly off = new Vector3()
  /** Seconds since it was on its place, and seconds that a small step takes. */ since = 0; last = 0.2
  /** It came down before its turn. */ early = false; /** The leg ran out: it catches up in the air, and comes down again if its turn lasts long enough. */ gone = false; /** He has just landed: it has to come down within so many seconds. */ due = 0; /** The pose has had it on the ground since: from then on it may lift it. */ down = false; /** Metres the leg is too short. */ lack = 0
  /** The blow for which it has set out already, and where it was then: its ball, and how high that was over the ground. */ strode?: Footing['of']; /** It is on that step. */ stamps = false; readonly start = new Vector3(); high0 = 0
  /** How far it is off where he stands now: from 1 on it steps after. */ far = 0; /** The way from its place to where the pose has it. */ readonly apart = new Vector2()
  /** How high the recording let it hover when it came down last. */ hover = 0; /** What it holds by name, or held until a moment ago. */ had: Grip | null = null
  constructor(name: LimbName, readonly first: number, readonly side: 0 | 1, { off, hip }: Measures) {
    super(name); const y = (i: number) => off[(first + i) * 3 + 1], ankle = hip.y + y(0) + y(1) + y(2), { toe } = this, i = first * 3 + 9; toe.set(off[i], off[i + 1], off[i + 2]); this.heel.set(-0.36 * toe.x, -ankle, -0.36 * toe.z); this.size = 1.36 * Math.hypot(toe.x, toe.z); this.sole = ankle + toe.y; this.splay = Math.atan2(toe.x, toe.z)
  }
  clear() { this.mode = FREE; this.age = -1; this.had = null; this.held = this.on = this.stood = this.asks = this.told = this.early = this.gone = false; this.free = true; this.rest.clear(); this.off.set(0, 0, 0); this.twist = this.hover = this.due = this.far = this.room = this.moved = this.shift = this.picked = 0 }
}
class Hand extends Limb {
  /** The place, which way the thing faces there (in the world), and which way it runs. All else is in the model, on this frame. */ readonly at = new Vector3(); /** Where it will be when it has come over to its next place: what helps it goes there at once. */ readonly goal = new Vector3(); /** Where that was, and how fast it goes: a crank goes round. */ private readonly went = new Vector3(); private readonly goes = new Vector3(); readonly out = new Vector3(); readonly along = new Vector3()
  /** Share of the way, eased, and how much of what helps it is called for: the body goes ahead of the hand. */ share = 0; lead = 0; /** Metres that the hand itself adds to the arm: all its palm towards a wall, less round a bar that points at him. */ gives = 0; /** Metres by which body and collarbone go further than that says, because the hand still lacked something: how it lies takes some of its reach. */ more = 0
  /** Wrist in the model: as it was drawn, its speed, and where the pose had it. */ readonly wrist = new Vector3(); readonly speed = new Vector3(); readonly asked = new Vector3(); readonly pace = new Vector3()
  /** What it is off the pose since it let go or took hold anew: place, turn, and how far the elbow is round. */ readonly rest = new Rest(); readonly turn = new Quaternion(); round = 0; /** Seconds until half of that is gone. */ half = 0.05; age = -1
  /** Unwrapped turn towards the elbow target, and how far the palm has turned towards its grip. */ arc = 0; reached = 0
  /** How far the collarbone has come along, as axis times radians. */ readonly shrug = new Vector3(); /** How far round the elbow was drawn. */ swung = 0
  /** What it held on the last frame, and how it was turned. */ had: Grip | null = null; readonly drawn = new Quaternion(); /** What of it is on the place, from the wrist and at rest. */ readonly felt = new Vector3(); /** What it found most at ease: turned on its place, tipped up on its fingers, elbow swung aside, in radians; and on a wall that he goes along metres ahead and up. */ readonly ease = [0, 0, 0, 0, 0]; /** Which way the thing faces, in the model, and which way round it counted as up on the last frame: he may go all the way round it. */ readonly face = new Vector3(); readonly up = new Vector3(); readonly thumb = new Vector3()
  /** A sliding palm can tip from heel to fingertips. */ onWall = false
  /** A free arm is still folding into its new pose. */ folding = false
  /** The last shoulder-to-wrist line and the direction of the elbow perpendicular to it. */
  readonly reaching = new Vector3(); readonly bend = new Vector3()
  /** It has just set out for this place. */ anew = false; /** Metres it lacks to its place, and seconds since it does. Too long: it has let go until it can reach again. */ lack = 0; short = 0; lost = false
  constructor(name: LimbName, readonly first: number, readonly side: 1 | -1, /** Middle of a closed hand from the wrist, at rest. */ readonly palm: Vector3) { super(name) }
  /** The root moved under the pose. Distances and speeds stay as they were. */
  moved(by: Vector3) { this.wrist.sub(by); this.asked.sub(by); this.went.sub(by) }
  /** The model has turned under it at once, by an angle to the left: in the world the hand is where it was. */
  turned(by: Quaternion, back: Quaternion) { for (const v of [this.wrist, this.asked, this.speed, this.pace, this.rest.x, this.rest.v, this.shrug, this.up, this.thumb, this.reaching, this.bend, this.went, this.goes]) v.applyQuaternion(by); this.drawn.premultiply(by); this.turn.premultiply(by).multiply(back) }
  /** While he stands: chest and knees are slower than a hand, so they go to where its place will be when they are there. */
  soon(on: boolean, dt: number) { const { goal, goes, went } = this; if (on && this.t > 1.5 * dt) goes.lerp(went.subVectors(goal, went).divideScalar(dt).clampLength(0, 3), 1 - Math.exp(-40 * dt)); else goes.set(0, 0, 0); went.copy(goal); goal.addScaledVector(goes, 0.05) }
  /** So far it has let go of it on this picture, 0..1: a hand that he shakes out. */ off = 0
  clear() { this.folding = false; this.bend.set(0, 0, 0); this.held = this.lost = false; this.had = null; this.age = -1; this.reached = this.share = this.lack = this.short = 0; this.arc = this.round = this.swung = this.more = 0; this.ease.fill(0); this.rest.clear(); this.turn.identity(); this.shrug.set(0, 0, 0) }
}
/** How much a limb is in the air on its way to its next hold, 0..1. */
const airy = (t: Track) => t.done < 1 ? 4 * t.done * (1 - t.done) : 0
const _span: [number, number] = [0, 0]
/** To the nearest rung, or the nearest hold of a wall. */
/** Metres from where a hand or a foot goes to the knob that it takes instead. */ const KNOB = 0.31
const snap = (v: Vector2, every: number, both: boolean) => { if (every) { v.x = Math.round(v.x / every) * every; if (both) v.y = Math.round(v.y / every) * every } return v }
/** No further than the thing goes. */
const within = (v: Vector2, ends?: readonly [number, number]) => { if (ends) v.x = clamp(v.x, ends[0], ends[1]); return v }
/** Length of a way over ground. Math.hypot makes something on every call. */
export const flat = (x: number, z: number) => Math.sqrt(x * x + z * z)
/** Height of a plane at x, z. */
const level = (p: V3, n: V3, x: number, z: number) => p.y - (n.x * (x - p.x) + n.z * (z - p.z)) / Math.max(0.3, n.y)
/** Share of a round that a foot is down at v m/s. */
const down = (v: number) => { let i = 1; while (i < GAITS.length - 1 && v > GAITS[i].at) i++; const a = GAITS[i - 1], b = GAITS[i]; return lerp(a.stand, b.stand, clamp((v - a.at) / (b.at - a.at))) }
/** Turns an ankle about the ball of its foot towards the hip until the leg is no longer than that, by so many radians at most: the heel comes up. Returns how many; _axis is what it turned about. */
function raise(ball: Vector3, ankle: Vector3, hip: Vector3, long: number, most: number) {
  if (ankle.distanceTo(hip) <= long) return 0; const a = _a.copy(ankle).sub(ball), h = _b.copy(hip).sub(ball), R = a.length(), D = h.length(), angle = Math.min(most, Math.acos(clamp(a.dot(h) / (R * D), -1, 1)) - Math.acos(clamp((R * R + D * D - long * long) / (2 * R * D), -1, 1))); if (!(angle > 0)) return 0
  _axis.crossVectors(a, h).normalize(); ankle.copy(a.applyAxisAngle(_axis, angle)).add(ball); return angle
}
const _lastSole = new Quaternion(), _way = grip(), _axis = new Vector3(), _hip = new Vector3(), _ankle = new Vector3(), _ball = new Vector3(), _side = new Vector3(), _u = new Vector3(), _w = new Vector3(), _x = new Vector3(), _y = new Vector3(), _t = new Quaternion(), _s = new Quaternion()

/** A step which the controller can take but which is very high compared
 * with the legs. Only the picture uses this. The edge and normal are in
 * world space, with the normal pointing in the direction of travel. */
class Stair {
  readonly edge = new Vector3()
  readonly normal = new Vector3()
  readonly along = new Vector3()
  readonly offset = new Vector3()
  /** Hip height at push-off and on the last frame. */
  start = 0
  last?: number
  /** Signed rise, metres of travel, progress, leading foot. */
  rise = 0
  span = 0
  u = 0
  lead = 0
  /** An ordinary stride on a rise or a drop. A child or a very high
   * step calls for a hop instead. Tread is zero for a single step. */
  stride?: 'up' | 'down'
  tread = 0
  fixed = false
  /** Where to bring the trailing boot and how long it has to get there. */
  finish?: 'level' | 'back' | 'stop'
  duration = 0
  checked = -1
  /** Balance through the shoulders as the legs change places. */
  pitch = 0
  gaze = 0
  open = 0
  left = 0
  right = 0
  /** Signed distance to leave space for the boots when stopping. */
  back = 0
}

export class Limbs {
  readonly all: Record<LimbName, Limb>; private readonly four: readonly Limb[]
  /** What the last frame came to, in metres: how far a foot that is down has slid, how deep a sole is under the ground, what a hand lacks to its hold. */ readonly seen = { slip: 0, under: 0, short: 0 }
  private readonly feet: readonly [Foot, Foot]; private readonly hands: readonly [Hand, Hand]; /** Turn of the chest towards what hands hold, as axis times radians. */ private readonly help = new Vector3()
  /** The model in the world, and back; its place, turn, heading and size there; and the size of its legs against the flagship's. */
  private readonly m = new Matrix4(); private readonly undo = new Matrix4(); private readonly at = new Vector3(); private readonly turn = new Quaternion(); private yaw = 0; private s = 1; private k = 1
  /** Where in his round he is drawn, rounds a second, and the share of it that a foot is down. */ private phase = 0; private pace = 0; private stand = 1; /** The same for both feet, and what the left one stands longer if he limps. */ private both = 1; private lame = 0
  /** How fast he goes by the rules. */ private vel: V3 = xyz()
  /** Metres a second he goes up by the slope he is on; and on steps, metres that he goes up beyond that for each one ahead. */ private hill = 0; private steep = 0; /** Metres that his feet come down further on for that. */ private ahead = 0
  /** How high he stood on the last two steps, and metres that he is drawn lower than that for a while: rules smooth the edges of steps, and on stairs and uphill at a sprint that lags behind. The hips make up for it. */ private stood = 0; private stands = 0; private sunk = 0; private sinks = 0; /** Where he is drawn, but as high as the ground is there. */ private readonly root = new Vector3()
  /** Local arm turns on the previous frame, including the wrist. */ private readonly prior = new Float32Array((B.handR + 1) * 4)
  private tick = -1; private last = 0; /** Nothing is remembered. */ private blank = true
  /** Every few centimetres of the way behind him: metres gone by then, and how high the ground was, as it is and as a line through steps, seen from what carries him. */ private readonly way = new Float64Array(96); private marks = 0; private gone = 0; private carrier: Cue['floor']['host']; private readonly was = new Vector3()
  /** Metres that each hand and each foot goes elsewhere, in the model, so that it, or what it swings, meets what he works on or whom he strikes. */ readonly leads: readonly [Vector3, Vector3, Vector3, Vector3] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  /** Of a blow: the steps that his feet take in it. Else nothing. */ footing?: Footing
  /** Which knee is high where his feet are on a wall, 1 the left one, -1 the right one; and what a habit wants on this picture. */ knee = -1; high?: number; private hangs = false
  /** He stands or walks: then his knees may bend for what his hands do, and those try longer. */ private slow = true
  /** Motion of the body over the ground, including what carries him. */
  private readonly strideVelocity = new Vector3()
  /** The first stride off the seat, and the last stride over a crest. */
  private coasting = false
  private rising = 0
  private crest = 0; /** Metres that he may step up here, on stairs; and the speed from which on he leaps over them, if he flows. */ private riser = 0; private leap = Infinity
  /** Metres the hips are lowered, and how far they go along with hands, in the model. */ private low = 0; private readonly sway = new Vector3(); /** How far his weight has gone over, and how far round his chest is, while he hangs or climbs. */ private readonly shifts = new Vector3(); private readonly turns = new Vector3(); /** Metres that his hips are closer to what he climbs, because his legs are short. */ private near = 0
  /** Where the feet of the pose come down ahead of him, if it says so. */ private falls: readonly [number, number] | undefined
  /** Else learned from the last footfall, in the model: how far aside the ball comes down, and how far ahead of half the way that a foot stands. */ private wide: number; private fore: number
  /** Lengths of the bones, and of a leg; left shoulder and hip at rest. */
  private readonly len: Float32Array; private readonly shoulder: Vector3; private readonly hip: Vector3; private readonly leg: number; private readonly compact: boolean
  /** The way the hands face while the picture is catching up with a sudden turn. */
  private readonly forward = new Vector3(0, 0, 1)
  private stair?: Stair
  /** A boot can be on the incline a stride before the body. */
  get onSlope() {
    for (const f of this.feet) if (f.lie.y < 0.998 || f.up.y < 0.998 || f.told && f.then.y < 0.998) return true
    return false
  }
  get descending() { return this.stair?.stride === 'down' }
  get onSteps() { return this.stair?.stride === 'up' && !!this.stair.span }
  /** On a descent the feet can be two steps apart vertically. The
   * higher step is under the back foot until the last weight shift. */
  toeSpace(name: 'footL' | 'footR') {
    const t = this.stair!, foot = this.feet[name === 'footL' ? 0 : 1]
    const level = t.edge.y - (t.finish || t.lead === foot.side ? 0 : t.rise)
    return Math.max(0, (foot.ball.y - level) / this.s - foot.sole)
  }
  private elbowTurn = 0
  /** The previous free hand in this frame's axes. */
  private readonly handBack = new Quaternion()
  /** Seconds left to rise from an idle gesture. */
  leaving = 0
  /** How far the chin is tipped up to clear a handle, in radians. */
  private chin = 0
  private readonly previousHip = new Vector3()
  /** Translation already accounted for by the join, in the new axes. */
  readonly moved = new Vector3()
  private readonly adjust = new Vector3()
  /** Upright surface ahead of a step or beside a trailing hand, in world space. */
  readonly wallAt = new Vector3()
  readonly wallOut = new Vector3()
  /** The same plane in the axes of the pose. Keep a trailing elbow off
   * the wall until the shoulders have come all the way round. */
  private readonly keepOff = new Vector3()
  private armRoom = Infinity
  private sinceLedge = Infinity
  /** His head was held off a wall on the last picture. */
  private browed = false
  /** palms: the middle of each closed hand from its wrist, at rest (palmsOf). Without it they are guessed from the forearm, which is up to 6 cm out. */
  constructor(private readonly body: Measures, private readonly below: Below, palms?: readonly [V3, V3],
    /** Keeps his head out of walls, and says whether it had to. */ private readonly crown?: (p: BodyPose, q: Cue, dt: number, reset: boolean) => boolean) {
    const { off, hip } = body
    this.len = Float32Array.from({ length: 22 }, (_, i) => i ? Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]) : 0); this.leg = this.len[B.footL] + this.len[B.footL - 1]
    const up = (to: Vector3, ...l: number[]) => { for (const i of l) to.add(_a.set(off[i * 3], off[i * 3 + 1], off[i * 3 + 2])); return to }; this.shoulder = up(new Vector3(hip.x, hip.y, hip.z), B.spine, B.middle, B.chest, B.shoulderL, B.armL); this.hip = up(new Vector3(hip.x, hip.y, hip.z), B.thighL)
    // A toy has short legs, a large head and the palm socket right at the wrist.
    this.compact = this.leg < 0.5 * this.shoulder.y
    this.wide = Math.abs(off[B.thighL * 3]); this.fore = 0.15 * this.leg
    this.feet = [new Foot('footL', B.thighL, 0, body), new Foot('footR', B.thighR, 1, body)]; const palm = (i: 0 | 1) => { const g = palms?.[i], f = this.len[B.handL]; return g ? new Vector3(g.x, g.y, g.z) : new Vector3(i ? -0.36 * f : 0.36 * f, -0.14 * f, 0) }
    this.hands = [new Hand('handL', B.armL, 1, palm(0)), new Hand('handR', B.armR, -1, palm(1))]; this.all = { handL: this.hands[0], handR: this.hands[1], footL: this.feet[0], footR: this.feet[1] }; this.four = [...this.hands, ...this.feet]
  }
  /** After the last push the boot still has to clear the wall. */
  get lastStep() { return this.feet[0].had ?? this.feet[1].had }
  /** Resting offset used for a held item even with no frame drawn. */
  socket(side: 0 | 1): V3 { return this.hands[side].palm }
  /** Where a hand lies on its place, in the model, as it was drawn last. */ palm(side: 0 | 1): V3 { return this.hands[side].at }
  /** A hand has let go of what it holds so far, 0..1, on the next picture. */ loosens(side: 0 | 1, off: number) { this.hands[side].off = off }
  /** @internal Current contact for the skeleton view. Each hand or boot
   * has its own point on a shared ledge, bar or moving support. */
  contact(name: LimbName, out: Vector3) {
    if (name === 'handL' || name === 'handR') {
      const hand = this.hands[name === 'handL' ? 0 : 1]
      if (!hand.grip || hand.lost) return false
      by(out.copy(hand.at), this.m, true)
    } else {
      const foot = this.feet[name === 'footL' ? 0 : 1]
      if (!foot.grip && !foot.on) return false
      out.copy(foot.grip ? foot.to : foot.at)
    }
    return true
  }
  /** Where a sole is on the ground now. Gives the way that the foot points, in radians, or nothing while it is in the air. */
  print(side: 0 | 1, at: Vector3): number | undefined { const f = this.feet[side]; if (f.grip || !f.on) return undefined; at.copy(f.at); return f.head }
  /** Where the ball of a foot was drawn last, in the world. */ ball(side: 0 | 1): V3 { return this.feet[side].ball }
  /** Forgets where everything was. */
  clear() { this.stair = undefined; this.moved.set(0, 0, 0); this.adjust.set(0, 0, 0); this.chin = this.leaving = 0; for (const f of this.feet) f.clear(); for (const h of this.hands) h.clear(); this.help.set(0, 0, 0); this.sway.set(0, 0, 0); this.shifts.set(0, 0, 0); this.turns.set(0, 0, 0); this.near = this.low = this.sunk = this.sinks = this.ahead = this.steep = 0; this.marks = 0; this.tick = -1; this.blank = true }

  /** Lowers the hips once for all four, then heel, reach, wrist. alpha: how far the picture is between the step before and this one; on: what he is on by then, for he may land only at the end of it. */
  solve(p: BodyPose, now: Cue, dt: number, care: Care, alpha = 1, on = now.on, off = 0, senses?: Senses) {
    this.surfaceHost = undefined
    this.elbowTurn = 14 * dt
    this.forward.set(Math.sin(off), 0, Math.cos(off))
    if (now.still && now.tick !== this.tick || care > 1) { if (!this.blank) this.clear(); if (care > 2 || care > 1 && (on !== 'ground' || now.floor.out.y > 0.996)) return } const { blank } = this; this.blank = false
    const { m, turn, feet } = this; m.fromArray(p.at).decompose(this.at, turn, _a); this.s = _a.y; this.undo.copy(m).invert(); _a.copy(AHEAD).applyQuaternion(turn); const old = this.yaw; this.yaw = Math.atan2(_a.x, _a.z); if (!blank && Math.abs(wrapAngle(this.yaw - old)) > AT_ONCE) { _q.setFromAxisAngle(UP, old - this.yaw); _r.copy(_q).invert(); for (const h of this.hands) h.turned(_q, _r); this.help.applyQuaternion(_q); this.sway.applyQuaternion(_q); this.previousHip.applyQuaternion(_q) } this.k = this.leg * this.s / 0.876
    // A catch can change both the root and the heading. Apply the translation
    // only after the old wrists have been turned into the new axes.
    if (this.moved.lengthSq() > 0) {
      if (!blank) {
        for (const h of this.hands) h.moved(this.moved)
        this.previousHip.sub(this.moved)
      }
      this.moved.set(0, 0, 0)
    }
    if (care > 1) { this.blank = true; for (const f of feet) this.lie(f, p, now.floor.out); return }
    const angle = wrapAngle(old - this.yaw)
    this.handBack.setFromAxisAngle(UP, Math.abs(angle) > AT_ONCE ? 0 : angle)
    const oldGround = this.stands
    this.vel = now.vel; const v = flat(now.vel.x, now.vel.z), n = now.tick - this.tick; if (n) { const d = (now.phase - this.last + 1) % 1 * 60 / n; this.pace = n > 0 && n < 8 && d > 0 && d < 4 ? d : stepsAt(v, 1.78 * this.k) / 2; this.last = now.phase; this.tick = now.tick; this.stood = n === 1 && !blank ? this.stands : now.pos.y; this.stands = now.pos.y }
    this.slow = on === 'ground' && v < 2 * Math.max(1, this.k) && (!now.body.move.hands /* a move that needs them has bent down for it already */ || now.body.name === 'pull'); this.phase = (now.phase - (1 - alpha) * this.pace / 60 + 1) % 1; this.falls = p.gait?.ahead; this.both = p.gait?.stand ?? down(v / Math.sqrt(this.k)); this.lame = p.gait?.lame ?? 0
    this.coasting = now.body.name === 'hill_slide'; this.hangs = now.body.name === 'hang'
    // His right knee is the one that goes over an edge first: it is high from the start.
    this.knee = blank || now.body.t < 1.5 * dt ? -1 : this.knee + ((this.high ?? -1) - this.knee) * (1 - Math.exp(-7 * dt)); this.high = undefined
    this.rising = this.coasting ? 0.093 : now.body.name === 'go' && !blank ? Math.max(0, this.rising - dt) : 0
    this.leap = senses?.b.flows ? LEAPS * Math.sqrt(this.k) : Infinity
    const mode = on !== 'ground' && !this.footing?.on /* thrown up by a hand's breadth he keeps his feet on the ground */ ? FREE : this.footing ? STAND : now.body.move.look.feet === 'free' ? SLIDE : now.going ? GAIT : v > (feet[0].mode === SLIDE ? 0.6 : 1.2) * this.k ? SLIDE : STAND
    const [L, R] = feet, y = lerp(this.stood, this.stands, alpha)
    const low = on === 'ground' && Math.abs(y - this.at.y) < 0.5 * Math.max(1, this.k) ? y - this.at.y : 0
    // At a crest the ray can go from uphill to level in one step.
    // Finish the swing without dropping the toe through the edge.
    this.crest = blank || mode !== GAIT ? 0 :
      this.hill > 1.6 && now.floor.out.y > 0.998 ? 0.061 : Math.max(0, this.crest - dt)
    // On a turning deck the motion at his feet includes the sweep of
    // the deck itself. Measure it between the same pictures as the boots.
    const support = now.floor.host
    if (support && support.body?.kind !== 'static' && this.marks) this.strideVelocity.copy(this.at).sub(this.was).divideScalar(dt)
    else this.strideVelocity.copy(now.vel)
    this.root.copy(this.at).setY(this.at.y + low)
    // Both boots can come to rest on a narrow sill even when the centre
    // of the body is just short of it. Rise with the weight on the soles.
    const highStep = mode === STAND && !now.job && L.on && R.on && L.up.y > 0.97 && R.up.y > 0.97 && Math.abs(L.at.y - R.at.y) < 0.06 * this.k
    const to = highStep ? clamp(Math.min(L.at.y, R.at.y) - this.at.y, 0, 0.55 * this.k) : mode === GAIT ? low : 0
    const w = 20, e = Math.exp(-w * dt), d = this.sunk - to, q = this.sinks + w * d
    this.sunk = to + (d + q * dt) * e; this.sinks = (this.sinks - w * q * dt) * e
    if (!care && senses && senses.b.m.s.step > (this.compact ? 0.82 : 0.35) * this.leg * this.s) {
      const drop = n > 0 && n < 6 && !blank ? oldGround - this.stands : 0
      this.stairs(this.stair ??= new Stair(), p, now, senses, dt, mode, v, drop)
    } else if (this.stair) this.stair = undefined
    const n0 = now.floor.out; this.hill = -(n0.x * now.vel.x + n0.z * now.vel.z) / Math.max(0.3, n0.y); if (mode !== GAIT) this.steep = 0
    // Uphill his feet come down further ahead of him, downhill nearer: so both legs reach.
    // On stairs his feet go as high as the rules let him step, however short his legs are.
    this.riser = mode === GAIT && senses && (now.floor.treads || v > this.leap) ? senses.b.m.s.step + 0.02 : 0
    const grade = v > 0.3 ? clamp(this.hill / v + this.steep, -1, 1) : 0; this.ahead = damp(this.ahead, 0.47 * this.k * grade / (1 + grade * grade), 10, dt)
    // Who stands and has turned or been pushed steps after, one foot at a time, first the one that is further off. Not as long as he is still coming out of a landing; but whoever gets up with his legs far apart draws them in as he rises, first the one that is out to the side.
    const F = this.footing, kicks = !!F && !isFinite(F.from[0] + F.from[1]) /* that foot goes with the pose, and the other one carries him */, far = kicks ? 0 : Math.max(L.far, R.far); if (mode === STAND && L.on && R.on && far > (!F || F.done ? 1 : 3.2 /* something has moved him on in the middle of a blow */) && (Math.max(L.due, R.due) < -0.15 || far > 1.8)) { const f = (Math.min(L.far, R.far) > 1 ? this.aside(R) > this.aside(L) : R.far > L.far) ? R : L; f.mode = STEP; f.on = f.asks = f.told = false; f.since = 0; f.last = far > 1.8 ? 0.24 : 0.2 + 0.1 * clamp(f.far / 6) }
    if (F && mode === STAND) { this.strides(F); if (kicks) for (const f of feet) if (f.mode === STEP && F.from[f.side] === Infinity) f.mode = STAND /* it does not come down again before it has struck */ }
    const stair = this.stair?.span && this.stair.u > 0 ? this.stair : undefined
    if (mode === FREE || stair) this.marks = 0
    else this.mark(now)
    if (!stair) for (const f of feet) this.plan(f, p, now, dt, mode === STAND && f.mode === STEP ? STEP : mode)
    const lowering = now.load && now.job?.name === 'set_down' && now.job.beat === 'down' ? now.job.u : 0
    for (const h of this.hands) this.aim(h, p, now, dt)
    this.weigh(p, on, dt)
    const job = now.job?.name, wheel = this.compact && job === 'valve'
    const single = this.compact && (job === 'button' || job === 'lever' || job === 'crank' || job === 'cord' || job === 'pump')
    const key = this.compact && job === 'key', gate = this.compact && job === 'gate'
    this.sinceLedge = now.body.name === 'sidle' ? 0 : blank || now.body.name !== 'go' ? Infinity : this.sinceLedge + dt
    const trail = !now.job && now.body.name === 'go' && (this.hands[0].grip?.palm === 'brush' || this.hands[1].grip?.palm === 'brush')
    this.armRoom = Infinity
    if ((this.sinceLedge < 0.38 || trail) && this.wallOut.lengthSq() > 0.9) {
      this.keepOff.copy(this.wallOut).applyQuaternion(_q.copy(this.turn).invert())
      if (this.keepOff.z > -0.45 || this.sinceLedge < 0.125) this.armRoom = _a.subVectors(this.at, this.wallAt).dot(this.wallOut) / this.s
    }
    const high = gate || key || this.compact && (job === 'take' || single && job !== 'cord')
    const bars = +(this.hands[0].grip?.palm === 'bar') + +(this.hands[1].grip?.palm === 'bar'), pair = job === 'door' && bars === 2
    if (stair) {
      this.low = 0
      this.shift(p.P, _a.set(0, this.sunk / this.s, 0))
      for (const f of feet) this.stairFoot(stair, f, p, now, dt, v)
    } else this.sink(p, dt, mode, lowering, high, key || gate, pair, gate && now.job?.beat === 'lift')
    this.seen.slip = this.seen.under = this.seen.short = 0
    for (const f of feet) this.bend(f, p, dt, now.body.move.look.stance === 'clamber')
    this.lean(p, dt, lowering, wheel, single, key, pair, job === 'door' && bars === 1 && now.job!.beat === 'push')
    if (this.stair && !this.compact) this.stairBalance(this.stair, p, now, dt)
    // The chin of a big-headed rig can project almost as far as the hands.
    if (wheel || single || this.chin > 1e-5) {
      const head = _r.fromArray(p.G, B.head * 4)
      const pitch = Math.asin(clamp(-_f.copy(AHEAD).applyQuaternion(head).y, -1, 1))
      const lift = wheel || single ? Math.max(0, pitch + (wheel ? 0.39 : 0.21)) : 0
      this.chin = damp(this.chin, lift, 22, dt)
      head.premultiply(_q.setFromAxisAngle(_axis.set(1, 0, 0), -this.chin)).toArray(p.G, B.head * 4)
    }
    if (this.compact) {
      if (key || gate || this.adjust.lengthSq() > 1e-8) this.lastReach(p, key || gate, dt)
      if (care < 1) this.crown?.(p, now, dt, blank)
    // Anybody else leans further than he is wide only at a run: then a wall at the height of his face is what counts.
    } else if (care < 1 && (this.browed || this.wallOut.lengthSq() > 0.9 && now.roof === Infinity /* under that he ducks */)) this.browed = this.crown?.(p, now, dt, blank) ?? false
    const quick = care < 1 || this.leaving > 0 || now.body.name === 'pound' || now.body.name === 'air_jump' || now.body.name === 'land_roll'
    const travel = 22.5 * dt / this.s
    for (const h of this.hands) this.grasp(h, p, dt, !blank && (quick || h.folding) ? travel : 0)
    if (this.stair) this.stair.last = this.at.y + p.P[1] * this.s
    this.previousHip.fromArray(p.P)
    if (this.leaving > 0) this.leaving -= dt
    // Near extension the elbow can change sides without the hand moving at all. Limit roll
    // about each bone, leaving its endpoints alone. Give the grip full authority by contact.
    const half = dt * 12, threshold = Math.cos(half)
    for (const h of this.hands) {
      this.limitRoll(p.G, h.first, blank, half, threshold)
      this.limitRoll(p.G, h.first + 1, blank, half, threshold, h.share)
      const o = 4 * (h.first + 2), rel = _q.fromArray(p.G, o - 4).invert().multiply(_t.fromArray(p.G, o))
      if (!blank && h.share < 1 && Math.abs(rel.dot(_r.fromArray(this.prior, o))) < threshold) {
        // Take the remaining turn over the remaining reach. A trailing hand on
        // a wall must still be able to follow its surface around a corner.
        const angle = _r.angleTo(rel), left = Math.max(0, h.way - h.t)
        const by = h.share && h.grip && h.grip.kind !== 'plane' ? angle * dt / (left + dt) : angle - Math.PI * (1 - h.share)
        rel.copy(_r.rotateTowards(rel, Math.max(2 * half, by)))
        _r.fromArray(p.G, o - 4).multiply(rel).toArray(p.G, o)
        h.drawn.copy(_r)
      }
      // While travelling to or from a support the elbow can pass the wrist.
      // Keep a free wrist within its bend, without moving a planted palm.
      if (!h.held) {
        const arm = _a.fromArray(this.body.off, (h.first + 2) * 3).normalize(), fingers = _d.set(h.side, 0, 0).applyQuaternion(rel)
        const c = arm.dot(fingers)
        if (c < 0.09) {
          const axis = _e.crossVectors(fingers, arm)
          if (axis.lengthSq() > 1e-7) {
            rel.premultiply(_r.setFromAxisAngle(axis.normalize(), Math.acos(clamp(c, -1, 1)) - 1.48))
            h.drawn.fromArray(p.G, o - 4).multiply(rel).toArray(p.G, o)
          }
        }
      }
      rel.toArray(this.prior, o)
    }
  }
  /** Project the change of orientation onto the axis to the next joint. Only the excess twist
   * is taken back, so the swing towards a moving target is immediate. */
  private limitRoll(G: Float32Array, i: number, blank: boolean, half: number, threshold: number, grasp = 0) {
    const o = i * 4, prior = this.prior, local = _t.fromArray(G, o - 4).invert().multiply(_q.fromArray(G, o))
    if (!blank && Math.abs(local.dot(_r.fromArray(prior, o))) < threshold) {
      const rel = _q.copy(local).invert().multiply(_r), axis = _a.fromArray(this.body.off, (i + 1) * 3).normalize()
      const delta = Math.atan2((rel.x * axis.x + rel.y * axis.y + rel.z * axis.z) * (rel.w < 0 ? -1 : 1), Math.abs(rel.w))
      if (Math.abs(delta) > half) {
        let roll = 2 * (delta - Math.sign(delta) * half)
        if (grasp) {
          // The palm is fixed on its grip. Only take up as much of a sudden twist at
          // the forearm as the wrist can give without winding it past its useful range.
          const w = _q.fromArray(G, o).invert().multiply(_s.fromArray(G, o + 4))
          const twist = wrapAngle(2 * Math.atan2(w.x * axis.x + w.y * axis.y + w.z * axis.z, w.w))
          const room = Math.max(0.98, Math.abs(twist)) + Math.PI * (1 - grasp)
          // Unwrap at the previous forearm. Wrapping after the step can
          // select the opposite half of the circle when the palm passes
          // a half turn and flip the forearm underneath a steady hand.
          const previous = wrapAngle(twist - 2 * delta), goal = previous + 2 * Math.sign(delta) * half
          roll = twist - clamp(goal, -room, room)
        }
        _q.setFromAxisAngle(axis, roll); local.multiply(_q)
        _r.fromArray(G, o).multiply(_q).toArray(G, o)
      }
    }
    local.toArray(prior, o)
  }

  // ---- feet ----
  /** A tall riser needs a weight transfer. Measure in the world so a
   * sideways approach, a different leg length and a scaled model agree.
   * Only the pose travels this path. The mover keeps its own course. */
  private stairs(t: Stair, p: BodyPose, now: Cue, senses: Senses, dt: number, mode: number, v: number, drop: number) {
    const { s, root, at } = this, leg = this.leg * s, limit = senses.b.m.s.step
    const { along, normal, edge } = t, x = now.vel.x / (v || 1), z = now.vel.z / (v || 1)
    const go = now.body.name === 'go' && !now.job, walking = mode === GAIT || mode === STAND
    // When both probes found clear ground, the rest of this tick
    // can use it too. Always advance an active climb between ticks.
    if (!this.compact && !t.span && !t.back && t.offset.lengthSq() < 1e-10 && go && mode === GAIT) {
      if (t.checked === now.tick) return
      t.checked = now.tick
    } else t.checked = -1
    if (t.finish) {
      if (go && walking && t.u < 1) {
        t.u = Math.min(1, t.u + dt / t.duration)
        this.sunk = (1 - smooth(0, 1, t.u)) * (t.start - at.y - p.P[1] * s)
        this.sinks = 0
        if (t.finish === 'back') this.room(t, p, now, dt, mode, v, limit)
        return
      }
      t.span = 0; t.finish = t.stride = undefined
    }
    if (!this.compact && this.downstairs(t, p, now, senses, dt, go && walking, v, limit)) return
    // On the way down look back at the riser just crossed. The picture may
    // cover several simulation ticks, or several pictures may share a tick.
    if (go && walking && now.floor.treads < 2 /* or he goes by the round of his gait */ && now.floor.out.y > 0.94 && v > 0.2 && drop > 0.51 * leg && drop < limit + 0.035 && t.last !== undefined) {
      const pos = now.pos
      const hit = senses.cast(pos.x, pos.y + 0.286 * leg, pos.z, -x, 0, -z, Math.max(0.7 * leg, v * dt + 0.07))
      if (hit && Math.abs(hit.normal.y) < 0.42 && hit.normal.x * x + hit.normal.z * z > 0.41 && (senses.owner(hit)?.body?.kind ?? 'static') === 'static') {
        const more = t.rise < 0 && root.distanceToSquared(edge) < 0.62
        t.stride = undefined; t.rise = -drop; t.span = leg * lerp(1.04, 1.7, smooth(0.78, 1.33, drop / leg))
        t.start = t.last; t.u = 0
        normal.set(hit.normal.x, 0, hit.normal.z).normalize()
        edge.set(pos.x - x * hit.timeOfImpact, pos.y, pos.z - z * hit.timeOfImpact)
        along.set(x, 0, z)
        const [l, r] = this.feet
        t.lead = more ? 1 - t.lead : along.dot(_f.subVectors(l.ball, r.ball)) > 0 ? 0 : 1
        for (const f of this.feet) f.from.copy(f.ball).sub(at)
      }
    }
    const face = normal.dot(along)
    let gap = face > 0 ? normal.dot(_d.subVectors(edge, root)) / face : 0
    let passed = false, stopped = false
    if (t.span) {
      if (t.rise < 0) {
        if (!go || t.u >= 1 || !(walking || mode === SLIDE)) t.span = 0
      } else {
        const follow = t.stride ? 0.026 * leg : leg * lerp(0.18, 0.43 - 0.125 * smooth(2.3, 4.2, v), smooth(0.6, 1.05, t.rise / leg))
        const away = normal.x * x + normal.z * z < 0.36 || along.x * x + along.z * z < 0.6
        if (!go || mode !== GAIT || away || !now.asked && t.u < 0.79 || gap < -follow || v < 0.21) {
          // The back foot still has to come up after the hips cross.
          // If he stopped short, bring the lifted foot back down instead.
          passed = go && mode === GAIT && !away && !!t.stride && gap < -follow
          stopped = !passed && !!t.stride && go && walking && (gap >= 0 || !now.asked || away)
          if (t.u < 0.98 && mode !== FREE) for (const f of this.feet) {
            f.speed.set(now.vel.x, 0, now.vel.z)
            f.mode = mode; f.age = f.due = f.picked = 0; f.free = true
            f.on = f.asks = f.stood = false
          }
          t.span = 0
        }
      }
    }
    if (!stopped && !t.span && go && mode === GAIT && now.asked > 0.1 && v > 0.26 && now.floor.out.y > 0.98 && t.last !== undefined) {
      gap = this.nextStep(t, now, senses, passed, leg, limit, v, x, z, dt)
    }
    if ((passed || stopped) && !t.span) {
      const back = stopped && now.pos.y < edge.y - 0.12 * leg
      if (back) t.lead = 1 - t.lead
      this.finishSteps(t, p, back ? 'back' : 'level', dt, stopped ? 0.255 : clamp(0.57 * leg / v, 0.135, 0.255))
      if (back) this.room(t, p, now, dt, mode, v, limit)
      return
    }
    if (t.span) {
      const hip = edge.y + this.body.hip.y * s
      let y: number
      if (t.rise < 0) {
        // Even when braking he finishes lowering himself onto the tread.
        const u = t.u = clamp(Math.max(t.u + dt * 2.94, -gap / t.span))
        const high = smooth(0.75, 1.35, -t.rise / leg)
        const aim = hip - leg * lerp(0.12, 0.24, high)
        const progress = lerp(smooth(0, 1, u), u, smooth(1.7, 4.4, v))
        y = lerp(t.start, aim, progress) + leg * lerp(0.16, 0.32, high) * u * (1 - u)
      } else {
        const u = t.u = clamp((t.span - gap) / Math.max(t.span - 0.04 * leg, 0.02 * leg))
        if (t.stride) {
          const end = hip - (t.tread ? 0.27 : 0.277) * leg
          // The first step starts nearly upright. On a flight the
          // supporting knee is bent already and the rise continuous.
          const rate = end - t.start < t.rise * 0.63 ? smooth(0.21, 1, u) : lerp(smooth(0, 1, u), u, 0.77)
          y = lerp(t.start, end, rate)
        } else {
          const up = smooth(0, 0.645, u), aim = hip - 0.225 * leg
          const bounce = lerp(t.start, aim, up) + 0.35 * leg * (up - smooth(0.645, 1, u))
          const run = lerp(t.start, aim, u) + 1.52 * leg * u * (1 - u)
          const walk = lerp(t.start, aim + 0.15 * leg, u) + 0.39 * leg * u * (1 - u)
          y = lerp(walk, lerp(bounce, run, smooth(2.2, 4.5, v)), smooth(0.58, 1.1, t.rise / leg))
        }
      }
      this.sunk = y - at.y - p.P[1] * s; this.sinks = 0
    } else t.u = 0
    this.room(t, p, now, dt, mode, v, limit)
  }

  private finishSteps(t: Stair, p: BodyPose, how: NonNullable<Stair['finish']>, dt: number, seconds: number) {
    t.finish = how; t.duration = seconds; t.u = Math.min(1, dt / seconds)
    t.span = this.leg * this.s; t.start = t.last!
    for (const f of this.feet) f.from.copy(f.ball)
    this.sunk = t.start - this.at.y - p.P[1] * this.s; this.sinks = 0
  }
  /** Verify the top separately. An edge alone can be a fence or the
   * apron under an overhang. The ramp beyond the last step is a slope. */
  private tread(x: number, y: number, z: number, up: number, down: number, steep: number) {
    if (this.below(_d.set(x, y, z), up, down, _way) && wayDrawn(_way, _way.out, _f).y > steep) return gripDrawn(_way, _f).y
  }

  /** First vertical face in front. Two close, shallow treads can be
   * taken together if the second really is the same rise again. */
  private nextStep(t: Stair, now: Cue, senses: Senses, passed: boolean, leg: number, limit: number, v: number, x: number, z: number, dt: number) {
    const { root, compact } = this, { edge, normal, along } = t
    const far = passed ? clamp(0.44 * leg + 0.22 * v, 0.835 * leg, 1.49 * leg) :
      compact ? Math.min(1.79 * leg, 1.05 * leg + v * 0.11) : Math.min(1.03 * leg, 0.58 * leg + 0.068 * v)
    // At high refresh rates he can already be over the previous edge
    // while the floor he is drawn on is still coming up to meet him.
    const base = passed ? Math.max(root.y, edge.y) : root.y
    const hit = senses.cast(root.x, base + (compact ? 0.398 : 0.11) * leg, root.z, x, 0, z, far)
    if (!hit || Math.abs(hit.normal.y) >= 0.24 || hit.normal.x * x + hit.normal.z * z >= -0.6 ||
        (senses.owner(hit)?.body?.kind ?? 'static') !== 'static') return 0
    const d = hit.timeOfImpact
    if (d <= 0.02) return 0
    let top = this.tread(root.x + x * (d + 0.06), base, root.z + z * (d + 0.06), limit + 0.03, 0.02, 0.97)
    // Legs too short for two treads at a time take them one by one, however fast he is.
    const leaps = top !== undefined && 2 * (top - base) < SHORT * leg
    if (top === undefined || leaps && v > this.leap && top - base < (compact ? 0.86 : 0.33) * leg) return 0
    let tread = 0
    if (!compact && top - base > 0.105 * leg && top - base < 0.33 * leg && top > now.pos.y + 0.035 * leg) {
      const next = senses.cast(root.x + x * (d + 0.05), top + 0.095 * leg, root.z + z * (d + 0.05), x, 0, z, 0.51 * leg)
      if (next && Math.abs(next.normal.y) < 0.18 && hit.normal.x * next.normal.x + hit.normal.z * next.normal.z > 0.93) {
        const run = next.timeOfImpact + 0.05, over = d + run + 0.048
        const high = this.tread(root.x + x * over, base, root.z + z * over, limit + 0.05, 0.06, 0.97)
        if (run > 0.18 * leg && high !== undefined && Math.abs(high - top - (top - base)) < 0.04 && high > top + 0.07 * leg) {
          tread = run; top = high
        }
      }
    }
    if (top > base + limit + 0.003 || !tread && top <= Math.max(base, now.pos.y) + (compact ? 0.56 : 0.352) * leg) return 0
    // Who takes more treads at a time than that leaps up them by the round of his gait.
    if (leaps && now.floor.treads > (tread ? 2 : 1)) return 0
    normal.set(-hit.normal.x, 0, -hit.normal.z).normalize()
    edge.set(root.x + x * d, top, root.z + z * d)
    along.set(x, 0, z)
    t.tread = tread; t.rise = top - base; t.span = Math.min(far, d + 0.62 * v * dt); t.start = t.last!
    t.stride = !compact && v < 7 && t.rise < 0.76 * leg ? 'up' : undefined
    const [l, r] = this.feet
    t.lead = l.on ? 1 : r.on ? 0 : +(along.dot(_f.subVectors(l.ball, r.ball)) > 0)
    if (t.stride) {
      // A boot high in the air is already on its way up. Keep a low
      // one beside the riser where it can take the other foot's weight.
      const a = along.dot(_f.subVectors(edge, l.ball)), b = along.dot(_f.subVectors(edge, r.ball))
      const near = a < b ? l : r, back = near === l ? r : l
      if (near.ball.y > root.y + 0.31 * leg && near.ball.y > back.ball.y + 0.17 * leg && !near.on) t.lead = near.side
      else if (Math.min(a, b) < 0.74 * leg && Math.abs(a - b) > 0.12 * leg) t.lead = 1 - near.side
      const prop = this.feet[1 - t.lead], room = normal.dot(_f.subVectors(edge, prop.at))
      t.fixed = prop.stood && prop.on && room > 0.162 * leg && room < 0.52 * leg && Math.abs(prop.at.y - base) < 0.032
    }
    for (const f of this.feet) f.from.copy(f.ball)
    return d
  }

  /** Looking back from just beyond a drop finds its vertical face.
   * Place the foot on the flat below it before the hips get there.
   * At a full sprint the longer airborne stride already clears it. */
  private downstairs(t: Stair, p: BodyPose, now: Cue, senses: Senses, dt: number, walk: boolean, v: number, limit: number) {
    const started = t.stride === 'down'
    if (!started && (t.span || !walk || v < 0.3 || v > Math.min(6.75, this.leap) || now.floor.host?.data.belt)) return false
    if (!walk) {
      t.stride = undefined; t.span = 0
      for (const f of this.feet) { f.free = true; f.mode = FREE; f.age = 0; f.on = f.stood = false }
      return false
    }
    const { along, normal, edge } = t, { root, s } = this, leg = this.leg * s
    const x = now.vel.x / (v || 1), z = now.vel.z / (v || 1), end = 0.18 * leg
    const gap = normal.dot(_f.subVectors(edge, root)) / Math.max(0.4, normal.dot(along))
    // How far the steps still carry him after the stick comes back.
    // Shorten a pair to one step while the foot is still behind him.
    const brake = senses.b.hand.stop * senses.b.e.speed / 5.5
    const coast = (now.pos.x - root.x) * x + (now.pos.z - root.z) * z + 0.5 * v * Math.max(0, v / Math.max(0.1, brake) - 1 / 60)
    const remaining = now.asked > 0.05 ? Infinity : Math.max(0, coast) + 0.035
    if (started && t.tread && gap + t.tread > remaining && t.u < 0.52) {
      t.tread = 0; t.rise *= 0.5; edge.y -= t.rise
    }
    if (started && (along.x * x + along.z * z < 0.55 || v < 0.2 || !now.asked && v < 0.64)) {
      if (t.tread && now.pos.y < edge.y + 0.055 * leg) edge.addScaledVector(along, t.tread)
      edge.y = now.pos.y
      this.finishSteps(t, p, 'stop', dt, 0.248)
      return true
    }
    if (started && gap >= -end) {
      t.u = clamp((t.span - gap) / (t.span + end))
    } else {
      if (t.last === undefined || v <= 0.315 || !started && (now.asked <= 0.1 || now.floor.out.y <= 0.978)) return false
      if (!this.findDrop(t, senses, started, remaining, limit, leg, v, x, z, dt)) {
        if (!started) return false
        this.finishSteps(t, p, remaining < 0.38 * leg ? 'stop' : 'level', dt, clamp(0.5 * leg / v, 0.155, 0.265))
        return true
      }
    }
    const hip = edge.y + this.body.hip.y * s - 0.04 * leg
    this.sunk = lerp(t.start, hip, lerp(smooth(0, 1, t.u), t.u, 0.54)) - this.at.y - p.P[1] * s
    this.sinks = 0
    return true
  }

  private findDrop(t: Stair, senses: Senses, started: boolean, remaining: number, limit: number, leg: number, v: number, x: number, z: number, dt: number) {
    const { root } = this, { normal, along, edge } = t, base = started ? edge.y : root.y
    const far = started ? Math.max(0.92 * leg, 0.35 * leg + 0.145 * v) : Math.min(1.29 * leg, lerp(0.94, 0.86, smooth(2.3, 5, v)) * leg + 0.043 * v)
    const hit = senses.cast(root.x + x * far, base - 0.083 * leg, root.z + z * far, -x, 0, -z, far + 0.055)
    if (!hit || Math.abs(hit.normal.y) >= 0.19 || hit.normal.x * x + hit.normal.z * z <= 0.62) return false
    const host = senses.owner(hit)
    if (host?.data.belt || (host?.body?.kind ?? 'static') !== 'static') return false
    const d = far - hit.timeOfImpact
    if (d <= 0 || d > remaining) return false
    let top = this.tread(root.x + x * (d + 0.06), base, root.z + z * (d + 0.06), 0.032, limit + 0.047, 0.985)
    if (top === undefined) return false
    let tread = 0
    if (base - top > 0.107 * leg && base - top < 0.321 * leg) {
      const peek = d + 0.56 * leg
      const next = senses.cast(root.x + x * peek, top - 0.092 * leg, root.z + z * peek, -x, 0, -z, 0.56 * leg)
      if (next && Math.abs(next.normal.y) < 0.22 && hit.normal.x * next.normal.x + hit.normal.z * next.normal.z > 0.938) {
        const run = 0.56 * leg - next.timeOfImpact, over = d + run + 0.06
        if (run > 0.19 * leg && d + run <= remaining) {
          const low = this.tread(root.x + x * over, top, root.z + z * over, 0.038, limit + 0.044, 0.966)
          if (low !== undefined && Math.abs(low - top + (base - top)) < 0.038) { top = low; tread = run }
        }
      }
    }
    if (base - top <= 0.136 * leg || base - top >= Math.min(limit + 0.023, 0.78 * leg) || senses.b.treads > (tread ? 2 : 1)) return false
    // At a walk, finish the approach until there is a foot that can
    // support him near the edge. Otherwise the first stride splits.
    const [l, r] = this.feet
    if (!started && v < 3.2 && d > 0.59 * leg) {
      const forward = Math.max(x * (l.ball.x - root.x) + z * (l.ball.z - root.z), x * (r.ball.x - root.x) + z * (r.ball.z - root.z))
      if (d - forward > 0.446 * leg) return false
    }
    normal.set(hit.normal.x, 0, hit.normal.z).normalize()
    along.set(x, 0, z); edge.set(root.x + x * d, top, root.z + z * d)
    t.stride = 'down'; t.rise = top - base; t.tread = tread
    t.start = t.last!; t.span = Math.max(0.08, d + 0.52 * v * dt)
    t.u = clamp((t.span - d) / (t.span + 0.18 * leg))
    t.fixed = true
    if (started) t.lead = 1 - t.lead
    else {
      t.lead = l.on !== r.on ? +l.on : +(along.dot(_f.subVectors(l.ball, r.ball)) < 0)
      const a = normal.dot(_f.subVectors(edge, l.ball)), b = normal.dot(_f.subVectors(edge, r.ball))
      const near = a < b ? l : r, close = Math.min(a, b)
      if (close < 0.58 * leg && Math.abs(a - b) > 0.13 * leg && (v < 7 || near.on)) {
        t.lead = 1 - near.side
        t.fixed = near.on && close >= 0.04 * leg && close <= 0.32 * leg
      }
    }
    for (const f of this.feet) f.from.copy(f.ball)
    return true
  }

  /** When he stops partway up a step, leave room for toes in front or
   * heels behind. Check the face is still there after turning away. */
  private room(t: Stair, p: BodyPose, now: Cue, dt: number, mode: number, v: number, limit: number) {
    const { root, s } = this, { edge, normal, offset } = t, leg = this.leg * s
    const gap = _f.subVectors(edge, root).dot(normal), near = _f.lengthSq() < 1.45 || t.back < 0 && !this.compact
    const walking = mode === GAIT || mode === STAND
    const back = (this.compact ? 1.25 : 0.38) * leg
    t.back = 0
    if (near && walking && !now.job && (!t.span || t.finish === 'back') && gap < back && gap > -0.03 && edge.y > root.y + (this.compact ? 0.68 : 0.26) * leg) {
      _d.copy(root).addScaledVector(normal, gap + 0.05)
      if (this.below(_d, limit + 0.035, 0.05, _way) && Math.abs(gripDrawn(_way, _f).y - edge.y) < 0.04) t.back = gap - back
    }
    if (near && t.rise < 0 && (!now.asked || v < 0.63) && (walking || mode === SLIDE) && Math.abs(root.y - edge.y) < 0.1) {
      const room = 0.83 * leg * smooth(0, 0.74, t.u || 1)
      if (-gap < room && gap < 0.05) {
        _d.copy(root).addScaledVector(normal, gap - 0.06)
        if (this.below(_d, limit + 0.035, 0.055, _way) && gripDrawn(_way, _f).y > edge.y + 0.06) t.back = room + gap
      }
    }
    if (offset.lengthSq() < 1e-10 && !t.back) return
    const rate = t.back * t.back > offset.lengthSq() ? (this.compact ? 33 : 21) : 16
    offset.lerp(_f.copy(normal).multiplyScalar(t.back), 1 - Math.exp(-rate * dt))
    const d = _d.copy(offset).applyQuaternion(_q.copy(this.turn).invert()).divideScalar(s)
    for (let i = 0; i < p.P.length; i += 3) { p.P[i] += d.x; p.P[i + 2] += d.z }
  }

  /** The feet set the rhythm here. Match the hands to the opposite
   * knee and let the eyes lead a descent without pitching the head
   * through the whole rise of the hips. */
  private stairBalance(t: Stair, p: BodyPose, now: Cue, dt: number) {
    const active = t.stride && t.span && now.body.name === 'go' && !now.job
    if (!active && Math.abs(t.pitch) + Math.abs(t.left) + Math.abs(t.right) + Math.abs(t.gaze) + t.open < 1e-4) return
    const { G, P } = p, rise = Math.abs(t.rise) / (this.leg * this.s), down = t.stride === 'down'
    const load = active ? (t.finish ? 1 - smooth(0, 0.93, t.u) : 1) * smooth(0.18, 0.45, rise) : 0
    const pitch = Math.atan2(P[14] - P[2], P[13] - P[1])
    const shift = clamp((P[19 * 3 + 2] - P[15 * 3 + 2]) / this.leg, -0.63, 0.63)
    const forward = down ? 0.136 : 0.295 + 0.067 * Math.max(0, 1 - Math.abs(shift) / 0.45)
    t.pitch = damp(t.pitch, load * clamp(forward - pitch, -0.06, 0.39), 19, dt)
    turn(p, B.spine, B.handR, _q.setFromAxisAngle(_a.set(1, 0, 0), t.pitch), _b.fromArray(P, 3 * B.spine))
    const d = _d.copy(AHEAD).applyQuaternion(_q.fromArray(G, B.head * 4)), look = Math.atan2(-d.y, d.z)
    t.gaze = damp(t.gaze, load * clamp((down ? 0.342 : 0.188) - look, -0.32, 0.32), 16, dt)
    turn(p, B.neck, B.head, _q.setFromAxisAngle(_a.set(1, 0, 0), t.gaze), _b.fromArray(P, 3 * B.neck))
    t.open = damp(t.open, load * (down ? 0.136 : 0.075), 18, dt)
    for (const h of this.hands) {
      const b = h.first, sign = b === B.armL ? 1 : -1, slot = sign === 1 ? 'left' : 'right'
      const pivot = _b.fromArray(P, b * 3), hand = _d.fromArray(P, b * 3 + 6).sub(pivot)
      const aim = 0.06 + sign * shift * 0.86, free = !h.grip && !now.load ? load : 0
      const by = t[slot] = damp(t[slot], free * clamp(Math.atan2(hand.z, -hand.y) - aim, -1.15, 1.15), 23, dt)
      turn(p, b, b + 2, _q.setFromAxisAngle(_a.set(1, 0, 0), by), pivot)
      turn(p, b, b + 2, _q.setFromAxisAngle(_a.set(0, 0, sign), t.open), pivot)
    }
  }

  /** Rotation of the sole at push-off and plant. Keep the toes with
   * the ankle while the knee bends. Returns the ball from the ankle. */
  private stepToe(f: Foot, p: BodyPose, before: Quaternion, pitch: number, dt: number, rate = 14) {
    const turn = _r.copy(this.turn).multiply(_q.setFromAxisAngle(_axis.set(1, 0, 0), pitch))
    f.turn.copy(before.rotateTowards(turn, rate * dt))
    f.over.copy(f.turn).multiply(_q.fromArray(p.G, f.first * 4 + 12).premultiply(this.turn).invert())
    return _c.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(this.s)
  }
  /** The ball is at _b, in world metres. Return to the usual planted
   * foot on contact so a stop or turn can start there immediately. */
  private stepBall(f: Foot, toe: Vector3, land: boolean, level: number, now: Cue) {
    f.ankle.copy(_b).sub(toe)
    f.rest.clear(); f.aims.set(0, 0); f.off.set(0, 0, 0)
    f.mode = FREE; f.free = true
    f.on = f.asks = f.told = f.stood = f.rough = f.early = f.gone = false
    f.age = f.due = f.firm = f.hover = f.picked = f.moved = f.twist = 0
    if (land) {
      f.mode = GAIT; f.mid.copy(_b).setY(level); f.lie.copy(UP)
      this.land(f, now); f.age = 1
    }
  }

  /** Swing over the face while the other foot carries him. Leave the
   * boot room on both sides of an oblique edge. */
  private stepUp(t: Stair, f: Foot, p: BodyPose, before: Quaternion, dt: number, now: Cue) {
    const { s, at } = this, { along, edge, normal, u, rise } = t
    const lead = f.side === t.lead, leg = this.leg * s, across = Math.max(0.4, normal.dot(along))
    const gap = normal.dot(_f.subVectors(edge, at)) / across
    const level = lead ? edge.y : edge.y - rise
    const on = f.on && f.stood && Math.abs(f.at.y - level) < 0.028
    const sprint = smooth(2.75, 4.8, Math.hypot(now.vel.x, now.vel.z)), arrival = lerp(0.84, 0.94, sprint)
    const away = smooth(lerp(0.81, 0.715, sprint), 1, u)
    const pitch = lead ? 0.42 * Math.sin(Math.PI * smooth(0, 0.53, u)) - 0.08 * Math.sin(Math.PI * smooth(0.45, 0.88, u)) : 0.34 * smooth(0.49, 1, u)
    const toe = this.stepToe(f, p, before, pitch, dt)
    if (on && (lead || t.fixed && !away && u > 0.32)) {
      f.ankle.copy(f.at).addScaledVector(UP, f.sole * s).sub(toe)
      return
    }
    const goal = by(_a.set(this.body.off[f.first * 3], 0, 0), this.m, true)
    if (lead) {
      // Coming from a lower tread, lift before travelling across it.
      const low = smooth(0.04 * leg, 0.23 * leg, edge.y - rise - f.from.y)
      const travel = smooth(lerp(0.05, 0.155, low) * (1 - sprint * 0.3), arrival, u)
      const reach = t.tread ? t.tread + Math.min(0.172 * leg, t.tread * 0.62) : 0.353 * leg
      goal.addScaledVector(along, gap + reach)
      const over = normal.dot(_f.subVectors(goal, edge))
      goal.addScaledVector(along, Math.max(0, 0.239 * leg - over) / across)
      const lift = smooth(0, lerp(0.404, 0.526, sprint), u), ease = smooth(lerp(0.445, 0.545, sprint), arrival, u)
      const y = lerp(f.from.y, edge.y + f.sole * s, lift) + lerp(0.15, 0.057, sprint) * leg * (lift - ease)
      _b.copy(f.from).lerp(goal, travel).setY(y)
      const past = normal.dot(_f.subVectors(_b, edge))
      if (past > -0.14 * leg) _b.addScaledVector(normal, -(past + 0.14 * leg) * smooth(0.12 * leg, -0.2 * leg, y - edge.y))
    } else {
      if (t.fixed) _b.copy(f.from).lerp(_d.copy(f.at).setY(level + f.sole * s), smooth(0, 0.29, u))
      else {
        goal.addScaledVector(along, gap - 0.214 * leg)
        const back = normal.dot(_f.subVectors(edge, goal))
        goal.addScaledVector(along, -Math.max(0, 0.198 * leg - back) / across)
        goal.y = level + f.sole * s
        _b.copy(f.from).lerp(goal, smooth(0, 0.31, u))
      }
      _b.y += away * lerp(0.12, 0.303, sprint) * leg
      if (t.fixed && u <= 0.32 && on) { f.ankle.copy(_b).sub(toe); return }
    }
    this.stepBall(f, toe, lead ? u >= arrival : !away && u > 0.31, level, now)
  }

  /** Heel clears the upper tread before the ball settles on the lower
   * one. At speed the foot travels nearer to constant speed between
   * steps. It still waits to take the weight on reaching the surface. */
  private stepDown(t: Stair, f: Foot, p: BodyPose, before: Quaternion, dt: number, now: Cue) {
    const { s } = this, { u, edge, rise, normal, along } = t, leg = this.leg * s
    const lead = f.side === t.lead, level = lead ? edge.y : edge.y - rise
    const pitch = lead ? 0.225 * Math.sin(Math.PI * smooth(0, 0.9, u)) + 0.045 * smooth(0.47, 0.87, u) : 0.32 * smooth(0.5, 0.95, u)
    const toe = this.stepToe(f, p, before, pitch, dt)
    if (f.on && f.stood && Math.abs(f.at.y - level) < 0.045 && (lead || u < 0.79 && (t.fixed || u > 0.32))) {
      f.off.set(0, 0, 0)
      f.ankle.copy(f.at).addScaledVector(UP, f.sole * s).sub(toe)
      return
    }
    const shoe = Math.max(0.2 * leg, f.size * s * 1.18)
    const over = lead ? t.tread + (t.tread ? shoe : Math.max(0.291 * leg, shoe)) : -0.165 * leg
    const goal = by(_a.set(this.body.off[f.first * 3], 0, 0), this.m, true)
    goal.addScaledVector(along, (over - normal.dot(_f.subVectors(goal, edge))) / Math.max(0.35, normal.dot(along)))
    const speed = Math.hypot(now.vel.x, now.vel.z), low = level + f.sole * s
    if (lead) {
      // Short legs are at a run sooner. Reach the next tread early,
      // but keep the heel up until the back of the boot is over the edge.
      const short = smooth(0.8, 0.56, leg) * smooth(3.6, 4.95, speed)
      const duration = lerp(0.946, 0.82, short), run = Math.max(smooth(5.3, 7.25, speed), 0.82 * short)
      const reach = lerp(smooth(0, 0.82, u), lerp(smooth(0, duration, u), clamp(u / duration), 0.55 + 0.07 * short), run)
      const high = low - rise + 0.11 * leg
      const lower = t.tread ? 0.5 * (smooth(0.53, 0.79, u) + smooth(0.72, 0.925, u)) :
        smooth(0.49 + 0.065 * short, 0.925 + 0.06 * short, u)
      const arc = lerp(f.from.y, high, smooth(0.24, 0.62, u)) - (high - low) * lower
      _b.copy(f.from).lerp(goal, reach)
      // Keep the heel below the hips as it passes underneath. Folding
      // the leg all the way would send the knee round to the other side.
      const hip = by(_h.fromArray(p.P, f.first * 3), this.m, true)
      const off = normal.dot(_d.subVectors(_b, hip)) - toe.dot(normal)
      const room = 0.46 * leg * Math.cos(clamp(Math.abs(off) / leg / 0.55) * Math.PI * 0.5)
      _b.y = Math.min(arc, hip.y - room + toe.y)
    } else {
      const push = smooth(lerp(0.91, 0.76, smooth(0.2, 1.58, speed)), 1, u)
      _b.copy(f.from).lerp(goal, t.fixed ? push * 0.48 : smooth(0, 0.3, u))
      _b.y = lerp(f.from.y, low, smooth(0, 0.38, u)) + push * 0.14 * leg
    }
    this.stepBall(f, toe, lead ? u >= 0.866 : u > 0.3 && u < 0.77, level, now)
  }

  /** At a stop or on a landing, let the trailing foot join the one
   * supporting him. A foot already over a riser has to clear the lip
   * on the way back down, too. */
  private stepOut(t: Stair, f: Foot, p: BodyPose, before: Quaternion, dt: number, now: Cue) {
    const { s } = this, { u, edge, along, normal } = t, leg = this.leg * s, lead = f.side === t.lead
    const down = t.stride === 'down', back = t.finish === 'back', stop = t.finish === 'stop'
    const level = edge.y - (back ? t.rise : 0), low = level + f.sole * s
    const pitch = down || lead ? 0 : 0.55 * (1 - smooth(0.25, 0.64, u)) - 0.12 * Math.sin(Math.PI * smooth(0.53, 1, u))
    const toe = this.stepToe(f, p, before, pitch, dt, down ? 11 : 14)
    if (lead && (!stop || Math.abs(f.from.y - low) < 0.15 * leg)) {
      _b.copy(f.from).setY(lerp(f.from.y, low, smooth(0, down ? 0.29 : 0.42, u)))
      if (down && f.on && f.stood && Math.abs(f.at.y - level) < 0.01) {
        _b.x = f.at.x; _b.z = f.at.z; f.off.set(0, 0, 0)
      }
      f.ankle.copy(_b).sub(toe)
      if (u >= 1) {
        f.age = Math.max(f.age, 1)
        if (back) { f.mode = GAIT; f.mid.copy(_b).setY(level); f.lie.copy(UP); this.land(f, now) }
      }
      return
    }
    const goal = by(_a.set(this.body.off[f.first * 3], 0, 0), this.m, true)
    if (down) {
      const distance = normal.dot(_d.subVectors(goal, edge))
      const reach = stop ? Math.max(0.268 * leg, distance + 0.082 * leg) : Math.max(t.tread + 0.28 * leg, distance + 0.22 * leg)
      goal.addScaledVector(along, (reach - distance) / Math.max(0.4, normal.dot(along)))
      const high = lead ? Math.max(low, f.from.y) + 0.155 * leg : f.from.y + 0.08 * leg
      const fall = lead ? smooth(0.54, 1, u) : smooth(0.57, 0.98, u)
      _b.copy(f.from).lerp(goal, lead ? smooth(0.25, 0.88, u) : smooth(0, 0.82, u))
      _b.y = lerp(lerp(f.from.y, high, smooth(0, 0.37, u)), low, fall)
    } else {
      goal.addScaledVector(along, 0.217 * leg)
      if (back) {
        goal.add(t.offset)
        const room = normal.dot(_d.subVectors(edge, goal))
        goal.addScaledVector(normal, -Math.max(0, 0.226 * leg - room))
      }
      const retreat = back && f.from.y >= low, lift = smooth(0, 0.388, u), lower = smooth(0.48, 0.93, u)
      _b.copy(f.from).lerp(goal, retreat ? smooth(0, 0.65, u) : smooth(0.205, 1, u))
      _b.y = lerp(f.from.y, low, retreat ? smooth(0.49, 1, u) : lift) + (retreat ? 0.115 : 0.17) * leg * (lift - lower)
    }
    this.stepBall(f, toe, u >= 1, level, now)
  }

  /** Start at the last drawn ball. Tuck the leading knee while the back
   * boot pushes off, then let the ordinary foot plant take the weight. */
  private stairFoot(t: Stair, f: Foot, p: BodyPose, now: Cue, dt: number, v: number) {
    const { s, at } = this, { along, edge, normal, offset, u, rise } = t
    const lead = f.side === t.lead, leg = this.leg * s, down = rise < 0
    f.heed(now.holds[f.name], now, dt)
    const before = _lastSole.copy(f.turn)
    this.read(f, p)
    if (t.finish) return this.stepOut(t, f, p, before, dt, now)
    if (t.stride === 'up') return this.stepUp(t, f, p, before, dt, now)
    if (t.stride === 'down') return this.stepDown(t, f, p, before, dt, now)
    const hip = by(_h.fromArray(p.P, f.first * 3), this.m, true).y
    const ground = edge.y - f.heel.y * s
    const goal = by(_a.set(this.body.off[f.first * 3], 0, 0), this.m, true).add(offset)
    let pitch: number, land: boolean, quick = 0
    if (down) {
      // Keep the back heel on the upper side until it passes the lip.
      quick = smooth(1.55, 4.68, v)
      const reach = lead ? lerp(0.46, 0.12, smooth(0.5, 1, u)) : lerp(-0.54, -0.23, smooth(0.25, 0.94, u))
      const stop = !now.asked || v < 1.25 ? 1 - 0.88 * smooth(0.44, 0.98, u) : 1
      goal.addScaledVector(along, leg * lerp(reach, lead ? 0.254 : -0.214, quick) * stop)
      const d = normal.dot(_d.subVectors(goal, edge))
      const floor = ground - (1 - smooth(0.205 * leg, 0.55 * leg, d)) * rise
      const step = hip - leg * (lead ? 0.76 : 0.74)
      goal.y = Math.max(floor, lerp(step, floor, smooth(lead ? 0.34 : 0.64, lead ? 0.84 : 1, u)))
      pitch = lead ? -0.18 * (1 - smooth(0.4, 0.85, u)) : 0.29 * (1 - smooth(0.63, 1, u))
      land = u >= (lead ? 0.88 : 0.995)
    } else {
      const gap = normal.dot(_f.subVectors(edge, at).sub(offset)) / Math.max(0.4, normal.dot(along))
      if (lead) {
        goal.addScaledVector(along, lerp(-0.14 * leg, Math.min(0.48 * leg, gap + 0.32 * leg), smooth(0.14, 0.72, u)))
        goal.y = lerp(hip - leg * 0.58, ground, smooth(0.64, 0.92, u))
        pitch = -0.21 * (1 - smooth(0.65, 0.92, u))
        land = u >= 0.99
      } else {
        const stage = smooth(0.2 * leg, -0.38 * leg, gap)
        goal.addScaledVector(along, Math.min(leg * lerp(-0.58, -0.32, smooth(0.62, 1, u)), gap + 0.07 * leg))
        const floor = ground + 0.12 * leg - (1 - smooth(0.32, 0.78, u)) * rise
        goal.y = lerp(Math.max(hip - leg * 0.74, floor), ground, stage)
        pitch = (0.45 - 0.32 * smooth(0.65, 1, u)) * (1 - stage)
        land = stage >= 0.995
      }
    }
    const w = smooth(0, 0.43 + 0.14 * smooth(2.8, 5, now.vel.x * along.x + now.vel.z * along.z), u)
    const turn = _r.copy(this.turn).multiply(_q.setFromAxisAngle(_axis.set(1, 0, 0), pitch))
    f.turn.copy(before.rotateTowards(turn, Math.min(47 * dt, w * before.angleTo(turn))))
    f.over.copy(f.turn).multiply(_q.fromArray(p.G, f.first * 4 + 12).premultiply(this.turn).invert())
    const toe = _c.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(s)
    if (f.on && f.at.y >= edge.y - 0.01 && u >= 0.995) {
      f.ankle.copy(f.at).addScaledVector(UP, f.sole * s).sub(toe)
      return
    }
    _b.copy(toe).add(goal)
    if (down) _d.copy(f.from).add(at)
    else _d.copy(f.from).setY(f.from.y + rise * u)
    const travel = lerp(w, smooth(0, 0.795, u), quick), y = lerp(_d.y, _b.y, w)
    _b.lerp(_d, 1 - travel).setY(y)
    f.ankle.copy(_b).sub(toe)
    f.rest.clear(); f.aims.set(0, 0); f.off.set(0, 0, 0)
    f.mode = FREE; f.free = true
    f.on = f.asks = f.told = f.stood = f.rough = f.early = f.gone = false
    f.age = f.due = f.firm = f.hover = f.picked = f.moved = f.twist = 0
    if (!land) return
    f.mode = GAIT; f.mid.copy(edge); f.lie.copy(UP)
    if (down) {
      // A boot longer than a tread can have its toe hanging in the air.
      // Use the actual tread under the heel, not the one below the toe.
      const pos = _d.copy(f.ankle).setY(edge.y)
      if (this.below(pos, 0.06, 0.07, f.next) && Math.abs(gripDrawn(f.next, _e).y - edge.y) < 0.02) {
        f.asks = f.told = true; f.to.copy(_b); f.then.copy(UP); f.room = 0
      }
    }
    this.land(f, now)
    f.age = 1
  }

  /** Metres that a foot stands to the side of where the pose has it. */
  private aside(f: Foot) { return Math.abs(f.apart.x * Math.cos(this.yaw) - f.apart.y * Math.sin(this.yaw)) }
  /** From further away: the pose, with its feet along the slope he is on. */
  private lie(f: Foot, p: BodyPose, n: V3) {
    this.read(f, p); f.mode = FREE; f.on = false; const S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true); _b.set(S.x, level(this.at, n, S.x, S.z) + f.high, S.z); this.lay(f, n, 0); this.bend(f, p, 1)
  }
  /** The leg as the pose has it. */
  private read(f: Foot, p: BodyPose) {
    const { G, P } = p, { off } = this.body, { s } = this, b = f.first, i = b * 3, { line, knee, turn } = f; line.fromArray(P, i + 6).sub(_a.fromArray(P, i)); f.long = line.length(); line.divideScalar(f.long || 1)
    // On which side the knee is, the turns of thigh and shin tell. Their places do not: whoever makes a step longer moves the foot alone. A knee that a join has bent the wrong way counts as straight.
    knee.set(off[i + 3], off[i + 4], off[i + 5]).applyQuaternion(_q.fromArray(G, b * 4)); const l = _b.set(off[i + 6], off[i + 7], off[i + 8]).applyQuaternion(_r.fromArray(G, b * 4 + 4)), wrong = _d.crossVectors(knee, l).dot(_e.set(1, 0, 0).applyQuaternion(_q)) < 0; l.add(knee).normalize()
    // The front of the thigh says it for a leg that is nearly straight. In a deep fold it points along the line itself, and there the place of the knee is enough.
    const front = _c.copy(AHEAD).applyQuaternion(_q); front.addScaledVector(l, -front.dot(l)).normalize(); knee.addScaledVector(l, -knee.dot(l)); knee.addScaledVector(front, 0.015 * this.leg * (1 - smooth(0.05, 0.15, knee.length() / this.leg)) - (wrong ? Math.min(0, knee.dot(front)) : 0)).applyQuaternion(_q.setFromUnitVectors(l, line)); knee.addScaledVector(line, -knee.dot(line))
    turn.fromArray(G, f.first * 4 + 8); f.high = P[i + 10] * s; f.low = Math.min(f.high - f.sole * s, (P[i + 7] + _a.copy(f.heel).applyQuaternion(turn).y) * s)
    // Where it points its side tells: the toes of a foot that is thrown up behind him in a run point back.
    turn.premultiply(this.turn); _a.set(1, 0, 0).applyQuaternion(turn); f.head = (flat(_a.x, _a.z) > 0.2 ? Math.atan2(-_a.z, _a.x) : this.yaw) + f.splay
  }
  /** Where a foot goes on this frame: with the pose, or on its place. */
  private plan(f: Foot, p: BodyPose, now: Cue, dt: number, mode: number) {
    if (f.age >= 0) _lastSole.copy(f.turn)
    this.read(f, p); f.heed(now.holds[f.name], now, dt); if (f.grip) { this.named(f, p, dt, now.body.move.look.stance === 'clamber'); return } if (f.had && (f.on || f.age > 1 && f.rest.x.lengthSq() < 1e-4 && (mode !== FREE || Math.abs(_lastSole.dot(f.turn)) > 0.999))) f.had = null; this.stand = this.both + (f.side ? -this.lame : this.lame); const { k, s } = this, round = (this.phase + f.side * (0.5 - this.lame)) % 1, turn = mode === GAIT && round < this.stand, u = turn ? 0 : mode === GAIT ? (round - this.stand) / (1 - this.stand) : 1, left = ((turn && !f.gone ? 0 : 1) - round) / Math.max(0.5, this.pace)
    if (mode !== f.mode) {
      // After a flight the ground he left no longer counts. At rest one foot must come down at once.
      if (f.mode === FREE) { f.due = f.age < 0 /* he has only just been made */ || mode === GAIT && this.feet[1 - f.side].on ? 0 : 0.12; f.stood = false }
      else if (mode === STAND && !f.on && !this.feet[1 - f.side].on) f.due = 0.12
      if (f.mode === SLIDE) {
        f.rough = false
        // The ball of a boot may have been travelling down at the full speed of a fall.
        if (mode === FREE && now.body.name === 'pound_jump') f.speed.y = Math.max(-4 * k, f.speed.y)
      }
      // Nor does one that has just pushed him off go on down into the ground.
      if (f.mode === NAMED && mode === FREE && f.then.y > 0.7) f.speed.y = Math.max(0, f.speed.y)
      // Feet that are over his head when he leaps out of a roll have nothing to hold them back.
      const over = f.mode === SLIDE && mode === FREE && f.low > 0.15 * k
      f.mode = mode; f.age = over ? -1 : Math.min(f.age, 0); f.gone = f.asks = f.told = false; f.free = !f.on
      // Who sets off slowly already has one foot down that would come down a moment later, hardly further on.
      f.early = f.on && mode === GAIT && u > 0.6 && flat(now.vel.x, now.vel.z) * Math.max(this.stand / this.pace, 1.4 * left) < 0.57 * this.leg * s
    }
    f.due -= dt; if (turn) f.early = false; else f.gone = false
    // As the pose has it; on the ground y counts from the ground that is there, wherever the foot is. In the air there is none.
    const S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true), lead = this.leads[f.side + 2]; if (lead.lengthSq()) S.add(_a.copy(lead).applyQuaternion(this.turn).multiplyScalar(s)); const goes = f.stamps && mode === STEP ? this.footing : undefined; if (!goes) f.stamps = false; else if (goes.at) { S.x = goes.at[f.side].x; S.z = goes.at[f.side].z } else if (goes.on) { S.x += goes.on.x; S.z += goes.on.z }
    if (mode !== FREE) { this.ground(f, now, mode, u, left, S, dt); f.moved = f.on || mode === STEP ? 0 : damp(f.moved, f.gone ? f.room : f.room * smooth(0.1, 0.7, u), 25, dt); S.x += Math.sin(f.head) * f.moved; S.z += Math.cos(f.head) * f.moved; if (mode === GAIT && !f.on) { const x = this.ahead * smooth(0.1, 0.7, turn ? 1 : u) / (flat(now.vel.x, now.vel.z) || 1); S.x += now.vel.x * x; S.z += now.vel.z * x; const w = turn ? 1 : smooth(0.55, 0.95, u); S.x += f.aims.x * w; S.z += f.aims.y * w } S.y = f.high - (mode === GAIT && !f.on ? f.hover * smooth(0.3, 1, u) : 0); if (mode === GAIT && !f.on && (S.x - this.at.x) * now.vel.x + (S.z - this.at.z) * now.vel.z < 0) S.y -= clamp(level(f.mid, f.lie, S.x, S.z) - this.root.y, 0, Math.max(0, S.y - 0.16 * k)) } if (f.age > 0) f.pace.copy(S).sub(f.asked).divideScalar(dt); f.asked.copy(S)
    if (f.on) {
      // At a start it stands ahead of where the pose has it: there it stays until the pose comes past.
      const way = this.stay(f, mode, dt), waits = mode === GAIT && u < 0.25 && (f.at.x - S.x) * now.vel.x + (f.at.z - S.z) * now.vel.z > 0.12 * k * flat(now.vel.x, now.vel.z)
      // Let go before the descending hip draws the planted heel up behind the seat.
      if (mode === GAIT && this.hill < -1.65 && now.floor.grade < -0.625 && now.body.name === 'go' &&
          !now.job && f.at.y > this.root.y + 0.19 * this.leg * s) f.gone = true
      if (mode !== FREE && mode !== SLIDE && (mode !== GAIT || (turn || f.early || waits || f.firm < 0.045 && this.stretch(f, p) < 0.92 /* he came down late: he stands for a moment all the same */) && !f.gone) && (mode !== STAND || f.low < 0.05 * k || !f.down && f.due > -0.2 || !!this.footing && !lead.lengthSq() && isFinite(this.footing.from[f.side]))) { f.down ||= f.low < 0.03 * k; f.age++; return }
      // It leaves its place: from there on the pose has it again, and what it is off that dies away.
      f.rest.x.copy(_b).setY(_b.y - this.under(f, _b, mode)).sub(S); f.twist = way; f.on = f.asks = f.told = f.early = false; f.free = true; f.since = f.age = 0; this.read(f, p)
    } else {
      f.since += dt; f.twist *= Math.exp(-15 * dt)
      // When something else moves it from now on, it goes on as it did for a moment. A frame later the speed of that is known, and what differs dies away too.
      if (f.age < 0) f.rest.clear()
      else if (!f.age) {
        f.picked = 0 // the last ball already includes its lift
        const x = f.rest.x.copy(f.ball).addScaledVector(f.speed, dt)
        x.y -= this.under(f, x, mode); x.sub(S)
        // A hard landing absorbs the fall. Do not carry its full downward speed into the next step.
        if (mode === SLIDE && now.body.name === 'land_hard') x.y = clamp(x.y, -4 * dt * k, 4 * dt * k)
      } else {
        if (f.age === 1) f.rest.v.copy(f.speed).sub(f.pace).clampLength(0, 12)
        f.rest.fade(dt, 0.045)
      }
    } f.age++
    if (goes) this.stamp(f, S); else if (mode === STEP) this.pass(f, S)
    else {
      _b.copy(S).add(f.rest.x); _b.y += this.under(f, _b, mode)
      if (mode === FREE && (f.had || f.age > 0)) {
        // A sole still faces the wall when the hips have already turned away. Keep the
        // ball on its path and let the ankle unwind about it as the leg comes through.
        f.over.copy(_lastSole.rotateTowards(f.turn, (f.had ? 21 : 32) * dt)).multiply(_q.copy(f.turn).invert())
        f.turn.copy(_lastSole); f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-s).add(_b)
      } else this.lay(f, mode === FREE ? UP : f.lie, f.twist)
    }
    if (mode === FREE) return
    this.unroll(f, mode, dt)
    if (mode === STAND && f.room < 0 && f.told) {
      // Draw the boot back before bringing it down beside a sill.
      const x = Math.sin(f.head), z = Math.cos(f.head)
      const far = (_b.x - f.to.x) * x + (_b.z - f.to.z) * z - f.room
      const give = clamp(far, 0, 0.21 * k) * smooth(0.205 * k, 0.06 * k, _b.y - f.to.y)
      _b.x -= x * give; _b.z -= z * give; f.ankle.x -= x * give; f.ankle.z -= z * give
    }
    const t = this.stair
    if (t && t.back < 0 && (mode === STAND || mode === GAIT)) {
      const past = t.normal.dot(_d.subVectors(_b, t.edge)) + (this.body.front ?? 0.1) * s
      const give = -clamp(past, 0, 0.38 * k) * smooth(t.edge.y + 0.13 * k, t.edge.y - 0.24 * k, _b.y)
      f.ankle.addScaledVector(t.normal, give); _b.addScaledVector(t.normal, give)
    }
    // It does not graze the ground on its way: until shortly before its turn it stays clear of it. Then it stands as soon as it is there, and the pose does not take it further.
    // A step near a lip may still have the height of the old floor. Check
    // the whole sole if it needed extra room when choosing its landing.
    const calm = flat(f.pace.x, f.pace.z) < 1 + 0.3 * flat(now.vel.x, now.vel.z), heel = _c.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle), gone = flat(_b.x - f.at.x, _b.z - f.at.z), soon = mode === STEP ? f.since > 0.6 * f.last && flat(_b.x - S.x, _b.z - S.z) < 0.04 * k : mode === GAIT ? turn ? f.rest.x.lengthSq() < 0.005 * k * k && (!f.gone || round < this.stand - 0.15) && (calm || round > 0.3 * this.stand) : !f.gone && calm && left < 0.07 && (gone > 0.06 * k || f.since > 0.1) : flat(f.rest.x.x, f.rest.x.z) < 0.06 * k, least = soon ? 0 : (f.gone ? 0.05 : 0.03) * Math.max(1, k) * clamp(gone / 0.025)
    const braking = !!this.body.front && !now.asked && mode === GAIT && now.floor.out.y > 0.974 && !now.job
    if (braking || f.rough || mode === GAIT && f.room || f.picked > 0 || f.gone && this.feet[1 - f.side].rough) {
      const tip = (!now.asked || now.body.name === 'stumble') && !now.job && now.floor.out.y > 0.974
      this.pick(f, heel, least, soon, dt, mode === GAIT && !turn ? left : 9, tip)
    }
    let over = Math.min(_b.y - f.sole * s - this.under(f, _b, mode), heel.y - this.under(f, heel, mode))
    if (over < least) { _b.y += least - over; f.ankle.y += least - over; over = least }
    if (mode === SLIDE) return
    if ((mode === GAIT || mode === STEP || mode === STAND) && f.age > 1 && this.swing(f, this.strideVelocity, dt)) return
    // Let the boot come under the rising hip before committing weight to it.
    if (mode === GAIT && this.rising > 0) return
    // Coming out of a climb, the pose may already be standing while the back
    // foot is still descending. Let the actual boot come within reach first.
    const near = f.low < 0.4 * k && (!f.had || over < 0.32 * k)
    if (soon && (turn && over < 0.35 * k || over < 0.026 * k || mode === STEP && f.since >= f.last) && (f.lack < 0.04 * k || mode !== GAIT) || f.due > 0 && mode !== STEP && near && (mode !== GAIT || turn && !f.gone || round > 0.7 && round - 0.5 >= this.stand && !this.feet[1 - f.side].on /* he has none on the ground, and it is not the turn of the other one */)) {
      if (mode === GAIT) { f.early = !turn; /* Not of one that came down too soon: it would come down sooner and sooner. */ if (turn) f.hover = clamp(f.low, -0.1 * k, 0.12 * k); this.learn(f, p, now); this.feet[1 - f.side].due = 0 /* the other one has time until its turn */ } this.land(f, now); if (mode !== GAIT) f.mode = STAND
    }
  }
  /** A new stride or a ray finding the next stair can put the landing place a whole step
   * further on. Carry the ball towards it from the last picture, relative to the moving body.
   * Until it gets there the foot cannot plant, and must clear the tread it is actually over. */
  private swing(f: Foot, v: V3, dt: number) {
    const { k, s } = this, by = _u.copy(_b).sub(f.ball); by.x -= v.x * dt; by.z -= v.z * dt
    // Descending a slope also carries the hip towards the planted boot.
    by.y -= Math.min(0, this.hill) * dt
    const travel = (f.mode === STEP && !this.footing || this.crest > 0 ? 6.5 : 16) * Math.sqrt(k) * dt, far = by.lengthSq()
    if (far <= travel * travel) return false
    by.multiplyScalar(travel / Math.sqrt(far) - 1); _b.add(by); f.ankle.add(by)
    const sole = f.sole * s
    if (_b.y - sole >= this.under(f, _b, GAIT) && !(f.picked > 0 && by.y < 0)) return true
    _d.copy(_b); _d.y -= sole
    if (this.below(_d, Math.max(0.54 * k, this.riser), 0.72 * k, _way)) {
      gripDrawn(_way, f.mid); wayDrawn(_way, _way.out, f.lie)
      if (f.mid.y > _d.y + 0.025 * k && _b.y > f.ball.y + 0.015 * k) {
        // Rise on this side of the riser before swinging across its edge.
        f.ankle.x += f.ball.x - _b.x; f.ankle.z += f.ball.z - _b.z
        _b.x = _d.x = f.ball.x; _b.z = _d.z = f.ball.z
        if (this.below(_d, 0.54 * k, 0.72 * k, _way)) { gripDrawn(_way, f.mid); wayDrawn(_way, _way.out, f.lie) }
        else { f.mid.copy(f.at); f.lie.copy(f.up) }
      }
    }
    const up = Math.max(0, this.under(f, _b, GAIT) + sole - _b.y)
    _b.y += up; f.ankle.y += up
    return true
  }
  /** How far the leg of a foot on its place is stretched, as a share of its length. */
  private stretch(f: Foot, { P }: BodyPose) { return by(_ankle.copy(f.ankle), this.undo, true).sub(_hip.fromArray(P, f.first * 3)).length() / this.leg }
  /** On steps and stones it is picked up over what is really there: under its ball, a little ahead of that, and under its heel. */
  private pick(f: Foot, heel: Vector3, least: number, soon: boolean, dt: number, left: number, tip: boolean) {
    // Who slides down a slope has his feet far ahead of him: they lie on it as long as it goes on, and then on what comes.
    const slides = f.mode === SLIDE, sunk = slides ? Math.max(0, this.under(f, _b, SLIDE) + f.sole * this.s - _b.y) : 0; _b.y += sunk; heel.y += sunk; f.ankle.y += sunk
    const ball = _b.y - f.sole * this.s, x = _b.x, z = _b.z, v = flat(f.speed.x, f.speed.z), far = soon || v < 0.5 ? 0 : Math.min(left, 0.16 * this.k / v); let need = 0, now = 0
    for (let i = 0; i < 3; i++) { const y = i > 1 ? heel.y : ball; if (!i && !far) continue; if (i > 1) _d.copy(heel); else _d.set(x + (i ? 0 : f.speed.x * far), y, z + (i ? 0 : f.speed.z * far)); if (!this.below(_d, slides ? Math.max(this.root.y, this.under(f, _d, SLIDE)) + 0.12 * this.k - y /* and not what is over him */ : Math.max(0.5 * this.k, this.riser), 0.1, _way)) continue; const n = gripDrawn(_way, _d).y + least - y; need = Math.max(need, n); if (i) now = Math.max(now, n) }
    // The tip of a boot points down on its way up some stairs.
    if (this.riser && this.body.front) { _d.copy(AHEAD).applyQuaternion(f.turn).multiplyScalar(this.body.front * this.s); const y = ball + _d.y; _d.x += x; _d.z += z; _d.y = y; if (this.below(_d, this.riser, 0.1, _way)) { const n = gripDrawn(_way, _d).y + least - y; need = Math.max(need, n); now = Math.max(now, n) } }
    // At a stop the very front of a boot can meet a tall edge while
    // the ball is still over flat ground. Look where it will be in 30 ms.
    if (tip && this.body.front && (f.mode === GAIT || f.mode === STAND) && f.lie.y > 0.974) {
      const reach = this.body.front * this.s * 1.04, a = Math.sin(f.head + f.twist), b = Math.cos(f.head + f.twist)
      const ahead = clamp((f.speed.x * a + f.speed.z * b) * 0.03, 0, 0.25)
      for (let i = 0; i < (ahead ? 2 : 1); i++) {
        const radius = reach + i * ahead
        _d.set(x + a * radius, ball, z + b * radius)
        if (!this.below(_d, 0.55 * this.k, 0.1, _way)) continue
        const by = gripDrawn(_way, _d).y + least - ball
        need = Math.max(need, by)
        if (!i) now = Math.max(now, by)
      }
    }
    f.picked = Math.max(damp(f.picked, need, need > f.picked ? slides ? 30 : 55 : 14, dt), slides ? now * clamp(f.since / 0.12) : now); if (f.picked < 1e-4) f.picked = 0; _b.y += f.picked; heel.y += f.picked; f.ankle.y += f.picked
  }
  /** Where it came down, for the next. */
  private learn(f: Foot, p: BodyPose, now: Cue) {
    const { P } = p, i = f.first * 3 + 9, v = flat(now.vel.x, now.vel.z); this.wide = Math.abs(P[i]); if (v < 0.2) return
    // Along the way he goes, which need not be the way he looks.
    _a.set(now.vel.x / v, 0, now.vel.z / v).applyQuaternion(_q.copy(this.turn).invert()); this.fore = clamp(P[i] * _a.x + P[i + 2] * _a.z - v * this.stand / Math.max(0.5, this.pace) / 2 / this.s, -0.3 * this.leg, 0.5 * this.leg)
  }
  /** Height of the ground that counts for a foot, under a place of the world. */
  private under(f: Foot, v: V3, mode: number) { return mode === FREE ? 0 : level(f.mid, f.lie, v.x, v.z) }
  private surfaceHost?: Grip['host']
  /** Both boots, including the position and normal at the next footfall,
   * can belong to the same deck. Update its matrix only once per solve. */
  private onDeck(g: Grip) {
    const host = g.host
    if (!host || 'matrix' in host) return drawn(g)
    if (host !== this.surfaceHost) {
      host._ob.updateWorldMatrix(true, false)
      this.surfaceHost = host
    }
    return host._ob.matrixWorld
  }
  /** Finds both grounds of a foot, that which it has left and that on which it comes down. */
  private ground(f: Foot, now: Cue, mode: number, u: number, left: number, S: Vector3, dt: number) {
    const floor = now.floor.out, { at, k } = this
    if (f.stood) {
      const g = f.here, m = this.onDeck(g), h = g.host, belt = (f.on || mode === STEP) && h && !('matrix' in h) ? h.data.belt as { x: number; z: number } | undefined : undefined; out(g, m, f.at.set(g.at.x, g.at.y, g.at.z), true); out(g, m, f.up.set(g.out.x, g.out.y, g.out.z), false)
      if (belt) {
        // The belt carries a planted sole only as far as its own edge.
        const next = _d.copy(f.at); next.x += belt.x * dt; next.z += belt.z * dt
        if (this.below(next, 0.08 * k, 0.11 * k, _way) && _way.host === h) { f.at.copy(next); put(g.at, into(g, m, _a.copy(f.at), true)) }
      }
    } else { f.at.copy(this.root); f.up.set(floor.x, floor.y, floor.z) }
    if (f.on) { f.aims.set(0, 0); f.mid.copy(f.at); f.lie.copy(f.up); return } if (mode === SLIDE) { /* The slope that he lies along, which bends by and by; what comes up out of that lifts his feet. */ f.mid.copy(this.root); _d.set(floor.x, floor.y, floor.z); if (f.age > 0) f.lie.lerp(_d, 1 - Math.exp(-13 * dt)).normalize(); else f.lie.copy(_d); f.rough = true; return }
    // Where it comes down is known from its last footfall and his speed. One ray there; another only if he goes elsewhere.
    if (mode === GAIT) { const half = this.stand / Math.max(0.5, this.pace) / 2, go = half + left; by(_a.set(this.wide * (f.side ? -1 : 1), 0, 0), this.m, true); _a.x += now.vel.x * go; _a.z += now.vel.z * go; const v = flat(now.vel.x, now.vel.z) || 1, fore = this.falls ? this.falls[f.side] * this.s - v * half : this.fore * this.s; _a.x += now.vel.x / v * fore; _a.z += now.vel.z / v * fore; _a.x += now.vel.x / v * this.ahead; _a.z += now.vel.z / v * this.ahead } else _a.copy(S)
    // During braking the next footfall is no farther than the stopping
    // distance plus a half stride. Account for the last discrete tick.
    if (mode === GAIT && !now.asked && now.body.name === 'go' && now.floor.out.y > 0.974 && !now.job) {
      const { vel, push, pos } = now, v = flat(vel.x, vel.z)
      const x = vel.x / (v || 1), z = vel.z / (v || 1), brake = -push.x * x - push.z * z
      if (brake > 1) {
        const to = (pos.x - _a.x) * x + (pos.z - _a.z) * z + 0.5 * v * Math.max(0, v / brake - 1 / 60) + 0.31 * this.leg * this.s
        if (to < 0) { _a.x += x * to; _a.z += z * to }
      }
    }
    // Keep the next step this side of an upright wall. A few centimetres
    // of trim projecting below it cannot support a shoe.
    const n = this.wallOut
    if (n.x || n.z) {
      const gap = n.x * (_a.x - this.wallAt.x) + n.z * (_a.z - this.wallAt.z)
      const edge = 0.13 * k, ease = 0.06 * k
      if (gap < edge + ease) _a.addScaledVector(n, gap <= edge - ease ? edge - gap : (edge + ease - gap) ** 2 / (4 * ease))
    }
    if (f.gone) { f.aims.set(0, 0); f.free = true; f.mid.copy(f.at); f.lie.copy(f.up); return }
    // A change from running to walking can put this foot back in stance. A spot predicted
    // for the next stride no longer belongs to it. Find the ground under this step instead.
    if (mode === GAIT && u <= 0.05 && f.told && this.astray(f, _a.x, _a.z) > 0.24 * k) { f.told = f.asks = false; f.room = 0 }
    const looks = u > 0.05 && (!f.asks || (mode === STEP ? f.since > f.again && f.since < 0.6 * f.last && this.astray(f, _a.x, _a.z) > 0.08 * k /* the pose is still on its way there */ : !f.told && f.since > f.again || this.astray(f, _a.x, _a.z) > (mode !== GAIT ? 0.05 : f.rough ? left < 0.13 ? 0.24 : 0.05 : this.riser ? 0.04 : 0.15) * k))
    if (f.rough && f.told && mode === GAIT && !looks) f.aims.set(f.to.x - _a.x, f.to.z - _a.z); else f.aims.set(0, 0)
    if (f.free) { f.free = false; if (f.stood) f.from.copy(f.at); else f.from.set(S.x, level(f.at, f.up, S.x, S.z), S.z); const v = flat(now.vel.x, now.vel.z), d = v ? Math.max(0, (at.x - f.from.x) * now.vel.x + (at.z - f.from.z) * now.vel.z) / v : 0; for (let i = 0; i < 2; i++) f.lag[i] = f.from.y - this.behind(d, i > 0, v); f.from.sub(at) } this.plane(f, now, mode, left, S); if (!looks) return
    const y = f.mid.y; this.look(f, _a, floor); this.plane(f, now, mode, left, S); f.rest.x.y += y - f.mid.y
  }
  /** What counts of both. _a: where it will come down. */
  private plane(f: Foot, now: Cue, mode: number, left: number, S: Vector3) {
    const { k, at } = this, floor = now.floor.out; if (f.told) {
      const g = f.next, m = this.onDeck(g)
      if (g.taken) f.to.copy(g.taken)
      else out(g, m, f.to.copy(g.at), true)
      out(g, m, f.then.copy(g.out), false)
      f.rough = f.ridge || Math.abs(level(f.to, f.then, f.at.x, f.at.z) - f.at.y) > 0.02 * k || f.then.dot(f.up) < 0.995
    } else { f.then.set(floor.x, floor.y, floor.z); f.to.set(_a.x, level(this.root, floor, _a.x, _a.z), _a.z) }
    // On a smooth slope the height is that of the ground itself, on steps that of a line through them.
    const Y = f.rough ? at.y + this.sunk : this.root.y; let s = 1, y: number; const { from, to } = f, going = mode === GAIT, X = S.x + (going ? f.rest.x.x : 0), Z = S.z + (going ? f.rest.x.z : 0), x = X - at.x, z = Z - at.z /* where it is drawn, which is not always where the pose has it */
    if (going) {
      // Behind him the ground is as he found it when he was there, ahead of him it goes straight to where the foot comes down. Aside of that way the slope counts.
      const v = flat(now.vel.x, now.vel.z), far = flat(to.x - f.at.x, to.z - f.at.z); this.steep = f.told && f.rough && v > 0.3 ? clamp((to.y - f.at.y) / Math.max(0.3 * k, far) - this.hill / v, -1, 1) : 0
      const dx = to.x - at.x - now.vel.x * left - from.x, dz = to.z - at.z - now.vel.z * left - from.z, d = dx * dx + dz * dz; s = d > 0.01 ? clamp(((x - from.x) * dx + (z - from.z) * dz) / d) : 1 - clamp(left * this.pace / (1 - this.stand))
      const ux = v ? now.vel.x / v : 0, uz = v ? now.vel.z / v : 0, a = x * ux + z * uz, past = a < 0, ex = past ? from.x : to.x - at.x, ez = past ? from.z : to.z - at.z, all = ex * ux + ez * uz, q = clamp(a / (past ? Math.min(-0.01, all) : Math.max(0.01, all))), over = past ? 0 : Math.max(0, a - Math.max(0.01, all)) /* further than it was foretold: the slope goes on */
      f.lie.copy(f.up).lerp(f.then, smooth(0.2, 0.9, s)).normalize(); y = (past ? this.behind(-a, f.rough, v) + f.lag[+f.rough] * q : lerp(Y, to.y, q)) - (f.lie.x * (x - ux * a - (ex - ux * all) * q) + f.lie.z * (z - uz * a - (ez - uz * all) * q) + (f.lie.x * ux + f.lie.z * uz) * over) / Math.max(0.3, f.lie.y)
    } else { if (mode === STEP) s = smooth(0, f.last, f.since); f.lie.copy(f.up).lerp(f.then, s).normalize(); y = lerp(level(f.at, f.up, S.x, S.z), level(to, f.then, S.x, S.z), s) }
    // On steps first up and then over, or over and then down.
    const step = level(f.to, f.then, X, Z) - level(f.at, f.up, X, Z); f.mid.set(X, y + 0.5 * Math.sin(Math.PI * s) * clamp(step, -0.2 * k, 0.2 * k), Z)
  }
  /** Remembers how high the ground is where he goes now. */
  private mark(now: Cue) {
    const { way, at, was } = this, h = now.floor.host, on = h?.body && h.body.kind !== 'static' ? h : undefined, y = on ? on._ob.position.y : 0; if (on !== this.carrier) { this.carrier = on; this.marks = 0 } if (this.marks) this.gone += flat(at.x - was.x, at.z - was.z); was.copy(at)
    if (!this.marks || this.gone - way[(this.marks - 1) % 32 * 3] > 0.04 * this.k) { const o = this.marks++ % 32 * 3; way[o] = this.gone; way[o + 1] = this.root.y - y; way[o + 2] = at.y + this.sunk - y }
  }
  /** How high the ground was so many metres behind him; further back than he remembers it goes on as it slopes now. */
  private behind(d: number, rough: boolean, v: number) {
    const { way, marks } = this, i = rough ? 2 : 1, y = this.carrier?._ob.position.y ?? 0; let far = 0, high = (rough ? this.at.y + this.sunk : this.root.y) - y
    for (let n = marks - 1; n >= 0 && n > marks - 33; n--) { const o = n % 32 * 3, f = this.gone - way[o]; if (f >= d) return y + lerp(high, way[o + i], (d - far) / Math.max(1e-6, f - far)); far = f; high = way[o + i] }
    return y + high - (v ? this.hill / v + (rough ? this.steep : 0) : 0) * (d - far)
  }
  /** How far that is from the place where it looked last, wherever that has gone since. */
  private astray(f: Foot, x: number, z: number) { const p = f.told ? f.to : f.looked; return flat(x - p.x, z - p.z) }
  /** One ray down where a foot will stand. Ground that is much higher or lower there is for a foot only if it goes up or down step by step from him, as stairs do. The top of a crate is not, nor is the bottom of a pit. */
  private look(f: Foot, at: Vector3, floor: V3) {
    const { k, riser } = this, y = level(this.root, floor, at.x, at.z), near = Math.max(0.45 * k, riser); f.asks = true; f.again = f.since + 0.05; f.looked.copy(at); f.room = 0; f.told = this.below(_d.copy(at).setY(y), Math.max(k, riser), Math.max(0.9 * k, riser), f.next) && Math.abs(gripDrawn(f.next, _f).y - y) < near || this.walk(at, f.next); if (!f.told) return
    const top = gripDrawn(f.next, f.to).y; wayDrawn(f.next, f.next.out, f.then); f.ridge = Math.abs(level(f.to, f.then, this.root.x, this.root.z) - this.root.y) > 0.05 * k
    // A bevel can be only a few millimetres wide. Fit the plane to the
    // whole sole instead of extending that tangent all the way to the heel.
    if (f.then.y < 0.98 && floor.y > 0.975 && Math.abs(top - y) > 0.015 * k) {
      const x = Math.sin(f.head + f.twist), z = Math.cos(f.head + f.twist)
      let rise = 1
      for (let i = 0; i < 2; i++) {
        const span = f.size * this.s * (i ? 0.52 : 1)
        _d.set(f.to.x - x * span, top, f.to.z - z * span)
        if (span && this.below(_d, 0.38 * k, 0.48 * k, _way)) rise = Math.min(rise, (top - gripDrawn(_way, _f).y) / span)
      }
      // Let the toes carry the weight on the flat top just past a bevel.
      if (rise > 0.15 && top > y && f.mode !== NAMED) {
        const reach = Math.max(0.4 * f.size, this.body.front ?? 0) * this.s * 0.72
        const front = _d.set(f.to.x + x * reach, top, f.to.z + z * reach)
        if (this.below(front, 0.45 * k, 0.12 * k, _way) && _way.host === f.next.host && wayDrawn(_way, _way.out, _f).y > 0.99) {
          const height = gripDrawn(_way, _f).y
          if (height > top - 0.002 && height - top < 0.14 * k) {
            f.to.y = height; f.then.copy(UP)
            const base = drawn(f.next)
            put(f.next.at, into(f.next, base, _f.copy(f.to), true))
            put(f.next.out, into(f.next, base, _f.copy(f.then), false))
            rise = 1
          }
        }
      }
      if (rise < 1) {
        const b = clamp(rise, -0.68, 0.68)
        f.then.set(-x * b, Math.sqrt(1 - b * b), -z * b)
        put(f.next.out, into(f.next, drawn(f.next), _f.copy(f.then), false))
        f.ridge = Math.abs(level(f.to, f.then, this.root.x, this.root.z) - this.root.y) > 0.05 * k
      }
    }
    // On steps the whole foot needs room: a heel that would be in the step behind it goes further on, toes that would be in the next one stay back, and the ball does not stand on the very edge.
    const lifted = f.mode === GAIT && f.picked > 0.012 * k
    if (f.mode === GAIT && !lifted && !this.riser && !f.rough && !this.feet[1 - f.side].rough && Math.abs(top - y) < 0.03 * k && (!f.stood || Math.abs(top - level(f.at, f.up, at.x, at.z)) < 0.03 * k)) return
    const long = f.size * this.s, front = Math.max(0.4 * long, f.mode === STAND || lifted || this.riser ? (this.body.front ?? 0) * this.s : 0)
    const heel = this.edge(f, at, -long, 1), toes = heel ? 0 : this.edge(f, at, front, 1); let room = heel ? long + heel + 0.015 * k : toes ? toes - front - 0.01 * k : 0; if (!room) { const from = this.edge(f, at, -0.3 * long, -1), to = from ? 0 : this.edge(f, at, 0.15 * long, -1); room = from ? 0.3 * long + from : to ? to - 0.15 * long : 0 }
    if (room && Math.abs(this.over(f, at, room)) < 0.03 * k) f.room = room
  }
  private walk(at: Vector3, g: Grip) {
    const { k, root, riser } = this, n = Math.min(10, Math.ceil(flat(at.x - root.x, at.z - root.z) / (0.3 * k))); let y = root.y
    for (let i = 1; i <= n; i++) { _d.set(lerp(root.x, at.x, i / n), y, lerp(root.z, at.z, i / n)); if (!this.below(_d, Math.max(0.5 * k, riser), Math.max(0.55 * k, riser), g)) return false; const to = gripDrawn(g, _f).y; if (to > y + Math.max(0.48 * k, riser)) return false; y = to } return n > 0
  }
  /** How much higher than its own plane the ground is so many metres ahead of a foothold, along the foot. */
  private over(f: Foot, at: Vector3, far: number) { _d.set(at.x + Math.sin(f.head) * far, 0, at.z + Math.cos(f.head) * far); const y = _d.y = level(f.to, f.then, _d.x, _d.z); return this.below(_d, Math.max(0.41, 0.5 * this.k), 0.5 * this.k, _way) ? gripDrawn(_way, _d).y - y : -1 }
  /** Where between a foothold and so many metres ahead of it the ground goes up, or down, by a step; 0 if it does not. */
  private edge(f: Foot, at: Vector3, far: number, way: 1 | -1) { if (way * this.over(f, at, far) < 0.03 * this.k) return 0; let a = 0, b = far; for (let i = 0; i < 4; i++) { const c = (a + b) / 2; if (way * this.over(f, at, c) < 0.03 * this.k) a = c; else b = c } return a || 1e-3 * Math.sign(far) }
  /** Lays a turn about the ground, and its slope, over that of the pose, and puts the ankle over the ball that stands in _b. pitch: heel up. */
  private lay(f: Foot, n: V3, twist: number, pitch = 0) {
    f.over.setFromUnitVectors(UP, n as Vector3).multiply(_q.setFromAxisAngle(UP, twist)); f.turn.premultiply(f.over); if (pitch) f.turn.multiply(_q.setFromAxisAngle(_e.set(1, 0, 0), pitch))
    // The heel may already be up in the running pose while the ball is still
    // planted. Roll about the ball, toes included, until the boot lifts clear.
    if (f.mode === GAIT || f.mode === STEP || f.mode === STAND) {
      const off = (_b.y - this.under(f, _b, f.mode) - f.sole * this.s) / this.k
      if (off < 0.22) {
        const down = -_e.copy(AHEAD).applyQuaternion(f.turn).dot(n as Vector3), high = _d.copy(UP).applyQuaternion(f.turn).dot(n as Vector3)
        const tilt = Math.atan2(down, high)
        if (tilt > TOE_BEND) {
          _q.setFromAxisAngle(_e.set(1, 0, 0).applyQuaternion(f.turn), (TOE_BEND - tilt) * (1 - smooth(0.005, 0.22, off)))
          f.turn.premultiply(_q); f.over.premultiply(_q)
        }
      }
    }
    f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-this.s).add(_b)
  }
  /** Keep turning about the ball as the heel rises, and as it drops
   * into a stop. Carry the toes through the same part of the turn. */
  private unroll(f: Foot, mode: number, dt: number) {
    const by = (this.coasting ? 23 : 22) * dt
    if ((!this.coasting && mode !== GAIT && mode !== STAND) || f.age <= 0 || Math.abs(_lastSole.dot(f.turn)) >= Math.cos(by / 2)) return
    const change = _q.copy(f.turn).invert()
    f.turn.copy(_lastSole.rotateTowards(f.turn, by))
    f.over.premultiply(change.premultiply(f.turn))
    f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-this.s).add(_b)
  }
  /** On its place. It rolls over the heel while the toes are up, and over the ball when the heel comes up. Leaves the ball in _b; returns how far it is turned against the pose. */
  private stay(f: Foot, mode: number, dt: number) {
    const { s, k } = this, m = this.onDeck(f.here)
    out(f.here, m, _a.set(f.toes.x, f.toes.y, f.toes.z), false); let twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head)
    // What it lacks to its place goes: first over, clear of the edge of a step, then down. And a leg does not twist further than that: it turns on its ball.
    if (Math.abs(twist) > 0.9) { twist = 0.9 * Math.sign(twist); this.head(f, m, f.head + twist) } { const o = f.off, far = flat(o.x, o.z), e = Math.exp(-45 * dt); o.x *= e; o.z *= e; o.y *= Math.exp(-dt * (far > 0.01 ? 45 * (1 - smooth(0.01, 0.04, far)) : 70)) }
    // As long as the pose still moves its foot there is no use in stepping after, unless that is far by now.
    const x = f.asked.x + Math.sin(f.head) * f.shift - f.at.x, z = f.asked.z + Math.cos(f.head) * f.shift - f.at.z, calm = flat(x - f.apart.x, z - f.apart.y) < 0.4 * k * dt; f.apart.set(x, z); f.far = mode === STAND ? (calm ? 1 : 0.45) * (flat(x, z) / (0.09 * k) + Math.abs(twist) / 0.61 + (twist * (f.side ? 1 : -1) > 0.1 ? 0.05 : 0)) : 0
    _b.copy(f.at).addScaledVector(f.up, f.sole * s).add(f.off); this.lay(f, f.up, twist)
    this.unroll(f, mode, dt)
    const toes = _a.copy(AHEAD).applyQuaternion(f.turn).dot(f.up)
    if (toes > 0) { _c.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); _d.set(Math.sin(f.head + twist), 0, Math.cos(f.head + twist)).applyQuaternion(_r.setFromUnitVectors(UP, f.up)).multiplyScalar(-f.size * s).add(f.at).add(f.off).sub(_c); f.ankle.add(_d); _b.add(_d) } return twist
  }
  private head(f: Foot, m: Matrix4 | null, way: number) { put(f.toes, into(f.here, m, _a.set(Math.sin(way), 0, Math.cos(way)), false)) }
  /** On a rung, on a wall, on an edge: with the ball on the place, the sole against it, and the knee up on the way there. */
  private named(f: Foot, p: BodyPose, dt: number, climbing: boolean) {
    const known = f.age >= 0, { s, k } = this, S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true), n = f.then, bar = f.grip!.palm === 'bar' || f.grip!.palm === 'hook', climbs = !!(f.grip as Rungs).every, taking = f.mode !== NAMED || f.had !== f.grip
    if (taking) { if (f.mode !== NAMED) f.stood = false; f.mode = NAMED; f.had = f.grip; if (f.age >= 0) f.rest.x.copy(f.ball).sub(S); f.rest.v.set(0, 0, 0); f.age = 1 } else f.rest.fade(dt, 0.06)
    // Start the short trailing leg where it was last drawn. Advancing by
    // a whole slow frame here can skip the only picture of the knee folding.
    if (taking && known && this.compact && climbing && !f.side && f.grip?.kind === 'point') f.t = 0
    this.place(f, p, f.first, f.side ? -1 : 1, dt, f.to, n, f.up, f.looked); const x = f.way > 0 ? clamp(f.t / f.way) : 1, e = x * x * (3 - 2 * x), arc = 4 * e * (1 - e), was = _t.copy(f.turn)
    // On a bar the sole stands on it, toes to what it belongs to; on a wall they go up, and who climbs it stands on the balls of his feet, heels low.
    const N = bar ? _w.copy(UP).addScaledVector(n, 0.25).normalize() : _w.copy(n), F = _u.copy(AHEAD).applyQuaternion(was)
    const wall = f.grip!.kind === 'point' && Math.abs(n.y) < 0.3
    if (bar) F.copy(n).negate()
    else if (wall) { N.addScaledVector(UP, 0.18).normalize(); F.copy(UP).addScaledVector(_d.crossVectors(UP, n), f.side ? 0.17 : -0.17) }
    else if (climbs) { N.addScaledVector(UP, 0.27).normalize(); F.copy(UP).addScaledVector(_d.crossVectors(UP, n), f.side ? 0.25 : -0.25) }
    // The toe can point straight down as the foot comes over an edge. Its side still tells us the heading.
    else if (N.y > 0.7) F.set(Math.sin(f.head), 0, Math.cos(f.head))
    F.addScaledVector(UP, bar ? 0 : 0.3).addScaledVector(N, -F.dot(N))
    if (F.lengthSq() < 0.02) { F.copy(Math.abs(N.y) < 0.9 ? UP : AHEAD); F.addScaledVector(N, -F.dot(N)) }
    F.normalize()
    _m.makeBasis(_c.crossVectors(N, F), N, F); _q.setFromRotationMatrix(_m)
    if (known && wall) {
      // The push can be only a few frames long. Take the remaining distance from the
      // last contact in the world, even when the heading has reversed in one step.
      const part = f.t >= f.way ? 1 : dt / (f.way - f.t + dt)
      f.turn.copy(_lastSole).slerp(_q, part)
      // The tips of long boots reach the wall before the ball as the
      // heel turns in. Allow for the pitch of the sole and the wall finish.
      const toe = this.body.front ?? 0.08 * this.leg
      _b.copy(f.ball).lerp(_a.copy(f.to).addScaledVector(N, (f.sole + 0.18 * toe) * s + 0.007), part)
    } else {
      // Continue the turn from the last sole. Changing clips halfway through a
      // step must not send it the long way round to the very same rung.
      if (known && x < 1) {
        const before = smooth(0, f.way, f.t - dt)
        f.turn.copy(_lastSole).slerp(_q, clamp((e - before) / Math.max(1e-6, 1 - before)))
      } else f.turn.slerp(_q, e)
      if (climbing && n.y > 0.7 && !bar && f.grip!.kind === 'point') {
        // Rise first, then step in. The trailing boot stays down until the
        // other knee is over the edge. Take both paths in the support's frame.
        const g = f.grip!, m = drawn(g)
        if (taking) into(g, m, f.from.copy(known ? f.ball : S).sub(f.to), false)
        const from = out(g, m, _c.copy(f.from), false), first = f.side === 1
        const rise = first ? smooth(0.045, 0.89, x) : this.compact ? smooth(0.2, 0.53, x) : smooth(0.085, 0.64, x)
        const step = smooth(first ? 0.21 : this.compact ? 0.07 : 0.28, 1, x)
        const around = first || this.compact ? e : smooth(0.2, 1, x)
        _b.copy(f.to).addScaledVector(from, 1 - step)
        _b.y = f.to.y + from.y * (1 - rise) + f.sole * s * rise
        // Make room for a short leg to fold with a large boot. Otherwise
        // the heel reaches the seat and the toe drops into the edge.
        const side = first ? _d.set(-0.15, 0.085, -0.03) : this.compact ? _d.set(0.67, 0.18, -0.39) : _d.set(0.12, 0.06, -0.05)
        _b.addScaledVector(side.applyQuaternion(this.turn), k * 4 * around * (1 - around))
      } else {
        const room = bar ? 0.02 * k : climbs ? 0.27 * (this.body.front ?? 0.065 * this.leg) * s : 0
        _b.copy(S).add(f.rest.x).lerp(_a.copy(f.to).addScaledVector(N, f.sole * s + room), e).addScaledVector(n, 0.08 * k * arc)
        _b.y += 0.06 * k * arc
        if (n.y > 0.7 && !bar) _b.addScaledVector(_d.set(f.side ? -1 : 1, 0, 0).applyQuaternion(this.turn), 0.16 * k * arc)
      }
    }
    f.over.copy(f.turn).multiply(was.invert())
    f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-s).add(_b); f.on = false; f.twist = 0
  }
  /** A small step from its old place to where he stands now. That is found once, with room for the whole foot. */
  private pass(f: Foot, S: Vector3) {
    const x = clamp(f.since / f.last), e = smooth(0.12, 0.95, x), arc = Math.sin(Math.PI * x); if (f.asks) { const g = f.told ? f.to : f.looked; S.x = g.x + Math.sin(f.head) * f.room; S.z = g.z + Math.cos(f.head) * f.room } const way = flat(S.x - f.at.x, S.z - f.at.z); wayDrawn(f.here, f.toes, _a)
    _b.set(lerp(f.at.x, S.x, e), S.y + (0.035 + 0.05 * this.k * clamp(way / 0.3)) * arc, lerp(f.at.z, S.z, e)); _b.y += this.under(f, _b, STEP); f.rest.clear(); this.lay(f, _c.copy(f.up).lerp(f.then, e).normalize(), f.twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head) * (1 - e), arc * lerp(0.4, -0.12, x))
  }
  /** Sends a foot off on the step that it takes in a blow, once its moment has come. */
  private strides(F: Footing) {
    for (const f of this.feet) if (f.strode !== F.of && F.t >= F.from[f.side] && F.t < F.till[f.side]) {
      f.strode = F.of; const { at } = F; if (f.on && at && flat(at[f.side].x - f.at.x, at[f.side].z - f.at.z) < (F.till[f.side] > F.from[1 - f.side] + 0.1 ? 0.28 : 0.1) * this.k) continue
      f.stamps = true; f.start.copy(f.ball); f.high0 = f.stood ? f.ball.y - level(f.at, f.up, f.ball.x, f.ball.z) - f.sole * this.s : 0; f.mode = STEP; f.on = f.asks = f.told = f.early = f.gone = false; f.since = 0; f.last = F.till[f.side] - F.t; f.rest.clear()
    }
  }
  /** That step: from where the foot is, on the ground or on its way, straight to its place, and down hard. */
  private stamp(f: Foot, S: Vector3) {
    const x = clamp(f.since / f.last), e = smooth(0, 1, x) * 0.6 + x * 0.4, way = flat(S.x - f.start.x, S.z - f.start.z); if (f.told) { S.x += Math.sin(f.head) * f.room; S.z += Math.cos(f.head) * f.room }
    _b.set(lerp(f.start.x, S.x, e), lerp(f.high0 + f.sole * this.s, S.y, smooth(0, 0.4, x)) + (0.02 + 0.09 * this.k * clamp(way / 0.8)) * Math.sin(Math.PI * Math.min(1, x ** 0.8)), lerp(f.start.z, S.z, e)); _b.y += this.under(f, _b, STEP); f.rest.clear(); wayDrawn(f.here, f.toes, _a)
    this.lay(f, _c.copy(f.up).lerp(f.then, e).normalize(), f.twist = f.stood ? wrapAngle(Math.atan2(_a.x, _a.z) - f.head) * (1 - e) : 0, 0.3 * Math.sin(Math.PI * x) * (1 - x) - 0.22 * smooth(0.5, 0.85, x) * (1 - smooth(0.9, 1, x)))
  }
  /** Comes down where it is drawn: on its heel if the toes are up, else on the ball. */
  private land(f: Foot, now: Cue) {
    const { s, k } = this, h = f.head + f.twist, sin = Math.sin(h), cos = Math.cos(h), n = _d.copy((f.told ? f.then : now.floor.out) as Vector3), heel = _a.copy(AHEAD).applyQuaternion(f.turn).dot(n) > 0.03, low = _e; if (heel) low.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); else low.copy(_b).addScaledVector(n, -f.sole * s)
    const at = _x.copy(low); if (heel) at.addScaledVector(_a.set(sin, 0, cos).applyQuaternion(_r.setFromUnitVectors(UP, n)), f.size * s)
    const went = f.mode === STEP ? f.room : f.moved, lip = f.mode === GAIT && f.room
    if (!f.asks /* a leg that ran out comes down again */ || this.astray(f, at.x - sin * went, at.z - cos * went) > (f.told && !f.rough && !lip ? 0.15 : 0.02) * k) this.look(f, at, now.floor.out); else f.room -= went
    // Over an edge there is nothing: it stands as if the ground went on.
    if (!f.told) { const g = f.next, on = now.floor; g.host = on.host; const m = drawn(g); put(g.at, into(g, m, _a.copy(this.root), true)); put(g.out, into(g, m, _a.set(on.out.x, on.out.y, on.out.z), false)) }
    const g = f.next; f.next = f.here; f.here = g; const m = drawn(g); out(g, m, f.at.set(g.at.x, g.at.y, g.at.z), true); out(g, m, f.up.set(g.out.x, g.out.y, g.out.z), false)
    // While it is high enough over the ground it still finds the place that has room for it.
    const high = clamp(low.y - level(f.at, f.up, low.x, low.z), 0, 0.4 * k), more = clamp(f.room, -2 * high, 2 * high); at.x += sin * more; at.z += cos * more; at.y = level(f.at, f.up, at.x, at.z); f.off.set(-sin * more, high, -cos * more); f.shift = more + went
    f.at.copy(at); put(g.at, into(g, m, at, true)); this.head(f, m, h)
    // Where the ground bends under a foot, as at the foot of a ramp, it lies on its ball and on what is under its heel.
    if (f.up.y < 0.998 || Math.abs(level(this.root, now.floor.out, f.at.x, f.at.z) - f.at.y) > 0.01 * k) {
      const long = f.size * s, F = _u.set(sin, 0, cos).applyQuaternion(_r.setFromUnitVectors(UP, f.up)), H = _d.copy(f.at).addScaledVector(F, -long), y = H.y; if (this.below(H, 0.3 * k, 0.05 * k, _way)) { const up = gripDrawn(_way, _f).y - y; if (up > 0.01 * k && up < 0.6 * long) { F.copy(f.at).sub(H.setY(y + up)).normalize(); f.up.crossVectors(F, _a.crossVectors(f.up, F)).normalize(); put(g.out, into(g, m, _a.copy(f.up), false)) } }
    }
    f.on = f.stood = true; f.firm = 0; f.free = f.down = f.gone = false; f.lack = Infinity; f.told = f.asks = false; f.far = f.room = f.moved = f.picked = 0
  }

  /** What hangs or climbs goes with its hands and feet: the weight is under those that hold, the shoulder goes with the hand that is higher or further ahead, and the hip with the foot that is. Under bars all of him turns with it, and his legs go apart like scissors. */
  private weigh(p: BodyPose, on: Cue['on'], dt: number) {
    const [l, r] = this.hands, [L, R] = this.feet, to = _x.set(0, 0, 0), t = _y.set(0, 0, 0), free = L.mode === FREE && R.mode === FREE; let lack = 0; if (on === 'hold' && l.grip && r.grip && l.share + r.share > 1) {
      const a = 1 - 0.85 * airy(l.track), b = 1 - 0.85 * airy(r.track), arm = this.len[B.armL + 1] + this.len[B.handL], up = (l.at.y - r.at.y) / arm, on = (l.at.z - r.at.z) / arm; to.x = 0.42 * (a * l.at.x + b * r.at.x) / (a + b); t.z = clamp(0.2 * up, -0.2, 0.2); t.y = free ? clamp(-0.6 * on, -0.55, 0.55) : clamp(-0.34 * on, -0.4, 0.4)
      if (L.mode === NAMED && R.mode === NAMED) {
        const h = clamp((L.to.y - R.to.y) / this.s / this.leg, -1, 1); to.x -= 0.09 * h; to.z = -0.05 * (airy(L.track) + airy(R.track))
        // Whose legs are too short for it has his hips closer to it, and leans back.
        for (const f of this.feet) lack = Math.max(lack, _u.fromArray(p.P, f.first * 3).distanceTo(by(_w.copy(f.to), this.undo, true)) - 0.95 * this.leg); lack = Math.min(lack, 0.8 * this.leg)
      }
    }
    const { shifts, turns } = this, k = 1 - Math.exp(-11 * dt); this.near += (lack - this.near) * k; shifts.lerp(to, k); turns.lerp(t, k); if (shifts.lengthSq() + turns.lengthSq() + this.near < 1e-7) return; this.shift(p.P, _w.copy(shifts).setZ(shifts.z + this.near))
    const { P } = p; if (this.near > 1e-3) turn(p, B.spine, B.handR, _q.setFromAxisAngle(_a.set(1, 0, 0), -0.8 * this.near / (this.shoulder.y - this.hip.y)), _b.fromArray(P, B.spine * 3)); if (free && Math.abs(turns.y) > 1e-3) { turn(p, B.hips, B.toeR, _q.setFromAxisAngle(UP, 0.35 * turns.y), _a.fromArray(P, 0)); for (const f of this.feet) f.ankle.add(_b.set(0, 0, (f.side ? 0.45 : -0.45) * turns.y * this.leg * this.s).applyQuaternion(this.turn)) }
    turn(p, B.hips, B.handR, _q.setFromAxisAngle(AHEAD, -0.35 * turns.z), _a.fromArray(P, 0)); for (let i = B.spine; i <= B.chest; i++) if (this.len[i] > 1e-4) turn(p, i, B.handR, _q.setFromAxisAngle(AHEAD, 0.5 * turns.z).multiply(_r.setFromAxisAngle(UP, turns.y / 3)), _a.fromArray(P, i * 3)); turn(p, B.neck, B.head, _q.setFromAxisAngle(AHEAD, -0.7 * turns.z).multiply(_r.setFromAxisAngle(UP, -(free ? 1.05 : 0.7) * turns.y)), _a.fromArray(P, B.neck * 3))
  }
  /** Hips go with hands that arm, collarbone and chest together do not bring to their place; then they sink as far as the leg asks for that is stretched most, after its heel has given what comes easily. */
  private sink(p: BodyPose, dt: number, mode: number, lowering: number, high: boolean, overhead: boolean, pair: boolean, liftingGate: boolean) {
    const lifting = this.hands[0].grip?.lift || this.hands[1].grip?.lift
    const { P } = p, { s, k, len } = this, go = _x.set(0, 0, 0); let need = 0, most = 0.11, n = 0, deep = 0
    if (mode !== GAIT || this.slow) for (const h of this.hands) if (h.share > 0) {
      const i = h.first, S = _a.fromArray(P, i * 3), d = _b.copy(h.goal).sub(S), far = (d.length() || 1e-6) + h.more, L = len[i + 1] + len[i + 2], long = L + h.gives; d.divideScalar(far)
      // A short arm reaching up needs the full vertical distance. Only
      // what remains of its length is available for reaching forward.
      if (high && mode === STAND && d.y > 0) {
        const r = flat(d.x, d.z), y = h.goal.y - S.y, reach = 0.97 * long
        const shift = r * far - Math.sqrt(Math.max(0, reach * reach - y * y))
        if (shift > 0 && r > 1e-3) {
          go.addScaledVector(d, h.lead * shift * smooth(0, 0.35, d.y) / r)
          n++
          continue
        }
      }
      const gives = 0.3 * (_c.fromArray(P, B.middle * 3).sub(S).cross(d).length() + _d.fromArray(P, i * 3 - 3).sub(S).cross(d).length()), all = 0.985 * long + gives; if (far <= all) continue
      // Down to what is low his knees bend, to all else the hips go along.
      const y = S.y - h.goal.y, x = flat(S.x - h.goal.x, S.z - h.goal.z); if (mode !== FREE && y > 0.5 * long && x < all) deep = Math.max(deep, (y - Math.sqrt(all * all - x * x)) * h.lead); else { go.addScaledVector(d, (far - all) * h.lead); n++ }
    }
    // Who bends down that far sits back, so that he does not fall over his toes.
    if (n > 1) go.divideScalar(n)
    if (mode !== FREE) {
      // Rise through the balls of the feet for a hold well above the shoulders.
      let height = 0
      if (overhead) for (const h of this.hands) if (h.share > 0) {
        height = Math.max(height, smooth(1.27, 1.54, h.at.y / this.shoulder.y) * h.lead)
      }
      go.y = height * this.leg * 0.16
    }
    if (deep > 0) go.z -= (0.2 - 0.16 * smooth(0.45, 0.8, lowering)) * deep
    go.clampLength(0, (mode === FREE ? 0.23 : high ? 0.38 : 0.125) * this.leg)
    // Both arms go up under a gate. Come onto the toes for the last
    // push and give at the knees as it goes overhead.
    if (overhead && this.hands[0].grip && this.hands[1].grip) {
      const [l, r] = this.hands, up = (l.at.y + r.at.y) / (2 * this.shoulder.y)
      go.y += this.leg * 0.17 * smooth(0.92, 1.3, up) * Math.min(l.lead, r.lead)
    }
    if (liftingGate && !this.hands[0].grip) go.y -= 0.255 * this.leg
    const rate = this.roomForWall(p, go, mode)
    this.sway.lerp(go, 1 - Math.exp(-rate * dt))
    if (this.sway.lengthSq() > 1e-7) this.shift(P, this.sway)
    if (Math.abs(this.sunk) > 1e-4) this.shift(P, _a.set(0, this.sunk / s, 0))
    // At a low wheel, bend for the resting grip. Chasing the height of
    // each hand makes the knees bob twice per revolution.
    const [left, right] = this.hands
    if (mode !== FREE && left.grip && (pair || left.grip.host instanceof RimKnob && right.grip?.host instanceof RimKnob)) {
      const y = gripPlace(left.grip, _a).applyMatrix4(this.undo).y, arm = len[B.armL + 1] + len[B.handL]
      deep = Math.max(deep, (this.shoulder.y - y - (pair ? 0.42 : 0.55) * arm) * Math.min(left.lead, right.lead))
    }
    // A single hand can reach all the way down beside the ankle. With a box
    // in front leave room for both knees as the trailing foot comes forward.
    if (deep > 0) { need = deep; most = lifting?.kind === 'one' ? 0.6 : 0.5 }
    if (mode !== FREE) for (const f of this.feet) if (f.mode !== NAMED) {
      _hip.fromArray(P, f.first * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball); const long = this.reachOf(f); raise(_ball, _ankle, _hip, long, f.on ? mode === GAIT ? 0.6 : 0.06 : 0.3)
      const x = _hip.x - _ankle.x, z = _hip.z - _ankle.z, d = _hip.y - _ankle.y - Math.sqrt(Math.max(0, long * long - x * x - z * z)); if (d > 0 && x * x + z * z < long * long * 0.8) need = Math.max(need, d); if (Math.abs(f.at.y - level(this.root, f.up, f.at.x, f.at.z)) > 0.03 * k) most = Math.max(most, 0.24)
    }
    // Knees start down before the arms run out. Count what the underlying pose already gave.
    if (lowering) {
      need = Math.max(need, P[1] - this.body.hip.y + 0.59 * this.leg * smooth(0.12, 0.77, lowering))
      most = 0.62
    }
    if (high) need = Math.max(0, need - this.sway.y)
    need = Math.min(need * s, most * k)
    const next = damp(this.low, need, lifting ? 30 : need > this.low ? 25 : this.steep ? 4 : 10, dt), fast = (lifting ? 3.6 : deep > 0 ? 2.2 : this.riser ? 1.5 * Math.min(1, Math.sqrt(k)) /* small ones do not bob down whole steps */ : 1.5) * dt
    this.low += clamp(next - this.low, -fast, fast); if (this.low < 1e-5) { this.low = 0; return } this.shift(P, _a.set(0, -this.low / s, 0))
  }
  /** Make room for the width of the body while backing onto a ledge
   * and for its depth as he turns to run. Return the speed of the lean. */
  private roomForWall(p: BodyPose, go: Vector3, mode: number) {
    const { armRoom: d, keepOff: n, leg, sinceLedge: t } = this
    const leaving = t > 0 && t < 0.125
    if (this.compact) {
      const forward = leg / 3, size = this.shoulder.y
      // The short sidestep has already placed boots and hips together
      // a third of a leg forward. Use the palm plane even at a distance.
      if (!t && mode === SLIDE) {
        const h = this.hands[0], g = h.grip
        if (g?.kind === 'plane' && h.face.z > 0.6) go.z += clamp(0.477 * size - g.at.x / this.s - forward, -0.18 * size, 0.33 * size)
      }
      const gap = d + (t ? 0 : forward)
      if (gap < 0.69 * size) {
        const room = size * (lerp(0.477, 0.703, Math.abs(n.x)) + (leaving ? 0.213 * (1 - 8 * t) : 0))
        go.addScaledVector(n, clamp(room - gap - go.dot(n), 0, 0.276 * size))
      }
    } else {
      if (!t) go.z += 0.134 * leg
      if (d < 0.6 && this.body.lift && (n.z > -0.3 || t < 0.125)) {
        let room = this.body.lift(p, -d, n.x, n.z, 0) + 0.018
        if (t) for (const h of this.hands) {
          const gap = _a.fromArray(p.P, h.first * 3 + 3).dot(n) + d
          room = Math.max(room, (this.body.elbow ?? 0.08) * 1.15 - gap)
        }
        go.addScaledVector(n, clamp(room - go.dot(n), 0, 0.21))
      }
      if (d < Infinity) {
        this.sway.applyQuaternion(this.handBack)
        if (!leaving && go.lengthSq() > 0.001) return 31
      }
    }
    return leaving ? 45 : this.slow ? 24 : 14
  }
  /** Takes hips, trunk, arms and head along, and the hip joints. */
  shift(P: Float32Array, v: V3) { for (let i = 0; i <= B.thighL; i++) { P[i * 3] += v.x; P[i * 3 + 1] += v.y; P[i * 3 + 2] += v.z } const i = B.thighR * 3; P[i] += v.x; P[i + 1] += v.y; P[i + 2] += v.z }
  /** The ball in the space of the model, under the ankle that stands in _ankle. */
  private balls(f: Foot, to: Vector3) { return to.copy(f.toe).applyQuaternion(_q.copy(this.turn).invert().multiply(f.turn)).add(_ankle) }
  /** How long a leg may get: nearly straight, or as straight as the pose has it. */
  private reachOf(f: Foot) { return Math.max(0.985 * this.leg, Math.min(f.long, 0.998 * this.leg)) }
  /** Turns thigh, shin and foot so that the foot is on its place. */
  private bend(f: Foot, p: BodyPose, dt: number, climbing = false) {
    const { G, P } = p, { off } = this.body, { s } = this, i = f.first, a = i + 2, b = i + 3; _hip.fromArray(P, i * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball)
    if (!f.on) {
      // A short leg can fold almost in half when the hips sink after a fall.
      // Keep the heel below the seat as it passes underneath, subject to the floor.
      const d = _a.copy(_ankle).sub(_hip), length = f.mode === GAIT ? Math.max(f.long, 0.36 * this.leg) : f.long
      // On a high rung the heel can come up alongside the seat.
      const close = f.mode === NAMED && (f.then.y > 0.7 || f.grip?.kind === 'line')
      const least = Math.min(length, (close ? 0.25 : f.rough ? 0.36 : 0.45) * this.leg)
      if (d.length() < least) {
        // A roll or a climb can take him upside down. Move away from the hip along the leg then.
        const low = _c.set(0, -1, 0)
        // When the trailing boot is above the hip on an incline, pushing
        // straight down would take it across the whole width of the fold.
        if (f.mode === GAIT && d.lengthSq() > 1e-5) low.lerp(_d.copy(d).normalize(), smooth(-0.18 * this.leg, 0, d.y)).normalize()
        if ((f.mode === FREE || f.mode === SLIDE) && d.lengthSq() > 1e-4) low.copy(d).normalize()
        const has = d.dot(low), room = f.mode === FREE || f.mode === NAMED || low.y >= 0 ? 9 : Math.max(0, (by(_d.copy(_ball), this.m, true).y - this.under(f, _d, f.mode)) / s - f.sole) / -low.y
        const more = Math.min(room, Math.sqrt(Math.max(0, least * least - d.lengthSq() + has * has)) - has)
        _ankle.addScaledVector(low, more); _ball.addScaledVector(low, more)
      }
    }
    // As the ball takes the weight on landing, let the heel rise progressively.
    // Otherwise it can kick up to full height and fall straight back on the next frame.
    const give = !f.on ? 0.3 : f.mode === GAIT && f.due > 0 ? 0.3 + 0.75 * smooth(0, 0.05, 0.12 - f.due) : 1.05
    const turn = _t.copy(this.turn).invert(), foot = _s.copy(turn).multiply(f.turn), up = raise(_ball, _ankle, _hip, this.reachOf(f), give)
    if (up) { foot.premultiply(_q.setFromAxisAngle(_axis, up)); if (f.had || f.mode === GAIT) f.turn.multiplyQuaternions(this.turn, foot) }
    if (!f.on && f.mode === GAIT && this.hill < -2) {
      // Keep a little give at full extension. Near a straight knee even a
      // small change in the distance to the ankle gives a very fast bend.
      const leg = _d.copy(_ankle).sub(_hip), length = leg.length() / this.leg, x = length - 0.919
      if (x > 0) _ankle.addScaledVector(leg, -(x > 0.15 ? x - 0.075 : x * x / 0.3) / length)
    }
    // A foot that is drawn up on to an edge goes to where its knee was. The knee turns with the leg then as it does on the way there from hanging straight down; and until the foot is back with the pose.
    if (climbing && f.mode === NAMED && f.then.y > 0.7 && f.grip?.kind === 'point') {
      // Take the leading knee outside the arm that bears his weight; the other one comes through straight ahead.
      _side.set(f.side ? -1.3 : this.compact ? 0.85 : 0.22, 0, 1).applyQuaternion(_q.setFromUnitVectors(DOWN, _d.copy(_ankle).sub(_hip).normalize()))
    } else {
      _side.copy(f.knee).applyAxisAngle(UP, f.on ? 0.4 * f.twist : 0)
      // In flight take the shortest arc with the ankle. Going through
      // vertical here can reverse the knee on an upside-down pose.
      if (f.mode === FREE && !this.stair?.span && !f.had) _side.applyQuaternion(_q.setFromUnitVectors(f.line, _d.copy(_ankle).sub(_hip).normalize()))
      // The foot can still be behind him while the next stride reaches forward.
      // Carry the bend through vertical so the knee stays on the same side.
      if (this.coasting || this.stair?.span || f.mode === NAMED || f.mode === GAIT || f.mode === STEP || f.mode === STAND || f.had && !f.on) _side.applyQuaternion(_q.setFromUnitVectors(f.line, DOWN)).applyQuaternion(_q.setFromUnitVectors(DOWN, _d.copy(_ankle).sub(_hip).normalize()))
    }
    const lack = this.fold(i, _hip, _ankle, f.line, f.knee, _side, 1) * s; this.set(p, i); foot.toArray(G, a * 4)
    _a.set(off[b * 3], off[b * 3 + 1], off[b * 3 + 2]).applyQuaternion(foot); for (let j = 0; j < 3; j++) P[b * 3 + j] = P[a * 3 + j] + _a.getComponent(j)
    _q.copy(turn).multiply(f.over).multiply(this.turn).multiply(_r.fromArray(G, b * 4)).toArray(G, b * 4)
    by(_b.fromArray(P, b * 3), this.m, true); f.speed.copy(_b).sub(f.ball).divideScalar(dt); f.ball.copy(_b); if (f.speed.distanceToSquared(this.vel as Vector3) > 1600) f.speed.copy(this.vel as Vector3) // no foot is so fast: he was put elsewhere
    const nearer = lack < f.lack; f.lack = lack; f.held = lack < 0.01 && (f.mode === NAMED ? f.t >= f.way && f.track.done >= 1 : f.on && f.off.lengthSq() < 1e-4); if (f.held) f.firm += dt; if (f.mode !== FREE && f.mode !== NAMED) this.seen.under = Math.max(this.seen.under, this.under(f, _b, f.mode) + f.sole * s - _b.y); if (!f.on) return
    if (lack < 0.006 * this.k) { if (_a.copy(AHEAD).applyQuaternion(f.turn).dot(f.up) <= 0) this.seen.slip = Math.max(this.seen.slip, flat(_b.x - f.at.x - f.up.x * f.sole * s - f.off.x, _b.z - f.at.z - f.up.z * f.sole * s - f.off.z)); return }
    // He has just stepped on to it, and it is a little too far or too low still.
    if (nearer) return
    // The leg has run out: it lets go. Who goes on catches up in the air, who stands takes a step.
    const m = drawn(f.here); _b.y = level(f.at, f.up, _b.x, _b.z); f.at.copy(_b); put(f.here.at, into(f.here, m, _a.copy(_b), true)); f.on = f.asks = f.told = f.early = false; f.free = true; f.since = 0; if (f.mode === STAND) { f.mode = STEP; f.last = 0.2 } else { f.gone = true; /* It comes down again where it had room. */ f.room = f.moved = f.shift; f.asked.x += Math.sin(f.head) * f.shift; f.asked.z += Math.cos(f.head) * f.shift; f.rest.x.set(_b.x, f.ball.y - _b.y, _b.z).sub(f.asked); f.age = 1 }
  }
  /**
   * Two bones from joint i, which is at H, meet a place. line and side: the way from their first to their last joint before, and on which side of it the one between them was; then: on which side it
   * should be now, share: how much of the way round to that, seen from a turn that it has already. Finds the joint between them (_mid), their end (_end), the turn of the whole (_all) and how far that
   * went about the line (_round). Returns the metres that are missing.
   */
  private fold(i: number, H: Vector3, to: Vector3, line: Vector3, side: Vector3, then: Vector3, share: number, has = 0, hand?: Hand) {
    const l1 = this.len[i + 1], l2 = this.len[i + 2], d = _w.copy(to).sub(H), far = d.length() || 1e-6, D = clamp(far, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); d.divideScalar(far)
    // The whole triangle turns: first the line, then about it, so that the middle joint comes to its side. So bones keep their roll against the bend.
    const M = _all.setFromUnitVectors(line, d), was = _c.copy(side).applyQuaternion(M).normalize(), now = _d.copy(then).addScaledVector(d, -then.dot(d)); _round = has
    if (share > 0 && now.lengthSq() > 1e-8) {
      let angle = Math.atan2(_e.crossVectors(was, now).dot(d), was.dot(now)) - has
      // The shortest turn can change sign halfway to a ledge. Keep going round the same way.
      if (hand && share < 1) { hand.arc += wrapAngle(angle - hand.arc); angle = hand.arc }
      else angle = wrapAngle(angle)
      _round += share * angle
    }
    if (hand && hand.bend.lengthSq() > 0.1) {
      // Carry the elbow around with the line of the arm. As the chest passes the
      // hands the pole may switch sides, but the elbow still has to get there.
      const bend = hand.bend.applyQuaternion(_q.setFromUnitVectors(hand.reaching, d))
      // A free elbow can come round faster than one supporting a grip.
      const before = Math.atan2(_e.crossVectors(was, bend).dot(d), was.dot(bend))
      const by = this.elbowTurn * (hand.folding ? 2.2 : share ? 1 : 1.6)
      const turn = wrapAngle(_round - before)
      if (!share && Math.abs(turn) > by) hand.folding = true
      _round = before + clamp(turn, -by, by)
    }
    const cos = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)
    const radius = Math.sqrt(1 - cos * cos) * l1
    if (hand && this.armRoom < 0.61) {
      // With shoulder and wrist fixed, the elbow can travel on a circle.
      // Find the arc on our side of the wall, then turn to its nearer end.
      const n = this.keepOff, u = n.dot(was), v = _e.crossVectors(d, was).dot(n)
      const center = this.armRoom + H.dot(n) + cos * l1 * n.dot(d)
      const room = (this.body.elbow ?? 0.07) * (hand.grip?.palm === 'brush' ? 1.05 : 1.4)
      const span = radius * Math.hypot(u, v)
      if (span > 1e-4 && center - span < room) {
        const by = wrapAngle(Math.atan2(v, u) - _round), limit = Math.acos(clamp((room - center) / span, -1, 1))
        _round += clamp(Math.abs(by) - limit, 0, this.elbowTurn * 1.7) * Math.sign(by)
      }
    }
    now.copy(was).applyAxisAngle(d, _round)
    if (hand) { hand.bend.copy(now); hand.reaching.copy(d) }
    M.premultiply(_r.setFromAxisAngle(d, _round))
    _mid.copy(H).addScaledVector(d, cos * l1).addScaledVector(now, radius)
    _end.copy(H).addScaledVector(d, D)
    return far - D
  }
  /** Turns the two bones from joint i as fold() found it. */
  private set({ G, P }: BodyPose, i: number) {
    const { off } = this.body; for (let j = 0; j < 2; j++) { const o = (i + j) * 4, n = (i + j + 1) * 3, g = _r.fromArray(G, o).premultiply(_all), b = _e.set(off[n], off[n + 1], off[n + 2]).applyQuaternion(g).normalize(); if (j) _a.copy(_end).sub(_mid).normalize(); else _a.copy(_mid).sub(_u.fromArray(P, i * 3)).normalize(); g.premultiply(_q.setFromUnitVectors(b, _a)).toArray(G, o) }
    _mid.toArray(P, i * 3 + 3); _end.toArray(P, i * 3 + 6)
  }

  // ---- hands ----
  /** The place of a grip on this frame, in the world: where, which way it faces, and which way it runs: a line, a rung, or the wall as he goes along it. goal: where the limb will be when it has come over to the next. */
  private place(l: Limb, p: BodyPose, first: number, side: 1 | -1, dt: number, at: Vector3, face: Vector3, run: Vector3, goal: Vector3, highBar = false) {
    const g = l.grip as Rungs, { every = 0, aside = 0, ends } = g, m = drawn(g), wall = g.kind === 'plane', { s } = this, left = _left.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); out(g, m, _c.set(g.out.x, g.out.y, g.out.z), false).normalize()
    // Which way a wall faces is eased, for corners and rough ones.
    if (wall) face.lerp(_c, l.t > dt ? 1 - Math.exp(-12 * dt) : 1).normalize(); else face.copy(_c)
    if (wall && !every) {
      // He goes along it: seen from his middle, so that the hand slides with him. Ahead means ahead of its shoulder, which leans on before his feet and swings as he runs.
      _b.set(face.x, 0, face.z).normalize(); run.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); run.addScaledVector(_b, -run.dot(_b)); if (run.lengthSq() < 0.04) run.copy(left).multiplyScalar(side); run.normalize()
      by(_a.fromArray(p.P, first * 3), this.m, true).sub(this.at); at.copy(this.at).addScaledVector(_b, -g.at.x).addScaledVector(run, g.at.z + _a.dot(run)); at.y += g.at.y; goal.copy(at); return
    }
    // Along, and across to his left. A wall is counted from the middle of what it belongs to, so that its holds stay where they are.
    const over = _over
    if (wall) { out(g, m, at.set(0, 0, 0), true); at.addScaledVector(face, g.along ? out(g, m, _a.set(g.at.x, g.at.y, g.at.z), true).sub(at).dot(face) : _a.copy(this.at).sub(at).dot(face) - g.at.x)
      // Keep a fixed basis on the wall. The body can turn through a right angle
      // while a foot is still on it, which must not reverse both its coordinates.
      over.crossVectors(face, UP); if (over.lengthSq() < 0.01) over.copy(left)
      over.normalize(); run.crossVectors(over, face)
    }
    else {
      if (g.taken) at.copy(g.taken)
      else out(g, m, at.set(g.at.x, g.at.y, g.at.z), true)
      if (g.along) out(g, m, run.set(g.along.x, g.along.y, g.along.z), false); else run.crossVectors(UP, face); if (run.lengthSq() < 0.01) run.copy(left); run.normalize(); goal.copy(at); if (g.kind !== 'line') return; over.crossVectors(run, face).normalize() }
    // Whoever turns about under bars has each hand on its old side of them until it goes over.
    const about = !wall && over.dot(left) < 0 ? -1 : 1
    // Its natural place: beside its shoulder, or a little over that on what goes up, and a foot well under the hips. On rungs both keep step, a hand with the foot across from it.
    const foot = first >= B.thighL, rise = wall || !g.along ? run.y : g.along.y /* also of a rope that swings far out */, up = Math.abs(rise) > 0.7 ? Math.sign(rise) : 0, { shoulder, hip } = this, arm = (this.len[B.armL + 1] + this.len[B.handL]) * s, mid = up && !wall ? 0.69 * shoulder.y : shoulder.y /* with a rope he turns about his middle */
    const me = by(mid < shoulder.y ? _a.set(0, mid, 0) : _a.set(shoulder.x * side, mid, shoulder.z), this.m, true).sub(at), aim = _me.set(me.dot(run) + up * ((shoulder.y - mid) * s + 0.2 * arm), wall ? me.dot(over) : aside * side * about)
    if (foot) {
      const d = (shoulder.y - hip.y + (wall ? 0.56 : 0.62) * this.leg) * s + 0.2 * arm
      by(_a.set(hip.x * side, hip.y, hip.z), this.m, true).sub(at)
      if (up) aim.x -= up * (every ? Math.max(1, Math.round(d / every)) * every : d)
      else aim.x = _a.dot(run)
      if (wall) aim.y = _a.dot(over) + 0.03 * side * this.k
    }
    if (up && !every) aim.x += 0.09 * side * this.k * (foot ? -1 : 1)
    // Lead with his travel along the rungs. Measuring the speed of
    // the reaching hand itself makes it step back and forth at the end.
    const going = this.vel.x * run.x + this.vel.y * run.y + this.vel.z * run.z
    if (every && !up && !wall) aim.x += 0.15 * arm * clamp(going / 1.5, -1, 1)
    if (ends) {
      if (wall) {
        out(g, m, _a.set(g.at.x, g.at.y, g.at.z), true).sub(at)
        const o = _a.dot(over), k = out(g, m, _a.set(g.along!.x, g.along!.y, g.along!.z), false).dot(over) < 0 ? -1 : 1
        aim.y = clamp(aim.y, o + (k > 0 ? ends[0] : -ends[1]), o + (k > 0 ? ends[1] : -ends[0]))
      } else aim.x = clamp(aim.x, ends[0], ends[1])
    }
    if (wall) aim.x += (foot ? 0.06 : -0.05) * side * this.k
    // One knee high, the other leg long: nobody hangs like a frog.
    const waits = wall && foot && up !== 0 && !this.compact && this.vel.x ** 2 + this.vel.y ** 2 + this.vel.z ** 2 < 0.003
    if (wall && foot && up && !this.compact) { const high = side * (waits ? Math.sign(this.knee) : this.knee); aim.x += this.leg * s * (this.hangs ? high > 0 ? 0.15 : 0.24 : high > 0 ? 0.16 : 0.2) * high }
    // The rules have already placed him up at the lip. While he rises to
    // it, pick footholds below the hip that is actually in the picture.
    if (foot && wall && up) {
      const planted = by(_a.fromArray(p.P, first * 3), this.m, true).sub(at).dot(run)
      aim.x = Math.min(aim.x, planted - 0.32 * this.leg * s)
    }
    // Spread the arms around the visor on a single horizontal bar.
    if (highBar && this.compact) {
      aim.x += side * 0.207 * arm * Math.sign(run.dot(left))
      within(aim, ends)
    }
    const other = (foot ? this.feet : this.hands)[side > 0 ? 1 : 0]
    let span = ends
    if (!foot && !wall && g.palm === 'hook' && !up && ends) {
      // On entering a corner the first hand leaves a palm's width for the
      // second. On the straight neither reaches across the other's next hold.
      const gap = Math.min(0.13 * this.k, (ends[1] - ends[0]) / 2), before = side * (run.x * face.z - run.z * face.x) > 0
      const next = other.track.to.x, same = other.grip === g && Number.isFinite(next)
      _span[0] = before ? ends[0] : Math.min(ends[1], Math.max(ends[0], same ? next : ends[0]) + gap)
      _span[1] = before ? Math.max(ends[0], Math.min(ends[1], same ? next : ends[1]) - gap) : ends[1]
      span = _span; within(aim, span)
    }
    // He comes to the overhead rungs with his right hand ahead.
    const lead = up ? (foot ? -side : side) : every && !wall ?
      (side > 0 ? -0.5 : 1.5) * Math.sign(Math.sin(this.yaw) * run.x + Math.cos(this.yaw) * run.z) : 0
    const short = (l as Foot | Hand).lack > 0.015 && l.t > l.way
    const t = l.track, X = t.to.x, Y = t.to.y
    // Whoever waits there and changes the leg that bears him goes from one place just to the other.
    const leg = Math.sign(this.knee); if (!waits || t.on.x !== t.on.x || l.t < 0.1) t.leg = leg; else {
      if (t.leg !== leg && t.done >= 1 && other.track.done >= 1) { t.leg = leg; t.on.copy(t.to); snap(t.to.copy(aim), every, true); t.done = 0; t.lasts = 0.26 } aim.copy(t.to); t.me.copy(aim); t.speed.set(0, 0)
    }
    const x = this.handOver(t, other.track, aim, g, wall, lead, side * run.dot(left), side,
      (up ? 1.5 : 2) * arm, dt, l.t < 0.04, wall ? undefined : span, short, going)
    // A wall that names its knobs: a limb that sets out takes the one next to where it goes.
    if (wall && (t.to.x !== X || t.to.y !== Y)) { t.onOut = t.toOut; t.toOut = this.knob(l, g, m, at, face, run, side); if (t.done >= 1) { t.on.copy(t.to); t.onOut = t.toOut } }
    // Give the free hand room to swing below each overhead rung.
    // A short leg says very little about the size of a glove.
    const arc = g.drop !== undefined ? Math.min(0.22 * arm, 0.228 * every) : (foot ? 0.09 : 0.05) * this.k
    goal.copy(at).addScaledVector(run, t.to.x).addScaledVector(over, t.to.y); if (wall) goal.addScaledVector(face, t.toOut)
    at.addScaledVector(run, lerp(t.on.x, t.to.x, x)).addScaledVector(over, lerp(t.on.y, t.to.y, x)).addScaledVector(face, arc * 4 * x * (1 - x) + (wall ? lerp(t.onOut, t.toOut, x) : 0))
    if (every) run.copy(over).multiplyScalar(about)
  }
  /** Moves the place that a limb goes to onto the nearest knob of the wall, if there is one within reach, and beside a limb that has it already. Returns how far that stands out. at: the wall right before the middle of what it belongs to. */
  private knob(l: Limb, g: Rungs, m: Matrix4 | null, at: Vector3, face: Vector3, up: Vector3, left: number): number {
    const host = g.host, holds = host && !('matrix' in host) ? (host.data.climb as { holds?: readonly (readonly [number, number, number])[] } | undefined)?.holds : undefined; if (!holds) return 0
    const { to } = l.track; let best = KNOB * this.k, x = to.x, y = to.y, off = 0
    for (const h of holds) {
      const p = out(g, m, _a.set(h[0], h[1], h[2]), true).sub(at), z = p.dot(face); if (z < -0.03 || z > 0.2) continue; const u = p.dot(up), w = p.dot(_over); let d = flat(u - to.x, w - to.y), shared = false; if (d >= best) continue
      for (const o of this.four) if (o !== l && o.grip === g && flat(o.track.to.x - u, o.track.to.y - w) < 0.06 * this.k) shared = true; if (shared) d += 0.12 * this.k; if (d < best) { best = d; x = u; y = shared ? w + 0.08 * left * this.k : w; off = z }
    }
    to.set(x, y); return off
  }
  /**
   * Hand over hand: a limb stays where it is until he has gone on so far that it has to come after, further at once the faster he goes, and never two hands or two feet together. me: its natural place
   * now; first: halves of a step that it begins further on than there; ahead, across: how far it is the one in front when he goes along or across; most: metres that a limb may go at once; short: it no longer reaches its place; going: metres a second that he goes along it as he takes hold. Returns how far it is on its way, 0..1.
   */
  private handOver(t: Track, mate: Track, me: Vector2, g: Rungs, both: boolean, first: number, ahead: number, across: number, most: number, dt: number, anew: boolean, ends: readonly [number, number] | undefined, short: boolean, going: number) {
    const { every = 0, drop } = g
    const { k } = this, { on, to, speed } = t; if (anew || on.x !== on.x) { t.done = 1; speed.set(going, 0); on.copy(me); on.x += 0.5 * every * first; to.copy(within(snap(on, every, both), ends)); on.copy(to) } else { const e = 1 - Math.exp(-25 * dt), f = e / dt; speed.x += (me.x - t.me.x) * f - speed.x * e; if (both) speed.y += (me.y - t.me.y) * f - speed.y * e } t.me.copy(me)
    const v = speed.length(), go = v > 0.1 ? 1 / v : 0, x = speed.x * go, y = speed.y * go, far = every ? every * clamp(Math.round((0.5 + 0.12 * v) * k / every), 1, Math.max(1, Math.floor(most / every))) : Math.min(most, clamp(0.2 + 0.12 * v, both ? 0.2 : 0.36 /* a rope swings under him: hands stay */, 0.6) * k)
    // While it is on its way he goes on: it leaves so much earlier and goes so much further that it is as far ahead of him when it comes as it is behind when it leaves.
    const lasts = clamp((drop === undefined ? 0.4 : 0.43) * far / Math.max(0.1, v), 0.07, 0.2), half = 0.5 * Math.min(0.8 * far, v * lasts)
    if (t.done >= 1) {
      on.copy(to); const dx = me.x - on.x, dy = me.y - on.y, behind = dx * x + dy * y + 0.06 * far * (ahead * x + across * y), off = flat(dx, dy)
      if ((behind > 0.5 * far - half || short && behind > 0.15 * far || !both && Math.abs(dy) > 0.1 * k /* he has turned about under it */) && (mate.done >= 1 || behind > 0.9 * far) || off > far * (every && !both ? 1.3 : go ? 1 : 0.75)) {
        to.set(me.x + (0.5 * far + half) * x, me.y + (0.5 * far + half) * y); snap(to, every, both)
        // On rungs each goes one further than the other.
        const next = mate.to.x + every * Math.sign(x), d = (next - me.x) * Math.sign(x); if (every && !both && far > 1.5 * every && d > 0 && d < 0.5 * far + half + 0.5 * every) to.x = next; within(to, ends); if (to.distanceToSquared(on) > 1e-6) { t.done = 0; t.lasts = lasts }
      }
    }
    if (t.done < 1) t.done = Math.min(1, t.done + dt / (t.lasts = Math.min(t.lasts, lasts))); return t.done < 1 ? t.done * t.done * (3 - 2 * t.done) : 1
  }
  /** Keep the palm on the surface as it goes from a pickup to a carry. The same path works on the way back down. */
  private lift(h: Hand, shape: NonNullable<Grip['lift']>, load: Cue['load']) {
    const { s, compact } = this, { at, face, goal } = h
    if (shape.kind === 'one') {
      // The floor is in the way of taking it from below. Roll the palm round from the near face.
      const up = smooth(0.025, 0.36, at.y * s), swing = lerp(1.45, compact ? 0.87 : 0, up)
      const n = _a.copy(face).applyAxisAngle(_d.set(this.forward.z, 0, -this.forward.x), swing), move = _b.copy(n).sub(face).multiplyScalar(shape.radius / s)
      at.add(move); goal.add(move); face.copy(n)
      return
    }
    const base = load?.under[h.name], low = 1 - smooth(0.23, 0.7, at.y * s)
    const near = _a.set(face.z, 0, -face.x).normalize().multiplyScalar(h.side)
    // If the arms cannot span the box, take the near corners.
    const arm = this.len[h.first + 1] + this.len[h.first + 2]
    if (compact && !base || shape.half > arm * s) {
      const width = compact ? 0.2 / s : this.shoulder.x + 0.45 * arm
      const side = _b.copy(face)
      face.lerp(near, compact ? 0.9 : 0.8).normalize()
      near.multiplyScalar(shape.inset / s).addScaledVector(side, -Math.max(0, shape.half / s - width))
    } else near.multiplyScalar((base ? 0.085 : 0.07 * low) / s)
    near.y = (compact ? Math.min(0.46 * shape.height, 0.19) : Math.min(0.3 * shape.height, 0.125) * low) / s
    at.add(near); goal.add(near)
    if (!base || !load) return
    // Down along each side first, then across the underside. Follow the actual tilt of the box.
    const target = by(gripDrawn(base, _a), this.undo, true), bottom = by(wayDrawn(base, base.out, _d), this.undo, false).normalize()
    const height = target.y * s / load.b.h, down = smooth(0.18, 0.65, height), across = smooth(0.53, 0.94, height)
    const along = _v.copy(this.forward).addScaledVector(bottom, -bottom.dot(this.forward)).normalize()
    target.addScaledVector(along, -Math.min(0.28, load.half * 0.6) / s * smooth(0.2, 0.65, height) * smooth(0.1, 0.55, target.dot(this.forward) * s))
    const delta = target.sub(at), depth = delta.dot(bottom)
    delta.multiplyScalar(across).addScaledVector(bottom, depth * (down - across))
    at.add(delta); goal.add(delta); face.lerp(bottom, smooth(0.37, 0.74, height)).normalize()
  }
  /** Where a hand is or goes on this frame, in the model. */
  private aim(h: Hand, p: BodyPose, now: Cue, dt: number) {
    h.onWall = false
    h.heed(now.holds[h.name], now, dt); const g = h.grip; if (!g) { h.share = h.lead = 0; h.lost = h.held = false; return }
    this.place(h, p, h.first, h.side, dt, h.at, h.out, h.along, h.goal, now.body.name === 'high_bar'); by(h.goal, this.undo, true); h.gives = Math.abs(h.palm.x); h.share = h.way > 0 ? smooth(0, h.way, h.t) : 1; h.lead = h.way > 0 ? smooth(0, h.way, h.t + 0.07) : 1; if (h.off) { h.share *= 1 - h.off; h.lead *= 1 - h.off; h.off = 0 } by(h.at, this.undo, true); by(h.face.copy(h.out), this.undo, false).normalize(); by(h.along, this.undo, false).normalize()
    // A hand pressing down on its heel adds almost no length to the arm.
    // Use the same shift as strain() so the shoulder follows it all the way.
    if (g.palm === 'flat' && g.kind === 'line' && h.face.y > 0.7) h.gives *= this.press(h, p.P[h.first * 3 + 1])
    // Leave room for a mitt under the lip of a rising gate.
    if (this.compact && now.job?.name === 'gate' && g.palm === 'hook') {
      const by = 0.055 / this.s
      h.at.z -= by; h.goal.z -= by
    }
    if (g.kind === 'plane' && !(g as Rungs).every && (g.palm === 'flat' || g.palm === 'brush') && Math.abs(h.face.y) < 0.3) {
      // The shoulder aims for the wrist. The measured outer surface of
      // the glove below will meet the plane at the marked point.
      h.onWall = true
      h.goal.addScaledVector(h.face, (this.body.palm ?? 0) * 0.84)
      if (now.body.name === 'sidle') {
        // Short arms reach below shoulder height. Longer arms spread
        // farther along the wall so the elbows do not fold backwards.
        if (this.compact) {
          const down = 0.138 * this.shoulder.y
          h.at.y -= down; h.goal.y -= down
        } else {
          const spread = 0.114 * this.leg
          h.at.addScaledVector(h.along, spread); h.goal.addScaledVector(h.along, spread)
        }
      }
    }
    if (g.lift) this.lift(h, g.lift, now.load?.e === g.host ? now.load : undefined)
    h.soon(this.slow, dt)
    if (g.palm === 'bar' || g.palm === 'hook') { const d = _a.copy(h.goal).sub(_b.fromArray(p.P, h.first * 3)).normalize().dot(h.along); h.gives *= Math.sqrt(Math.max(0.04, 1 - d * d)) }
    // When a game moves a pickup away on use, the hand lets go where the object was.
    // A hand reaching for a bar or an edge can still be well below it.
    const hook = g.kind === 'line' && g.palm === 'hook'
    if (h.had === g && (h.held || !hook) && h.share >= 1 && h.at.distanceToSquared(h.wrist) > 4 * this.leg * this.leg) h.lost = true
    // Out of reach for too long: it has let go, until the place comes near again.
    if (h.lost && _a.fromArray(p.P, h.first * 3).distanceTo(h.at) < 0.95 * (this.len[h.first + 1] + this.len[h.first + 2]) + Math.abs(h.palm.x)) { h.lost = false; h.t = h.share = h.lead = 0; h.anew = true /* it looks anew how it can lie there */ } if (h.lost) h.share = h.lead = 0
  }
  /** The chest goes with hands that do not reach their place: up to 20 degrees, further only for what is far off a short arm while he stands, and down to the floor when his knees are bent already. The head keeps looking where it did. */
  private lean(p: BodyPose, dt: number, lowering: number, wheel: boolean, single: boolean, key: boolean, pair: boolean, tows: boolean) {
    const { P } = p, to = _x.set(0, 0, 0), c = _c.fromArray(P, B.middle * 3); let all = 0, most = 0, tip = 0, box = false
    for (const h of this.hands) if (h.share > 0) {
      const lift = h.grip?.lift
      if (lift) {
        box ||= lift.kind === 'box'
        tip = Math.max(tip, h.lead * (1 - smooth(0.28, 0.8, h.at.y * this.s)) * (lift.kind === 'one' ? 0.4 : 0.55))
      }
      const S = _a.fromArray(P, h.first * 3), d = _b.copy(h.goal).sub(S), far = d.length() + h.more
      const lack = far - 0.94 * (this.len[h.first + 1] + this.len[h.first + 2]) - h.gives
      S.sub(c); all += S.lengthSq()
      if (lack > 0) { most = Math.max(most, lack * h.lead); to.add(S.cross(d).multiplyScalar(lack * h.lead / far)) }
    }
    if (all) {
      to.divideScalar(all)
      to.x += Math.max(tip, 0.6 * smooth(0.2, 0.76, lowering)) * smooth(0.36, 0.7, this.k)
      to.clampLength(0, this.compact && box ? 0.1 : 0.35 + 0.65 * smooth(0.1, 0.45, this.low / this.k) + 0.3 * smooth(0.07, 0.2, most / this.k) * +this.slow)
    }
    // A leaf that he pulls comes at him: he does not bend down to it.
    if (tows) to.clampLength(0, 0.1)
    if (single) for (const h of this.hands) if (h.share > 0) {
      // Turn the working shoulder forward to give the hand room beside
      // the cheek. Draw back as the handle comes in, and ease the sideways
      // lean for a high grip. Distances here are relative to this rig.
      const reach = h.lead * smooth(0.44, 0.94, h.at.y / this.shoulder.y)
      const high = smooth(1.32, 1.48, h.goal.y / this.shoulder.y)
      const ahead = h.goal.z / (this.len[h.first + 1] + this.len[h.first + 2])
      const near = 1 - smooth(0.5, 0.9, ahead), far = smooth(0.99, 1.11, ahead)
      to.x = Math.min(to.x, 0.35 * far - 0.29 * near + (1 - reach) * 0.48)
      to.y -= h.side * reach * lerp(0.42, 0.06, far)
      to.z += h.side * reach * (1 - 0.65 * high) * (0.23 * (1 - far) + 0.1 * near)
    }
    if (key) for (const h of this.hands) if (h.share > 0) {
      to.x *= 0.25
      to.y = to.y * 0.5 - h.side * h.lead * 0.46
      to.z = to.z * 0.5 + h.side * h.lead * 0.1
    }
    if (pair) {
      const [left, right] = this.hands, arm = this.len[left.first + 1] + this.len[left.first + 2]
      to.x += 0.54 * Math.max(0, left.at.z / arm - 0.48) * Math.min(left.lead, right.lead)
    }
    // Leave room for the visor as both arms reach past it.
    if (this.compact && this.hands[0].grip?.kind === 'line' && this.hands[0].grip.palm === 'hook' &&
      this.hands[1].grip?.palm === 'hook') to.x = Math.min(to.x, 0.15)
    if (wheel) to.x *= 0.31
    this.help.lerp(to, 1 - Math.exp(-(this.slow ? 24 : 14) * dt)); const angle = this.help.length(); if (angle < 1e-4) return; const axis = _d.copy(this.help).divideScalar(angle)
    let n = 0; for (let i = B.spine; i <= B.chest; i++) if (this.len[i] > 1e-4) n++; for (let i = B.spine; i <= B.chest; i++) if (this.len[i] > 1e-4) turn(p, i, B.handR, _q.setFromAxisAngle(axis, angle / n), _a.fromArray(P, i * 3)); turn(p, B.neck, B.head, _q.setFromAxisAngle(axis, -(this.compact && (box || tip) ? 1.6 : 0.6) * angle), _a.fromArray(P, B.neck * 3))
  }
  /** The last part of a high reach comes through the spine as the feet
   * finish a turn. Keep the gaze level through that extra rotation. */
  private lastReach(p: BodyPose, overhead: boolean, dt: number) {
    const pivot = _d.fromArray(p.P, B.spine * 3), target = _x.set(0, 0, 0)
    if (overhead) for (const h of this.hands) if (h.share > 0 && h.at.y > this.shoulder.y) {
      const shoulder = _c.fromArray(p.P, h.first * 3), arm = this.len[h.first + 1] + this.len[h.first + 2]
      const angle = raise(pivot, shoulder, h.at, 0.95 * arm, 0.52)
      if (angle > 0) target.copy(_axis).multiplyScalar(angle * h.lead)
    }
    const v = this.adjust, rate = target.lengthSq() > v.lengthSq() ? 58 : 22
    v.lerp(target, 1 - Math.exp(-rate * dt))
    const angle = v.length()
    if (angle < 1e-4) return
    _q.setFromAxisAngle(_axis.copy(v).divideScalar(angle), angle)
    turn(p, B.spine, B.handR, _q, pivot)
    turn(p, B.head, B.head, _q.invert(), _hip.fromArray(p.P, 3 * B.head))
  }
  /** How far a free hand moves relative to the hips, in a frame fixed
   * in the world. Ease into the limit, including when a grip lets go. */
  private sweep(h: Hand, p: BodyPose, to: Vector3, most: number) {
    const was = _f.copy(h.wrist).sub(this.previousHip).applyQuaternion(this.handBack).add(_u.fromArray(p.P))
    const free = 0.65 * most, distance = to.distanceTo(was)
    if (distance <= free) return false
    const room = most - free, by = most - room * Math.exp((free - distance) / room)
    to.lerp(was, 1 - by / distance)
    return true
  }
  /** An arm high over the head can sweep an entire semicircle into a roll.
   * Fold at the elbow to take the shorter path, retaining the bend of the wrist. */
  private swingArm(h: Hand, p: BodyPose, W: Vector3, most: number) {
    const { P, G } = p, i = h.first, goal = _ankle.copy(W)
    let avoid = false
    if (this.armRoom < 0.61) {
      const n = this.keepOff, point = _a.fromArray(P, i * 3 + 3)
      const need = 2.42 * (this.body.palm ?? 0.07) - this.armRoom - goal.dot(n)
      if (need > 0) goal.addScaledVector(n, need)
      avoid = need > 0 || this.armRoom + point.dot(n) < 1.2 * (this.body.elbow ?? 0.07)
    }
    const moving = this.sweep(h, p, goal, most) || avoid
    if (!moving && !h.folding) return
    const S = _hip.fromArray(P, i * 3)
    const line = _line.copy(W).sub(S).normalize(), pole = _side.fromArray(P, i * 3 + 3).sub(S)
    const back = _a.set(0, 0, -1).applyQuaternion(_q.fromArray(G, i * 4))
    pole.addScaledVector(back, 0.02 * (this.len[i + 1] + this.len[i + 2]))
    pole.addScaledVector(line, -line.dot(pole))
    _t.fromArray(G, i * 4 + 4).invert().multiply(_hand.fromArray(G, i * 4 + 8))
    h.folding = true
    this.fold(i, S, goal, line, pole, pole, 0, 0, h)
    h.folding = moving || Math.abs(_round) > 0.002
    this.set(p, i)
    _hand.fromArray(G, i * 4 + 4).multiply(_t).toArray(G, i * 4 + 8)
    W.fromArray(P, i * 3 + 6)
  }
  /** Collarbone, arm, wrist: first the way there on an arc clear of the chest, then exactly on its place. */
  private grasp(h: Hand, p: BodyPose, dt: number, sweep: number) {
    const { G, P } = p, i = h.first, known = h.age >= 0, g = h.lost ? null : h.grip, W = _wrist.fromArray(P, i * 3 + 6); if (h.age > 0) h.pace.copy(W).sub(h.asked).divideScalar(dt); h.asked.copy(W)
    // Another hold, or none: from there on what it is off the pose dies away, in place and turn.
    if (h.had !== g && h.kept && g) { h.had = g; h.kept = false } else if (h.had !== g) { h.had = g; h.arc = 0; h.anew = true; h.reached = 0; if (h.age >= 0) { h.rest.x.copy(h.wrist).sub(W); h.turn.copy(h.drawn).multiply(_q.fromArray(G, i * 4 + 8).invert()); h.round = h.swung; h.age = 0; h.half = 0.4 * Math.max(g ? 0.12 : h.home, 0.3 * h.rest.x.length() / this.k) } }
    else if (h.age === 1) h.rest.v.copy(h.speed).sub(h.pace).clampLength(0, 8); if (h.age > 0) { const { half } = h, e = Math.exp(-0.69 * dt / half); h.rest.fade(dt, half); h.turn.slerp(_q.identity(), 1 - e); h.round *= e } h.age = Math.max(1, h.age + 1)
    const free = !g || h.share <= 0
    const lead = this.leads[h.side > 0 ? 0 : 1]
    if (free && h.rest.x.lengthSq() < 1e-7 && h.shrug.lengthSq() < 1e-7 && !lead.lengthSq()) {
      // A hand still unwinding from a grip already has a path back to the pose.
      if (!h.grip && sweep && known) this.swingArm(h, p, W, sweep)
      else h.folding = false
      if (!h.folding) h.bend.set(0, 0, 0)
      h.wrist.copy(W); h.speed.copy(h.pace); h.drawn.fromArray(G, i * 4 + 8)
      h.held = false; h.lack = h.swung = 0
      return
    }
    h.folding = false
    const from = _from.copy(W).add(h.rest.x).add(lead), to = _ankle.copy(from), S = _hip.fromArray(P, i * 3), L = this.len[i + 1] + this.len[i + 2], pole = this.elbow(p, h), k = free ? 0 : h.share
    _hand.copy(h.turn).multiply(_q.fromArray(G, i * 4 + 8)); if (this.len[i - 1] > 1e-4) this.collar(p, h, _x.copy(from).lerp(h.goal, h.lead), L + (h.gives - h.more) * h.lead, h.lead, dt)
    const line = _line.copy(W).sub(S).normalize(), side = _side.fromArray(P, i * 3 + 3).sub(S).addScaledVector(_a.set(0, 0, -1).applyQuaternion(_q.fromArray(G, i * 4)), 0.02 * L); line.copy(_x.fromArray(P, i * 3 + 6).sub(S.fromArray(P, i * 3))).normalize(); side.addScaledVector(line, -side.dot(line))
    if (!free) {
      this.settle(h, g!.palm, S, pole, dt); to.copy(_wristTo)
      // Settling the palm changed how far the wrist has to go. Give the last few centimetres at the collarbone.
      if (g!.lift && this.len[i - 1] > 1e-5) {
        const J = _x.fromArray(P, 3 * i - 3), move = raise(J, _e.copy(S), to, 0.997 * L, 0.33)
        if (move > 0) {
          _q.setFromAxisAngle(_axis, move * k); turn(p, i - 1, i + 2, _q, J)
          line.applyQuaternion(_q); side.applyQuaternion(_q); S.fromArray(P, 3 * i)
        }
      }
      if (k < 1) {
        const arc = 4 * k * (1 - k), lip = g!.palm === 'flat' && g!.kind === 'line' && h.face.y > 0.7
        // Get the palm out ahead of the shoulder on a short scramble.
        // A short arm has further to travel relative to its length.
        // Start the reach earlier so the last frame need not catch up.
        const stretch = this.compact && g!.palm === 'flat' && !g!.lift
        to.lerpVectors(from, to, k + (lip ? 0.1 : stretch ? 0.15 : 0) * arc); this.around(p, h, to, arc)
        if (known) {
          // The underlying stroke can change during a reach. Take at least the
          // remaining share on each frame so the hand still arrives on the beat.
          const old = _x.copy(h.wrist).sub(this.previousHip).add(_u.fromArray(P))
          const d = _a.copy(to).sub(old), len = d.length()
          const scale = g!.kind === 'line' ? Math.max(0.8, this.k) : stretch ? 0.73 : this.k
          const by = Math.max((lip ? 18 : 13) * dt * scale, len * dt / Math.max(dt, h.way - h.t + dt))
          if (len > by) to.copy(old).addScaledVector(d, by / len)
        }
        // Sweep up over a ledge unless the palm is already coming from above.
        if (lip) to.y += 0.13 * this.k * arc * smooth(0, 0.2, h.at.y - from.y)
      }
    }
    if ((free || k < 1) && this.armRoom < 0.61) {
      const distance = this.armRoom + to.dot(this.keepOff)
      const margin = this.compact ? 0.17 * this.shoulder.y : (this.body.palm ?? 0.07) * 2.42
      const need = Math.max(0, margin - distance) * (free ? 1 : 1 - smooth(0.56, 0.985, k))
      to.addScaledVector(this.keepOff, need)
    }
    if (known && sweep && (free && !h.grip || this.armRoom < 0.61 && k < 0.85)) this.sweep(h, p, to, sweep)
    const lack = this.fold(i, S, to, line, side, pole, k, h.round, h); h.swung = wrapAngle(_round); this.set(p, i)
    // Share the turn between the forearm and wrist. On a short arm a
    // handle turning under the palm needs a little more at the forearm.
    const share = this.compact && g?.palm === 'bar' && g.kind === 'point' ? 0.55 : 0.5
    // Start each part of the turn from the palm as drawn, even as the underlying clip changes.
    const reached = smooth(0, 0.9, k), hand = free ? _hand : reached >= 1 ? _s : _hand.copy(h.drawn).slerp(_s, clamp((reached - h.reached) / Math.max(1e-5, 1 - h.reached)))
    h.reached = reached
    const f = _f.copy(_end).sub(_mid).normalize(), fore = _q.fromArray(G, i * 4 + 4), rel = _r.copy(hand).multiply(_t.copy(fore).invert()), twist = 2 * Math.atan2(rel.x * f.x + rel.y * f.y + rel.z * f.z, rel.w), inner = _x.copy(S).sub(_mid), thumb = _d.copy(AHEAD).applyQuaternion(fore), has = Math.atan2(_e.crossVectors(inner.addScaledVector(f, -inner.dot(f)), thumb).dot(f), inner.dot(thumb))
    fore.premultiply(_r.setFromAxisAngle(f, (share * wrapAngle(twist + has) - has) * (free ? clamp(h.rest.x.length() * 20) : k))).toArray(G, i * 4 + 4); hand.toArray(G, i * 4 + 8)
    W.fromArray(P, i * 3 + 6); h.speed.copy(W).sub(h.wrist).divideScalar(dt); h.wrist.copy(W); h.drawn.copy(hand); const nearer = lack * this.s < h.lack - 0.1 * dt; h.lack = lack * this.s
    // What it only just misses it still stretches for; from what is far off it lets go at once.
    h.more = free ? 0 : k > 0.85 ? clamp(h.more + (lack - 0.004) * 20 * dt, 0, 0.16) : h.more
    h.short = free || k < 1 || h.lack < 0.015 ? 0 : nearer ? h.short :
      h.short + dt * (1 + 20 * Math.max(0, h.lack / this.k - (this.slow ? 0.4 : 0.13)))
    // A jump can begin the reach before the catch lifts the rest of the body.
    const catching = g?.palm === 'hook' && g.kind === 'line' && h.t <= h.way + 0.145
    if (!catching && h.short > (this.slow ? 1 : 0.2)) { h.lost = true; h.short = 0 }
    h.held = !free && k >= 1 && Math.abs(h.lack) < 0.015
    if (!free && k >= 1) this.seen.short = Math.max(this.seen.short, h.lack)
  }
  /** The collarbone goes with an arm that does not reach a place: up to 20 degrees. */
  private collar(p: BodyPose, h: Hand, to: Vector3, long: number, share: number, dt: number) {
    const i = h.first, J = _w.fromArray(p.P, i * 3 - 3), up = share && raise(J, _u.fromArray(p.P, i * 3), to, 0.965 * long, 0.35); h.shrug.lerp(up ? _v.copy(_axis).multiplyScalar(up * share) : _v.set(0, 0, 0), 1 - Math.exp(-20 * dt))
    const a = h.shrug.length(); if (a > 1e-4) turn(p, i - 1, i + 2, _q.setFromAxisAngle(_d.copy(h.shrug).divideScalar(a), a), J)
  }
  /** Where an elbow goes when its hand is there, in the model: out when the arm is up, down and out when it is ahead, back when it hangs. */
  private elbow(p: BodyPose, h: Hand) {
    const d = _a.copy(h.at).sub(_b.fromArray(p.P, h.first * 3)).normalize().applyQuaternion(_r.fromArray(p.G, B.chest * 4).invert()), up = Math.max(0, d.y), low = Math.max(0, -d.y)
    const press = h.grip?.kind === 'line' && h.face.y < 0.3 && h.grip.palm === 'hook' ? smooth(0.05, 0.36, (p.P[h.first * 3 + 1] - h.at.y) / this.k) : 0
    return _pole.set(h.side * (0.5 + (h.grip?.lift?.kind === 'box' ? 0.87 : 0.55) * up - 0.8 * press), -0.9 * (1 - up), -0.3 - 0.65 * low * low).applyQuaternion(_r.invert())
  }
  private press(h: Hand, shoulder: number) { return 1 - 0.95 * smooth(0.05, 0.34, (shoulder - h.at.y) / this.k) }
  /** Keeps a wrist on its way clear of the chest. */
  private around(p: BodyPose, h: Hand, v: Vector3, share: number) {
    const a = _a.fromArray(p.P, 0), b = _b.fromArray(p.P, B.neck * 3).sub(a), t = clamp(_c.copy(v).sub(a).dot(b) / b.lengthSq()), d = _c.copy(v).sub(a.addScaledVector(b, t)), r = d.length(), least = 0.3 * this.leg / 0.876; if (r >= least) return
    d.z += 0.6 * least; v.addScaledVector(d.normalize(), (least - r) * share)
  }
  /**
   * A hand finds by itself how it lies most at ease: it may turn on its place (about a bar, or flat on a wall), tip up on its fingers, and swing its elbow. From picture to
   * picture it goes a little towards less strain, so it never jumps. Whatever it finds, the wrist follows from it, so the place is met exactly. Leaves the turn of the hand
   * in _s, the wrist in _wristTo and the way of the elbow in pole.
   */
  private settle(h: Hand, palm: Grip['palm'], S: Vector3, pole: Vector3, dt: number) {
    const n = h.face, { side, ease } = h, round = palm === 'bar' || palm === 'hook'; _pole0.copy(pole)
    // Two ways in which the fingers may point, and all between: up and across. Round a bar the thumb goes along it, inwards, up or ahead.
    // Once the thumb has a side of the bar it keeps it, including on the way round a corner.
    if (round) {
      // On a lip both palms face into the wall. At a corner the leading
      // hand already takes the next face while the chest still faces the old.
      const T = _t0.copy(h.along), edge = palm === 'hook' && h.grip!.kind === 'line' && Math.abs(n.y) < 0.5
      if ((edge ? side * (T.x * n.z - T.z * n.x) : h.anew ? T.y * 1.2 - T.x * side + T.z * 0.3 : T.dot(h.thumb)) < 0) T.negate()
      h.thumb.copy(T); _f1.copy(n).negate().addScaledVector(T, n.dot(T)).normalize(); _f0.crossVectors(T, _f1).normalize()
      if ((h.anew ? _f0.y + 0.2 * _f0.z : _f0.dot(h.up)) < 0) _f0.negate()
      h.up.copy(_f0)
    } else {
      // The shoulder passes directly over a planted palm on a low ledge.
      // Keep the fingers pointing the way they did on approach.
      const lip = palm === 'flat' && (h.grip!.kind === 'line' || h.grip!.kind === 'point' && !h.grip!.lift) && n.y > 0.7
      if (lip && !h.anew) _f0.copy(h.up)
      else _f0.copy(h.at).sub(S).setY(0).multiplyScalar(0.8).add(UP)
      // Reaching under a load, the fingers go forward under it.
      if (palm === 'flat' && h.grip!.kind === 'point' && n.y < -0.48) _f0.addScaledVector(h.grip!.lift ? this.forward : AHEAD, 0.6 * smooth(0.48, 0.85, -n.y))
      if (h.grip!.lift?.kind === 'one') _f0.lerp(_a.copy(this.forward).multiplyScalar(-n.y).setY(n.dot(this.forward)), 1 - smooth(0.35, 0.83, h.at.y * this.s))
      if (h.grip!.lift?.kind === 'box') _f0.copy(this.forward).setY(-0.25)
      _f0.addScaledVector(n, -_f0.dot(n))
      if (_f0.lengthSq() < 1e-5) _f0.crossVectors(n, Math.abs(n.x) > 0.72 ? AHEAD : _a.set(-1, 0, 0))
      _f0.normalize(); if (lip) h.up.copy(_f0)
      _f1.crossVectors(_f0, n).multiplyScalar(side)
    }
    if (palm === 'clip') { _s.copy(_hand); h.felt.copy(h.palm); _wristTo.copy(h.at).sub(_c.copy(h.felt).applyQuaternion(_s)); return }
    // A small body passes over a ledge in just a few frames. Change from
    // hanging to pressing quickly enough that the wrist can follow the elbow.
    const short = this.k < 0.77 && h.grip!.kind === 'line' && (palm === 'hook' && Math.abs(n.y) < 0.5 || palm === 'flat' && n.y > 0.7)
    const tool = h.grip!.kind === 'point' && !h.grip!.lift && (palm === 'bar' || palm === 'flat' || palm === 'clasp')
    const overhead = palm === 'bar' && h.grip!.kind === 'line' && n.y < -0.7
    const rate = h.grip!.lift ? 20 : tool ? 17 : short || overhead ? 18 : 6
    // For a flat palm behind the shoulder, let the elbow find its side
    // before locking the wrist to the target.
    const tight = short || tool && (palm !== 'flat' || h.at.z > S.z - 0.08 * this.k)
    if (h.grip!.lift) {
      // At the top of a ball or under a box the natural direction of
      // the fingers can reverse. Transport the old tangent over the
      // surface and let the fingers turn in it as the palm rolls.
      const old = _e.copy(h.up).addScaledVector(n, -h.up.dot(n))
      if (!h.anew && old.lengthSq() > 0.001) {
        old.normalize()
        const delta = Math.atan2(_v.crossVectors(old, _f0).dot(n), old.dot(_f0)), by = 12 * dt
        if (Math.abs(delta) > by) {
          _f0.copy(old).applyAxisAngle(n, Math.sign(delta) * by)
          _f1.crossVectors(_f0, n).multiplyScalar(side)
        }
      }
      h.up.copy(_f0)
    }
    const first = h.anew, plane = h.grip!.kind === 'plane' && !(h.grip as Rungs).every, most = first ? 0.35 : (h.share < 1 || h.track.done < 1 ? 18 : rate + 14 * clamp(h.lack / 0.03)) * dt, hook = palm === 'hook', flat = !round && palm !== 'fist'; h.anew = false; let was = Infinity
    // A hand trailing on a wall may settle on one spot. The point already
    // includes the last slide along the plane, so do not add it twice.
    if (!plane) ease[3] = ease[4] = 0
    // On the way there his shoulder counts from where it will be: as near as his arm is long. The closer the hand is the more it counts from where it is.
    const from = _x.copy(S); if (h.share < 1) { from.sub(h.at); from.multiplyScalar(lerp(Math.min(1, (0.97 * (this.len[h.first + 1] + this.len[h.first + 2]) + Math.abs(h.palm.x)) / (from.length() || 1)), 1, h.share * h.share)).add(h.at) }
    // Taking hold it looks round first how it could lie at all.
    if (first) { let spin = 0, tip = 0, swing = 0; ease.fill(0); for (let i = -3; i <= 3; i++) for (let j = 0; j < (flat ? 2 : 1); j++) for (let k = -1; k <= 1; k++) { ease[0] = hook ? Math.abs(i) * 0.5 : palm === 'fist' ? 0 : 0.7 * i; ease[1] = 0.6 * j; ease[2] = 0.8 * k; const x = this.strain(h, palm, from, tight); if (x < was) { was = x; spin = ease[0]; tip = ease[1]; swing = ease[2] } } ease[0] = spin; ease[1] = tip; ease[2] = swing } was = this.strain(h, palm, from, tight)
    // Then each of them goes to where it has least of it, as the slope to both sides and its bend tell: so it gets there without a tremble.
    // Near the shoulder or transferring weight on a ledge the elbow and
    // wrist need to follow each other within the same picture.
    const turning = tool || h.grip!.kind === 'line' && (hook || palm === 'flat' && n.y > 0.7) ||
      palm === 'flat' && h.grip!.kind === 'point' && (n.y < -0.4 || S.distanceToSquared(h.at) < (0.33 * this.k) ** 2)
    // As the shoulder rises above a hanging grip, roll the palm forward
    // into a press. Keep the fingers from folding back towards the forearm.
    const pressure = hook && h.grip!.kind === 'line' && Math.abs(n.y) < 0.5 ? 1.62 * smooth(0.04, 0.44, (S.y - h.at.y) / this.k) : -0.2
    const passes = first ? 8 : plane ? Math.max(1, Math.ceil(60 * dt - 1e-6)) : !turning ? 1 : tight || h.grip!.lift ? 3 : 2
    const each = plane && !first ? most / passes : most
    for (let r = passes; r > 0; r--) {
      for (let j = 0; j < 5; j++) {
        _step[j] = 0
        if (j === 1 && round || palm === 'fist' && j < 2 || j > 2 && !plane) continue
        const d = j > 2 ? 0.005 : 0.02, x = ease[j]
        ease[j] = x + d; const a = this.strain(h, palm, from, tight)
        ease[j] = x - d; const b = this.strain(h, palm, from, tight)
        ease[j] = x
        const far = j > 2 ? 0.25 * each : each, gain = plane && !first ? 0.13 : 0.3
        _step[j] = clamp(gain * (b - a) / d / Math.max((a + b - 2 * was) / (d * d), j > 2 ? 24 : 0.7), -far, far)
      }
      for (let j = 0; j < 5; j++) {
        const x = ease[j]
        ease[j] = !j && palm === 'bar' ? wrapAngle(x + _step[0]) :
          clamp(x + _step[j], hook && !j ? pressure : LEAST[j], hook && !j ? 2.5 : MOST[j])
        if (plane) _step[j] = ease[j] - x
      }
      // A wall also gives two directions of travel. Trying them both
      // with a change of angle can overshoot and rock the wrist on
      // alternate frames. Try half, a quarter, then stay put.
      let next = this.strain(h, palm, from, tight)
      if (plane) for (let n = 0; n < 3 && next > was + 1e-8; n++) {
        for (let j = 0; j < 5; j++) {
          if (n < 2) _step[j] *= 0.5
          ease[j] -= _step[j]
        }
        next = this.strain(h, palm, from, tight)
      }
      was = next
    }
    if (plane) h.at.addScaledVector(h.along, ease[3]).addScaledVector(UP, ease[4])
    // From how it is at rest, fingers out and palm down, to that.
    _m.makeBasis(_fingers, _inner, _d.crossVectors(_fingers, _inner)); _s.setFromRotationMatrix(_m); _m.makeBasis(_e.set(side, 0, 0), _u.set(0, -1, 0), _d.set(0, 0, -side)); _s.multiply(_r.setFromRotationMatrix(_m).invert()); if (palm === 'loose') { _s.slerp(_hand, 0.5); _wristTo.copy(h.at).sub(_c.copy(h.felt).applyQuaternion(_s)) } pole.copy(_elbowTo)
  }
  /** How ill at ease an arm is that lies in that way, by its wrist first of all. Leaves fingers, palm, wrist and elbow of it. */
  private strain(h: Hand, palm: Grip['palm'], S: Vector3, short: boolean) {
    // A hand supporting his weight on a lip stays flat, with the wrist above the ledge.
    const [spin, raised, swing, ahead, up] = h.ease, n = h.face, braces = palm === 'flat' && h.grip!.kind === 'line' && n.y > 0.7
    const lift = h.grip!.lift, limit = braces ? 0.11 : lift?.kind === 'one' ? 0.47 - 0.22 * smooth(0.2, 0.8, h.at.y * this.s) : lift ? 0.24 : Infinity
    const tip = Math.min(raised, h.onWall ? 0.25 : limit), c = Math.cos(spin), s = Math.sin(spin), F = _fingers.copy(_f0).multiplyScalar(c).addScaledVector(_f1, s), N = _inner, i = h.first, l1 = this.len[i + 1], l2 = this.len[i + 2]; let x = Math.abs(h.palm.x), y = -h.palm.y, cost = 0
    // Hanging by the fingers becomes a push on the heel of the hand.
    // Once it bears his weight the fingers cannot turn down through the top.
    if (palm === 'bar' || palm === 'hook') {
      N.crossVectors(F, _t0).multiplyScalar(h.side)
      if (palm === 'hook') {
        const press = h.grip!.kind === 'line' ? smooth(0.11, 0.44, (S.y - h.at.y) / this.k) : 0
        x *= lerp(1.45, 0.9, clamp(spin / 1.5)) * (1 - 0.9 * press)
        y = lerp(y, 0.058 * this.k, press); cost += lerp(1.4, 8, smooth(0.33, 0.7, this.k)) * press * Math.max(0, spin - 1.53) ** 2
      } else cost += 0.05 * spin * spin
    } else if (palm === 'fist') { F.copy(n).negate(); N.copy(UP).negate().addScaledVector(F, F.y); if (N.lengthSq() < 1e-5) N.copy(AHEAD).addScaledVector(F, -F.z); N.normalize(); x *= 1.1; y = 0 }
    else {
      const k = clamp(tip / 0.4); N.copy(n).negate(); _v.copy(F); F.multiplyScalar(Math.cos(tip)).addScaledVector(N, Math.sin(tip)); N.multiplyScalar(Math.cos(tip)).addScaledVector(_v, -Math.sin(tip)); x *= 0.95 + 0.9 * k
      if (braces) {
        x *= this.press(h, S.y)
        y = Math.max(0.064 * this.k, 0.95 * y)
      } else if (lift?.kind === 'one') {
        y = this.compact ? 0.24 * l2 : lerp(0.014, 0.028, smooth(0.18, 0.54, h.at.y * this.s)) * this.k
      } else if (lift) {
        if (this.compact) x += 0.075 * l2
        y = this.compact ? 0.18 * l2 : 0.041 * this.k
      } else y *= 0.5 - 0.3 * k
      cost += 0.08 * spin * spin + 0.8 * (tip - (palm === 'brush' ? BRUSH : 0)) ** 2
    }
    if (h.onWall && this.body.glove) {
      // Project the measured glove onto the plane normal. Keep the
      // chosen position along the wall while the point of contact moves.
      const u = Math.sin(tip), v = Math.cos(tip)
      const needed = this.body.glove(i + 2, u * h.side, -v) - u * x - v * y + (this.compact ? 0.008 : -0.003)
      x += u * needed; y += v * needed
    }
    h.felt.set(x * h.side, -y, 0); const W = _wristTo.copy(h.at).addScaledVector(h.along, ahead).addScaledVector(UP, up).addScaledVector(F, -x).addScaledVector(N, -y), d = _v.copy(W).sub(S), far = d.length() || 1e-6, D = clamp(far, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); d.divideScalar(far)
    const p = _elbowTo.copy(_pole0).addScaledVector(d, -_pole0.dot(d)).normalize().applyAxisAngle(d, swing), cos = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sin = Math.sqrt(1 - cos * cos)
    // Judge the wrist against an elbow that can actually get there on this frame.
    // Use the same limit as fold(), especially while turning with an overhead load.
    if ((lift || short) && h.bend.lengthSq() > 0.1 && h.share >= 1) {
      const former = _h.copy(h.bend).applyQuaternion(_t.setFromUnitVectors(h.reaching, d))
      const by = Math.atan2(_a.crossVectors(former, p).dot(d), former.dot(p))
      if (Math.abs(by) > this.elbowTurn) p.copy(former).applyAxisAngle(d, Math.sign(by) * this.elbowTurn)
    }
    // The forearm goes from the elbow to the wrist. At ease the thumb is on the inside of the elbow; from there a forearm turns by a quarter to either side, not more.
    const a = (D - cos * l1) / l2, b = sin * l1 / l2, f = _e.copy(d).multiplyScalar(a).addScaledVector(p, -b), inner = _u.copy(d).multiplyScalar(-b).addScaledVector(p, -a), T = _d.crossVectors(N, F).multiplyScalar(h.side), along = F.dot(f), turned = Math.acos(clamp(T.dot(inner) - T.dot(f) * F.dot(inner) / Math.max(0.05, 1 + along), -1, 1)), twist = Math.max(0, turned - 1)
    const bend = Math.acos(clamp(along, -1, 1)), over = Math.max(0, bend - 1.05), much = Math.max(0, bend - 1.3), lack = Math.max(0, far - 0.99 * (l1 + l2)) / (l1 + l2)
    // A plate close to the chest can put the wrist inside the arm's
    // minimum reach. Turn the palm before the elbow folds that far.
    if (palm === 'flat' && !lift && h.grip!.kind === 'point') {
      const low = Math.max(Math.abs(l1 - l2) + 0.021, (l1 + l2) * 0.4)
      const crowd = Math.max(0, (low - far) / (l1 + l2))
      cost += 45 * crowd * crowd
    }
    // An elbow does not go into what his palm lies on.
    if (palm === 'flat' || palm === 'brush') {
      const margin = palm === 'brush' ? 1.1 * (this.body.elbow ?? 0.07) / l1 : 0.22
      const in_ = Math.max(0, margin - ((S.x + (d.x * cos + p.x * sin) * l1 - h.at.x) * n.x + (S.y + (d.y * cos + p.y * sin) * l1 - h.at.y) * n.y + (S.z + (d.z * cos + p.z * sin) * l1 - h.at.z) * n.z) / l1)
      cost += 6 * in_ * in_
    }
    return cost + 12 * (ahead * ahead + up * up) + 0.35 * swing * swing + 1.5 * over * over + (lift ? 14 : short ? 24 : 6) * much * much + TWIST * twist * twist + 200 * lack * lack
  }
}
let _round = 0
const TWIST = 1, /** How far a hand is tipped up of which only the fingers touch, in radians. */ BRUSH = 0.32
const LEAST = [-2.4, 0, -1.2, -0.25, -0.25], MOST = [2.4, 1, 1.2, 0.25, 0.25], _step = [0, 0, 0, 0, 0]
/** Turns the bones from a to b, a limb with all that hangs on it, about a place. */
export function turn({ G, P }: BodyPose, a: number, b: number, q: Quaternion, at: Vector3) {
  // On plain numbers: this runs for every bone, several times in a frame.
  const { x, y, z, w } = q, X = at.x, Y = at.y, Z = at.z
  for (let i = a; i <= b; i++) {
    const p = i * 3, g = i * 4, u = P[p] - X, v = P[p + 1] - Y, t = P[p + 2] - Z, k = 2 * (y * t - z * v), l = 2 * (z * u - x * t), m = 2 * (x * v - y * u), A = G[g], B = G[g + 1], C = G[g + 2], D = G[g + 3]
    P[p] = X + u + w * k + y * m - z * l; P[p + 1] = Y + v + w * l + z * k - x * m; P[p + 2] = Z + t + w * m + x * l - y * k; G[g] = w * A + x * D + y * C - z * B; G[g + 1] = w * B - x * C + y * D + z * A; G[g + 2] = w * C + x * B - y * A + z * D; G[g + 3] = w * D - x * A - y * B - z * C
  }
}
const _left = new Vector3(), _over = new Vector3(), _me = new Vector2(), _all = new Quaternion(), _mid = new Vector3(), _end = new Vector3(), _f0 = new Vector3(), _f1 = new Vector3(), _t0 = new Vector3(), _v = new Vector3(), _fingers = new Vector3(), _inner = new Vector3(), _wristTo = new Vector3(), _elbowTo = new Vector3(), _pole0 = new Vector3(), _wrist = new Vector3(), _from = new Vector3(), _line = new Vector3(), _pole = new Vector3(), _out = new Vector3(), _hand = new Quaternion()
