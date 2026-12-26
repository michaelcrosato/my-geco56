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
import type { Cue, Hold } from './cue'
import { stepsAt } from './drive'
import { GAITS } from './gaits'
import { knobDrawn } from './grips'
import type { Care } from './halves'
import type { Grip, LimbName, Rungs, V3 } from './move'
import type { BodyPose } from './pose'

/** Bones by their number in every table and pose. All that hangs on a bone stands behind it in a row. */
export const B = { hips: 0, spine: 1, middle: 2, chest: 3, neck: 4, head: 5, shoulderL: 6, armL: 7, handL: 9, shoulderR: 10, armR: 11, handR: 13, thighL: 14, footL: 16, toeL: 17, thighR: 18, footR: 20, toeR: 21 } as const
/** What never changes in a body: each joint from the one it hangs on, and the place of the hips, at rest: upright, arms out to the sides, palms down. */
export interface Measures { readonly off: ArrayLike<number>; readonly hip: V3 }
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
export const gripDrawn = (g: Grip, to: Vector3) => out(g, drawn(g), to.set(g.at.x, g.at.y, g.at.z), true)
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
class Track { readonly on = new Vector2(NaN); readonly to = new Vector2(); done = 1; lasts = 0.1; readonly me = new Vector2(); readonly speed = new Vector2(); clear() { this.on.x = NaN; this.done = 1; this.speed.set(0, 0) } }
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
/** Radians between two pictures that are no turning any more: he looks the other way at once. */ const ABOUT = 0.9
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
  /** How far the collarbone has come along, as axis times radians. */ readonly shrug = new Vector3(); /** How far round the elbow was drawn. */ swung = 0
  /** What it held on the last frame, and how it was turned. */ had: Grip | null = null; readonly drawn = new Quaternion(); /** What of it is on the place, from the wrist and at rest. */ readonly felt = new Vector3(); /** What it found most at ease: turned on its place, tipped up on its fingers, elbow swung aside, in radians; and on a wall that he goes along metres ahead and up. */ readonly ease = [0, 0, 0, 0, 0]; /** Which way the thing faces, in the model, and which way round it counted as up on the last frame: he may go all the way round it. */ readonly face = new Vector3(); readonly up = new Vector3()
  /** It has just set out for this place. */ anew = false; /** Metres it lacks to its place, and seconds since it does. Too long: it has let go until it can reach again. */ lack = 0; short = 0; lost = false
  constructor(name: LimbName, readonly first: number, readonly side: 1 | -1, /** Middle of a closed hand from the wrist, at rest. */ readonly palm: Vector3) { super(name) }
  /** The model has turned under it at once, by an angle to the left: in the world the hand is where it was. */
  turned(by: Quaternion, back: Quaternion) { for (const v of [this.wrist, this.asked, this.speed, this.pace, this.rest.x, this.rest.v, this.shrug]) v.applyQuaternion(by); this.drawn.premultiply(by); this.turn.premultiply(by).multiply(back) }
  /** While he stands: chest and knees are slower than a hand, so they go to where its place will be when they are there. */
  soon(on: boolean, dt: number) { const { goal, goes, went } = this; if (on && this.t > 1.5 * dt) goes.lerp(went.subVectors(goal, went).divideScalar(dt).clampLength(0, 3), 1 - Math.exp(-40 * dt)); else goes.set(0, 0, 0); went.copy(goal); goal.addScaledVector(goes, 0.05) }
  clear() { this.held = this.lost = false; this.had = null; this.age = -1; this.share = this.lack = this.short = 0; this.round = this.swung = this.more = 0; this.ease.fill(0); this.rest.clear(); this.turn.identity(); this.shrug.set(0, 0, 0) }
}
/** How much a limb is in the air on its way to its next hold, 0..1. */
const airy = (t: Track) => t.done < 1 ? 4 * t.done * (1 - t.done) : 0
/** To the nearest rung, or the nearest hold of a wall. */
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
const _way = grip(), _axis = new Vector3(), _hip = new Vector3(), _ankle = new Vector3(), _ball = new Vector3(), _side = new Vector3(), _u = new Vector3(), _w = new Vector3(), _x = new Vector3(), _y = new Vector3(), _t = new Quaternion(), _s = new Quaternion()

export class Limbs {
  readonly all: Record<LimbName, Limb>
  /** What the last frame came to, in metres: how far a foot that is down has slid, how deep a sole is under the ground, what a hand lacks to its hold. */ readonly seen = { slip: 0, under: 0, short: 0 }
  private readonly feet: readonly [Foot, Foot]; private readonly hands: readonly [Hand, Hand]; /** Turn of the chest towards what hands hold, as axis times radians. */ private readonly help = new Vector3()
  /** The model in the world, and back; its place, turn, heading and size there; and the size of its legs against the flagship's. */
  private readonly m = new Matrix4(); private readonly undo = new Matrix4(); private readonly at = new Vector3(); private readonly turn = new Quaternion(); private yaw = 0; private s = 1; private k = 1
  /** Where in his round he is drawn, rounds a second, and the share of it that a foot is down. */ private phase = 0; private pace = 0; private stand = 1; /** The same for both feet, and what the left one stands longer if he limps. */ private both = 1; private lame = 0
  /** How fast he goes by the rules. */ private vel: V3 = xyz()
  /** Metres a second he goes up by the slope he is on; and on steps, metres that he goes up beyond that for each one ahead. */ private hill = 0; private steep = 0; /** Metres that his feet come down further on for that. */ private ahead = 0
  /** How high he stood on the last two steps, and metres that he is drawn lower than that for a while: rules smooth the edges of steps, and on stairs and uphill at a sprint that lags behind. The hips make up for it. */ private stood = 0; private stands = 0; private sunk = 0; private sinks = 0; /** Where he is drawn, but as high as the ground is there. */ private readonly root = new Vector3()
  private tick = -1; private last = 0; /** Nothing is remembered. */ private blank = true
  /** Every few centimetres of the way behind him: metres gone by then, and how high the ground was, as it is and as a line through steps, seen from what carries him. */ private readonly way = new Float64Array(96); private marks = 0; private gone = 0; private carrier: Cue['floor']['host']; private readonly was = new Vector3()
  /** He stands or walks: then his knees may bend for what his hands do, and those try longer. */ private slow = true
  /** Metres the hips are lowered, and how far they go along with hands, in the model. */ private low = 0; private readonly sway = new Vector3(); /** How far his weight has gone over, and how far round his chest is, while he hangs or climbs. */ private readonly shifts = new Vector3(); private readonly turns = new Vector3(); /** Metres that his hips are closer to what he climbs, because his legs are short. */ private near = 0
  /** Where the feet of the pose come down ahead of him, if it says so. */ private falls: readonly [number, number] | undefined
  /** Else learned from the last footfall, in the model: how far aside the ball comes down, and how far ahead of half the way that a foot stands. */ private wide: number; private fore: number
  /** Lengths of the bones, and of a leg; left shoulder and hip at rest. */
  private readonly len: Float32Array; private readonly shoulder: Vector3; private readonly hip: Vector3; private readonly leg: number
  /** palms: the middle of each closed hand from its wrist, at rest (palmsOf). Without it they are guessed from the forearm, which is up to 6 cm out. */
  constructor(private readonly body: Measures, private readonly below: Below, palms?: readonly [V3, V3]) {
    const { off, hip } = body
    this.len = Float32Array.from({ length: 22 }, (_, i) => i ? Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]) : 0); this.leg = this.len[B.footL] + this.len[B.footL - 1]
    const up = (to: Vector3, ...l: number[]) => { for (const i of l) to.add(_a.set(off[i * 3], off[i * 3 + 1], off[i * 3 + 2])); return to }; this.shoulder = up(new Vector3(hip.x, hip.y, hip.z), B.spine, B.middle, B.chest, B.shoulderL, B.armL); this.hip = up(new Vector3(hip.x, hip.y, hip.z), B.thighL)
    this.wide = Math.abs(off[B.thighL * 3]); this.fore = 0.15 * this.leg
    this.feet = [new Foot('footL', B.thighL, 0, body), new Foot('footR', B.thighR, 1, body)]; const palm = (i: 0 | 1) => { const g = palms?.[i], f = this.len[B.handL]; return g ? new Vector3(g.x, g.y, g.z) : new Vector3(i ? -0.36 * f : 0.36 * f, -0.14 * f, 0) }
    this.hands = [new Hand('handL', B.armL, 1, palm(0)), new Hand('handR', B.armR, -1, palm(1))]; this.all = { handL: this.hands[0], handR: this.hands[1], footL: this.feet[0], footR: this.feet[1] }
  }
  /** Where a hand lies on its place, in the model, as it was drawn last. */ palm(side: 0 | 1): V3 { return this.hands[side].at }
  /** He has another heading at once, so many radians to his left. What hands remember stays where it was in the world. */
  turned(turn: number) {
    _q.setFromAxisAngle(UP, -turn); _r.copy(_q).invert()
    this.help.applyQuaternion(_q); this.sway.applyQuaternion(_q); this.shifts.applyQuaternion(_q)
    for (const h of this.hands) { for (const v of [h.wrist, h.asked, h.speed, h.pace, h.rest.x, h.rest.v, h.shrug, h.up]) v.applyQuaternion(_q); h.drawn.premultiply(_q); h.turn.premultiply(_q).multiply(_r) }
  }
  /** Forgets where everything was. */
  clear() { for (const f of this.feet) f.clear(); for (const h of this.hands) h.clear(); this.help.set(0, 0, 0); this.sway.set(0, 0, 0); this.shifts.set(0, 0, 0); this.turns.set(0, 0, 0); this.near = this.low = this.sunk = this.sinks = this.ahead = this.steep = 0; this.marks = 0; this.tick = -1; this.blank = true }

  /** Lowers the hips once for all four, then heel, reach, wrist. alpha: how far the picture is between the step before and this one; on: what he is on by then, for he may land only at the end of it. */
  solve(p: BodyPose, now: Cue, dt: number, care: Care, alpha = 1, on = now.on) {
    if (now.still && now.tick !== this.tick || care > 1) { if (!this.blank) this.clear(); if (care > 2 || care > 1 && (on !== 'ground' || now.floor.out.y > 0.996)) return } const { blank } = this; this.blank = false
    const { m, turn, feet } = this; m.fromArray(p.at).decompose(this.at, turn, _a); this.s = _a.y; this.undo.copy(m).invert(); _a.copy(AHEAD).applyQuaternion(turn); const old = this.yaw; this.yaw = Math.atan2(_a.x, _a.z); if (!blank && Math.abs(wrapAngle(this.yaw - old)) > ABOUT) { _q.setFromAxisAngle(UP, old - this.yaw); _r.copy(_q).invert(); for (const h of this.hands) h.turned(_q, _r); this.help.applyQuaternion(_q); this.sway.applyQuaternion(_q) } this.k = this.leg * this.s / 0.876
    if (care > 1) { this.blank = true; for (const f of feet) this.lie(f, p, now.floor.out); return }
    this.vel = now.vel; const v = flat(now.vel.x, now.vel.z), n = now.tick - this.tick; if (n) { const d = (now.phase - this.last + 1) % 1 * 60 / n; this.pace = n > 0 && n < 8 && d > 0 && d < 4 ? d : stepsAt(v, 1.78 * this.k) / 2; this.last = now.phase; this.tick = now.tick; this.stood = n === 1 && !blank ? this.stands : now.pos.y; this.stands = now.pos.y }
    this.slow = on === 'ground' && v < 2 * Math.max(1, this.k) && !now.body.move.hands /* a move that needs them has bent down for it already */; this.phase = (now.phase - (1 - alpha) * this.pace / 60 + 1) % 1; this.falls = p.gait?.ahead; this.both = p.gait?.stand ?? down(v / Math.sqrt(this.k)); this.lame = p.gait?.lame ?? 0
    const mode = on !== 'ground' ? FREE : now.body.move.look.feet === 'free' ? SLIDE : now.going ? GAIT : v > (feet[0].mode === SLIDE ? 0.6 : 1.2) * this.k ? SLIDE : STAND, [L, R] = feet; { const y = lerp(this.stood, this.stands, alpha), low = on === 'ground' && Math.abs(y - this.at.y) < 0.5 * Math.max(1, this.k) ? y - this.at.y : 0; this.root.copy(this.at).setY(this.at.y + low); const w = 20, e = Math.exp(-w * dt), to = mode === GAIT ? low : 0, d = this.sunk - to, q = this.sinks + w * d; this.sunk = to + (d + q * dt) * e; this.sinks = (this.sinks - w * q * dt) * e }
    const n0 = now.floor.out; this.hill = -(n0.x * now.vel.x + n0.z * now.vel.z) / Math.max(0.3, n0.y); if (mode !== GAIT) this.steep = 0
    // Uphill his feet come down further ahead of him, downhill nearer: so both legs reach.
    const grade = v > 0.3 ? clamp(this.hill / v + this.steep, -1, 1) : 0; this.ahead = damp(this.ahead, 0.47 * this.k * grade / (1 + grade * grade), 10, dt)
    // Who stands and has turned or been pushed steps after, one foot at a time, first the one that is further off. Not as long as he is still coming out of a landing; but whoever gets up with his legs far apart draws them in as he rises, first the one that is out to the side.
    const far = Math.max(L.far, R.far); if (mode === STAND && L.on && R.on && far > 1 && (Math.max(L.due, R.due) < -0.15 || far > 1.8)) { const f = (Math.min(L.far, R.far) > 1 ? this.aside(R) > this.aside(L) : R.far > L.far) ? R : L; f.mode = STEP; f.on = f.asks = f.told = false; f.since = 0; f.last = far > 1.8 ? 0.24 : 0.2 + 0.1 * clamp(f.far / 6) }
    if (mode === FREE) this.marks = 0; else this.mark(now); for (const f of feet) this.plan(f, p, now, dt, mode === STAND && f.mode === STEP ? STEP : mode)
    for (const h of this.hands) this.aim(h, p, now, dt); this.weigh(p, on, dt); this.sink(p, dt, mode); this.seen.slip = this.seen.under = this.seen.short = 0; for (const f of feet) this.bend(f, p, dt)
    this.lean(p, dt); for (const h of this.hands) this.grasp(h, p, dt)
  }

  // ---- feet ----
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
    this.read(f, p); f.heed(now.holds[f.name], now, dt); if (f.grip) { this.named(f, p, dt); return } if (f.had && (f.on || f.age > 1 && f.rest.x.lengthSq() < 1e-4)) f.had = null; this.stand = this.both + (f.side ? -this.lame : this.lame); const { k, s } = this, round = (this.phase + f.side * (0.5 - this.lame)) % 1, turn = mode === GAIT && round < this.stand, u = turn ? 0 : mode === GAIT ? (round - this.stand) / (1 - this.stand) : 1, left = ((turn && !f.gone ? 0 : 1) - round) / Math.max(0.5, this.pace)
    if (mode !== f.mode) { /* After a flight the ground that it has left, a roof say, counts no more. */ if (f.mode === FREE) { f.due = mode === GAIT && this.feet[1 - f.side].on ? 0 : 0.12; f.stood = false } else if (mode === STAND && !f.on && !this.feet[1 - f.side].on) f.due = 0.12 /* nobody stands on nothing: the first of them comes down at once */; if (f.mode === SLIDE) f.rough = false; f.mode = mode; f.age = Math.min(f.age, 0); f.gone = f.asks = f.told = false; f.free = !f.on; /* Who sets off slowly has one foot down already that would come down in a moment. */ f.early = f.on && mode === GAIT && u > 0.6 && flat(now.vel.x, now.vel.z) * this.stand < 0.5 * k * this.pace } f.due -= dt; if (turn) f.early = false; else f.gone = false
    // As the pose has it; on the ground y counts from the ground that is there, wherever the foot is. In the air there is none.
    const S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true); if (mode !== FREE) { this.ground(f, now, mode, u, left, S, dt); f.moved = f.on || mode === STEP ? 0 : damp(f.moved, f.gone ? f.room : f.room * smooth(0.1, 0.7, u), 25, dt); S.x += Math.sin(f.head) * f.moved; S.z += Math.cos(f.head) * f.moved; if (mode === GAIT && !f.on) { const x = this.ahead * smooth(0.1, 0.7, turn ? 1 : u) / (flat(now.vel.x, now.vel.z) || 1); S.x += now.vel.x * x; S.z += now.vel.z * x; const w = turn ? 1 : smooth(0.55, 0.95, u); S.x += f.aims.x * w; S.z += f.aims.y * w } S.y = f.high - (mode === GAIT && !f.on ? f.hover * smooth(0.3, 1, u) : 0); if (mode === GAIT && !f.on && (S.x - this.at.x) * now.vel.x + (S.z - this.at.z) * now.vel.z < 0) S.y -= clamp(level(f.mid, f.lie, S.x, S.z) - this.root.y, 0, Math.max(0, S.y - 0.16 * k)) } if (f.age > 0) f.pace.copy(S).sub(f.asked).divideScalar(dt); f.asked.copy(S)
    if (f.on) {
      // At a start it stands ahead of where the pose has it: there it stays until the pose comes past.
      const way = this.stay(f, mode, dt), waits = mode === GAIT && u < 0.25 && (f.at.x - S.x) * now.vel.x + (f.at.z - S.z) * now.vel.z > 0.12 * k * flat(now.vel.x, now.vel.z)
      if (mode !== FREE && mode !== SLIDE && (mode !== GAIT || (turn || f.early || waits || f.firm < 0.045 && this.stretch(f, p) < 0.92 /* he came down late: he stands for a moment all the same */) && !f.gone) && (mode !== STAND || f.low < 0.05 * k || !f.down && f.due > -0.2)) { f.down ||= f.low < 0.03 * k; f.age++; return }
      // It leaves its place: from there on the pose has it again, and what it is off that dies away.
      f.rest.x.copy(_b).setY(_b.y - this.under(f, _b, mode)).sub(S); f.twist = way; f.on = f.asks = f.told = f.early = false; f.free = true; f.since = f.age = 0; this.read(f, p)
    } else {
      f.since += dt; f.twist *= Math.exp(-15 * dt)
      // When something else moves it from now on, it goes on as it did for a moment. A frame later the speed of that is known, and what differs dies away too.
      if (f.age < 0) f.rest.clear(); else if (!f.age) { const x = f.rest.x.copy(f.ball).addScaledVector(f.speed, dt); x.y -= this.under(f, x, mode); x.sub(S) } else { if (f.age === 1) f.rest.v.copy(f.speed).sub(f.pace).clampLength(0, 12); f.rest.fade(dt, 0.045) }
    } f.age++
    if (mode === STEP) this.pass(f, S); else { _b.copy(S).add(f.rest.x); _b.y += this.under(f, _b, mode); this.lay(f, mode === FREE ? UP : f.lie, f.twist) } if (mode === FREE) return
    // It does not graze the ground on its way: until shortly before its turn it stays clear of it. Then it stands as soon as it is there, and the pose does not take it further.
    const calm = flat(f.pace.x, f.pace.z) < 1 + 0.3 * flat(now.vel.x, now.vel.z), heel = _c.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle), gone = flat(_b.x - f.at.x, _b.z - f.at.z), soon = mode === STEP ? f.since > 0.6 * f.last && flat(_b.x - S.x, _b.z - S.z) < 0.04 * k : mode === GAIT ? turn ? f.rest.x.lengthSq() < 0.005 * k * k && (!f.gone || round < this.stand - 0.15) && (calm || round > 0.3 * this.stand) : !f.gone && calm && left < 0.07 && (gone > 0.06 * k || f.since > 0.1) : flat(f.rest.x.x, f.rest.x.z) < 0.06 * k, least = soon ? 0 : (f.gone ? 0.05 : f.rough ? 0.03 : 0.03) * Math.max(1, k) * clamp(gone / 0.025); if (f.rough || f.picked > 0 || f.gone && this.feet[1 - f.side].rough) this.pick(f, heel, least, soon, dt, mode === GAIT && !turn ? left : 9); let over = Math.min(_b.y - f.sole * s - this.under(f, _b, mode), heel.y - this.under(f, heel, mode)); if (over < least) { _b.y += least - over; f.ankle.y += least - over; over = least } if (mode === SLIDE) return
    if (soon && (turn && over < 0.35 * k || over < 0.026 * k || mode === STEP && f.since >= f.last) && (f.lack < 0.04 * k || mode !== GAIT) || f.due > 0 && mode !== STEP && f.low < 0.4 * k && (mode !== GAIT || turn && !f.gone || round > 0.7 && round - 0.5 >= this.stand && !this.feet[1 - f.side].on /* he has none on the ground, and it is not the turn of the other one */)) {
      if (mode === GAIT) { f.early = !turn; /* Not of one that came down too soon: it would come down sooner and sooner. */ if (turn) f.hover = clamp(f.low, -0.1 * k, 0.12 * k); this.learn(f, p, now); this.feet[1 - f.side].due = 0 /* the other one has time until its turn */ } this.land(f, now); if (mode !== GAIT) f.mode = STAND
    }
  }
  /** How far the leg of a foot on its place is stretched, as a share of its length. */
  private stretch(f: Foot, { P }: BodyPose) { return by(_ankle.copy(f.ankle), this.undo, true).sub(_hip.fromArray(P, f.first * 3)).length() / this.leg }
  /** On steps and stones it is picked up over what is really there: under its ball, a little ahead of that, and under its heel. */
  private pick(f: Foot, heel: Vector3, least: number, soon: boolean, dt: number, left: number) {
    // Who slides down a slope has his feet far ahead of him: they lie on it as long as it goes on, and then on what comes.
    const slides = f.mode === SLIDE, sunk = slides ? Math.max(0, this.under(f, _b, SLIDE) + f.sole * this.s - _b.y) : 0; _b.y += sunk; heel.y += sunk; f.ankle.y += sunk
    const ball = _b.y - f.sole * this.s, x = _b.x, z = _b.z, v = flat(f.speed.x, f.speed.z), far = soon || v < 0.5 ? 0 : Math.min(left, 0.16 * this.k / v); let need = 0, now = 0
    for (let i = 0; i < 3; i++) { const y = i > 1 ? heel.y : ball; if (!i && !far) continue; if (i > 1) _d.copy(heel); else _d.set(x + (i ? 0 : f.speed.x * far), y, z + (i ? 0 : f.speed.z * far)); if (!this.below(_d, slides ? Math.max(this.root.y, this.under(f, _d, SLIDE)) + 0.12 * this.k - y /* and not what is over him */ : 0.5 * this.k, 0.1, _way)) continue; const n = gripDrawn(_way, _d).y + least - y; need = Math.max(need, n); if (i) now = Math.max(now, n) }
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
  /** Finds both grounds of a foot, that which it has left and that on which it comes down. */
  private ground(f: Foot, now: Cue, mode: number, u: number, left: number, S: Vector3, dt: number) {
    const floor = now.floor.out, { at, k } = this
    if (f.stood) {
      const g = f.here, m = drawn(g), h = g.host, belt = (f.on || mode === STEP) && h && !('matrix' in h) ? h.data.belt as { x: number; z: number } | undefined : undefined; out(g, m, f.at.set(g.at.x, g.at.y, g.at.z), true); out(g, m, f.up.set(g.out.x, g.out.y, g.out.z), false)
      if (belt) { f.at.x += belt.x * dt; f.at.z += belt.z * dt; put(g.at, into(g, m, _a.copy(f.at), true)) }
    } else { f.at.copy(this.root); f.up.set(floor.x, floor.y, floor.z) }
    if (f.on) { f.mid.copy(f.at); f.lie.copy(f.up); return } if (mode === SLIDE) { /* The slope that he lies along, which bends by and by; what comes up out of that lifts his feet. */ f.mid.copy(this.root); _d.set(floor.x, floor.y, floor.z); if (f.age > 0) f.lie.lerp(_d, 1 - Math.exp(-13 * dt)).normalize(); else f.lie.copy(_d); f.rough = true; return }
    // Where it comes down is known from its last footfall and his speed. One ray there; another only if he goes elsewhere.
    if (mode === GAIT) { const half = this.stand / Math.max(0.5, this.pace) / 2, go = half + left; by(_a.set(this.wide * (f.side ? -1 : 1), 0, 0), this.m, true); _a.x += now.vel.x * go; _a.z += now.vel.z * go; const v = flat(now.vel.x, now.vel.z) || 1, fore = this.falls ? this.falls[f.side] * this.s - v * half : this.fore * this.s; _a.x += now.vel.x / v * fore; _a.z += now.vel.z / v * fore; _a.x += now.vel.x / v * this.ahead; _a.z += now.vel.z / v * this.ahead } else _a.copy(S)
    if (f.gone) { f.free = true; f.mid.copy(f.at); f.lie.copy(f.up); return } const looks = u > 0.05 && (!f.asks || (mode === STEP ? f.since > f.again && f.since < 0.6 * f.last && this.astray(f, _a.x, _a.z) > 0.08 * k /* the pose is still on its way there */ : !f.told && f.since > f.again || this.astray(f, _a.x, _a.z) > (mode !== GAIT ? 0.05 : f.rough ? left < 0.13 ? 0.24 : 0.05 : 0.15) * k)); if (f.rough && f.told && mode === GAIT && !looks) f.aims.set(f.to.x - _a.x, f.to.z - _a.z); else f.aims.set(0, 0); if (f.free) { f.free = false; if (f.stood) f.from.copy(f.at); else f.from.set(S.x, level(f.at, f.up, S.x, S.z), S.z); const v = flat(now.vel.x, now.vel.z), d = v ? Math.max(0, (at.x - f.from.x) * now.vel.x + (at.z - f.from.z) * now.vel.z) / v : 0; for (let i = 0; i < 2; i++) f.lag[i] = f.from.y - this.behind(d, i > 0, v); f.from.sub(at) } this.plane(f, now, mode, left, S); if (!looks) return
    const y = f.mid.y; this.look(f, _a, floor); this.plane(f, now, mode, left, S); f.rest.x.y += y - f.mid.y
  }
  /** What counts of both. _a: where it will come down. */
  private plane(f: Foot, now: Cue, mode: number, left: number, S: Vector3) {
    const { k, at } = this, floor = now.floor.out; if (f.told) { gripDrawn(f.next, f.to); wayDrawn(f.next, f.next.out, f.then); f.rough = f.ridge || Math.abs(level(f.to, f.then, f.at.x, f.at.z) - f.at.y) > 0.02 * k || f.then.dot(f.up) < 0.995 } else { f.then.set(floor.x, floor.y, floor.z); f.to.set(_a.x, level(this.root, floor, _a.x, _a.z), _a.z) }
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
    const { k } = this, y = level(this.root, floor, at.x, at.z), near = 0.45 * k; f.asks = true; f.again = f.since + 0.05; f.looked.copy(at); f.room = 0; f.told = this.below(_d.copy(at).setY(y), k, 0.9 * k, f.next) && Math.abs(gripDrawn(f.next, _f).y - y) < near || this.walk(at, f.next); if (!f.told) return
    const top = gripDrawn(f.next, f.to).y; wayDrawn(f.next, f.next.out, f.then); f.ridge = Math.abs(level(f.to, f.then, this.root.x, this.root.z) - this.root.y) > 0.05 * k
    // On steps the whole foot needs room: a heel that would be in the step behind it goes further on, toes that would be in the next one stay back, and the ball does not stand on the very edge.
    if (f.mode === GAIT && !f.rough && !this.feet[1 - f.side].rough && Math.abs(top - y) < 0.03 * k && (!f.stood || Math.abs(top - level(f.at, f.up, at.x, at.z)) < 0.03 * k)) return
    const long = f.size * this.s, heel = this.edge(f, at, -long, 1), toes = heel ? 0 : this.edge(f, at, 0.4 * long, 1); let room = heel ? long + heel + 0.015 * k : toes ? toes - 0.4 * long - 0.01 * k : 0; if (!room) { const from = this.edge(f, at, -0.3 * long, -1), to = from ? 0 : this.edge(f, at, 0.15 * long, -1); room = from ? 0.3 * long + from : to ? to - 0.15 * long : 0 }
    if (room && Math.abs(this.over(f, at, room)) < 0.03 * k) f.room = room
  }
  private walk(at: Vector3, g: Grip) {
    const { k, root } = this, n = Math.min(10, Math.ceil(flat(at.x - root.x, at.z - root.z) / (0.3 * k))); let y = root.y
    for (let i = 1; i <= n; i++) { _d.set(lerp(root.x, at.x, i / n), y, lerp(root.z, at.z, i / n)); if (!this.below(_d, 0.5 * k, 0.55 * k, g)) return false; const to = gripDrawn(g, _f).y; if (to > y + 0.48 * k) return false; y = to } return n > 0
  }
  /** How much higher than its own plane the ground is so many metres ahead of a foothold, along the foot. */
  private over(f: Foot, at: Vector3, far: number) { _d.set(at.x + Math.sin(f.head) * far, 0, at.z + Math.cos(f.head) * far); const y = _d.y = level(f.to, f.then, _d.x, _d.z); return this.below(_d, 0.5 * this.k, 0.5 * this.k, _way) ? gripDrawn(_way, _d).y - y : -1 }
  /** Where between a foothold and so many metres ahead of it the ground goes up, or down, by a step; 0 if it does not. */
  private edge(f: Foot, at: Vector3, far: number, way: 1 | -1) { if (way * this.over(f, at, far) < 0.03 * this.k) return 0; let a = 0, b = far; for (let i = 0; i < 4; i++) { const c = (a + b) / 2; if (way * this.over(f, at, c) < 0.03 * this.k) a = c; else b = c } return a || 1e-3 * Math.sign(far) }
  /** Lays a turn about the ground, and its slope, over that of the pose, and puts the ankle over the ball that stands in _b. pitch: heel up. */
  private lay(f: Foot, n: V3, twist: number, pitch = 0) {
    f.over.setFromUnitVectors(UP, n as Vector3).multiply(_q.setFromAxisAngle(UP, twist)); f.turn.premultiply(f.over); if (pitch) f.turn.multiply(_q.setFromAxisAngle(_e.set(1, 0, 0), pitch))
    f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-this.s).add(_b)
  }
  /** On its place. It rolls over the heel while the toes are up, and over the ball when the heel comes up. Leaves the ball in _b; returns how far it is turned against the pose. */
  private stay(f: Foot, mode: number, dt: number) {
    const { s, k } = this, m = drawn(f.here)
    out(f.here, m, _a.set(f.toes.x, f.toes.y, f.toes.z), false); let twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head)
    // What it lacks to its place goes: first over, clear of the edge of a step, then down. And a leg does not twist further than that: it turns on its ball.
    if (Math.abs(twist) > 0.9) { twist = 0.9 * Math.sign(twist); this.head(f, m, f.head + twist) } { const o = f.off, far = flat(o.x, o.z), e = Math.exp(-45 * dt); o.x *= e; o.z *= e; o.y *= Math.exp(-dt * (far > 0.01 ? 45 * (1 - smooth(0.01, 0.04, far)) : 70)) }
    // As long as the pose still moves its foot there is no use in stepping after, unless that is far by now.
    const x = f.asked.x + Math.sin(f.head) * f.shift - f.at.x, z = f.asked.z + Math.cos(f.head) * f.shift - f.at.z, calm = flat(x - f.apart.x, z - f.apart.y) < 0.4 * k * dt; f.apart.set(x, z); f.far = mode === STAND ? (calm ? 1 : 0.45) * (flat(x, z) / (0.09 * k) + Math.abs(twist) / 0.61 + (twist * (f.side ? 1 : -1) > 0.1 ? 0.05 : 0)) : 0
    _b.copy(f.at).addScaledVector(f.up, f.sole * s).add(f.off); this.lay(f, f.up, twist); const toes = _a.copy(AHEAD).applyQuaternion(f.turn).dot(f.up)
    if (toes > 0) { _c.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); _d.set(Math.sin(f.head + twist), 0, Math.cos(f.head + twist)).applyQuaternion(_r.setFromUnitVectors(UP, f.up)).multiplyScalar(-f.size * s).add(f.at).add(f.off).sub(_c); f.ankle.add(_d); _b.add(_d) } return twist
  }
  private head(f: Foot, m: Matrix4 | null, way: number) { put(f.toes, into(f.here, m, _a.set(Math.sin(way), 0, Math.cos(way)), false)) }
  /** On a rung, on a wall, on an edge: with the ball on the place, the sole against it, and the knee up on the way there. */
  private named(f: Foot, p: BodyPose, dt: number) {
    const { s, k } = this, S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true), n = f.then, bar = f.grip!.palm === 'bar' || f.grip!.palm === 'hook', climbs = !!(f.grip as Rungs).every; if (f.mode !== NAMED || f.had !== f.grip) { if (f.mode !== NAMED) f.stood = false; f.mode = NAMED; f.had = f.grip; if (f.age >= 0) f.rest.x.copy(f.ball).sub(S); f.rest.v.set(0, 0, 0); f.age = 1 } else f.rest.fade(dt, 0.06)
    this.place(f, p, f.first, f.side ? -1 : 1, dt, f.to, n, f.up, f.looked); const x = f.way > 0 ? clamp(f.t / f.way) : 1, e = x * x * (3 - 2 * x), arc = 4 * e * (1 - e), was = _t.copy(f.turn)
    // On a bar the sole stands on it, toes to what it belongs to; on a wall they go up, and who climbs it stands on the balls of his feet, heels low.
    const N = bar ? _w.copy(UP).addScaledVector(n, 0.25).normalize() : _w.copy(n), F = _u.copy(AHEAD).applyQuaternion(was); if (bar) F.copy(n).negate(); else if (climbs) { N.addScaledVector(UP, 0.9).normalize(); F.copy(UP).addScaledVector(_d.crossVectors(UP, n), f.side ? 0.25 : -0.25) } F.addScaledVector(UP, bar ? 0 : 0.3).addScaledVector(N, -F.dot(N)); if (F.lengthSq() < 0.02) F.copy(UP).addScaledVector(N, -N.y); F.normalize()
    _m.makeBasis(_c.crossVectors(N, F), N, F); f.turn.slerp(_q.setFromRotationMatrix(_m), e); f.over.copy(f.turn).multiply(was.invert())
    _b.copy(S).add(f.rest.x).lerp(_a.copy(f.to).addScaledVector(N, f.sole * s + (bar ? 0.02 * k : 0)), e).addScaledVector(n, 0.08 * k * arc); _b.y += 0.06 * k * arc
    // On to the top of something it comes round beside him, not through under his seat.
    if (n.y > 0.7 && !bar) _b.addScaledVector(_d.set(f.side ? -1 : 1, 0, 0).applyQuaternion(this.turn), 0.16 * k * arc)
    f.ankle.copy(f.toe).applyQuaternion(f.turn).multiplyScalar(-s).add(_b); f.on = false; f.twist = 0
  }
  /** A small step from its old place to where he stands now. That is found once, with room for the whole foot. */
  private pass(f: Foot, S: Vector3) {
    const x = clamp(f.since / f.last), e = smooth(0.12, 0.95, x), arc = Math.sin(Math.PI * x); if (f.asks) { const g = f.told ? f.to : f.looked; S.x = g.x + Math.sin(f.head) * f.room; S.z = g.z + Math.cos(f.head) * f.room } const way = flat(S.x - f.at.x, S.z - f.at.z); wayDrawn(f.here, f.toes, _a)
    _b.set(lerp(f.at.x, S.x, e), S.y + (0.035 + 0.05 * this.k * clamp(way / 0.3)) * arc, lerp(f.at.z, S.z, e)); _b.y += this.under(f, _b, STEP); f.rest.clear(); this.lay(f, _c.copy(f.up).lerp(f.then, e).normalize(), f.twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head) * (1 - e), arc * lerp(0.4, -0.12, x))
  }
  /** Comes down where it is drawn: on its heel if the toes are up, else on the ball. */
  private land(f: Foot, now: Cue) {
    const { s, k } = this, h = f.head + f.twist, sin = Math.sin(h), cos = Math.cos(h), n = _d.copy((f.told ? f.then : now.floor.out) as Vector3), heel = _a.copy(AHEAD).applyQuaternion(f.turn).dot(n) > 0.03, low = _e; if (heel) low.copy(f.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); else low.copy(_b).addScaledVector(n, -f.sole * s)
    const at = _x.copy(low); if (heel) at.addScaledVector(_a.set(sin, 0, cos).applyQuaternion(_r.setFromUnitVectors(UP, n)), f.size * s); const went = f.mode === STEP ? f.room : f.moved; if (!f.asks /* a leg that ran out comes down again */ || this.astray(f, at.x - sin * went, at.z - cos * went) > (f.told && !f.rough ? 0.15 : 0.02) * k) this.look(f, at, now.floor.out); else f.room -= went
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
  private sink(p: BodyPose, dt: number, mode: number) {
    const { P } = p, { s, k, len } = this, go = _x.set(0, 0, 0); let need = 0, most = 0.11, n = 0, deep = 0
    if (mode !== GAIT || this.slow) for (const h of this.hands) if (h.share > 0) {
      const i = h.first, S = _a.fromArray(P, i * 3), d = _b.copy(h.goal).sub(S), far = (d.length() || 1e-6) + h.more, L = len[i + 1] + len[i + 2], long = L + h.gives; d.divideScalar(far)
      const gives = 0.3 * (_c.fromArray(P, B.middle * 3).sub(S).cross(d).length() + _d.fromArray(P, i * 3 - 3).sub(S).cross(d).length()), all = 0.985 * long + gives; if (far <= all) continue
      // Down to what is low his knees bend, to all else the hips go along.
      const y = S.y - h.goal.y, x = flat(S.x - h.goal.x, S.z - h.goal.z); if (mode !== FREE && y > 0.5 * long && x < all) deep = Math.max(deep, (y - Math.sqrt(all * all - x * x)) * h.lead); else { go.addScaledVector(d, (far - all) * h.lead); n++ }
    }
    // Who bends down that far sits back, so that he does not fall over his toes.
    if (n > 1) go.divideScalar(n); if (mode !== FREE) go.y = 0; if (deep > 0) go.z -= 0.2 * deep; this.sway.lerp(go.clampLength(0, (mode === FREE ? 0.23 : 0.125) * this.leg), 1 - Math.exp(-(this.slow ? 24 : 14) * dt)); if (this.sway.lengthSq() > 1e-7) this.shift(P, this.sway); if (Math.abs(this.sunk) > 1e-4) this.shift(P, _a.set(0, this.sunk / s, 0))
    if (deep > 0) { need = deep; most = 0.5 }
    if (mode !== FREE) for (const f of this.feet) if (f.mode !== NAMED) {
      _hip.fromArray(P, f.first * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball); const long = this.reachOf(f); raise(_ball, _ankle, _hip, long, f.on ? mode === GAIT ? 0.6 : 0.06 : 0.3)
      const x = _hip.x - _ankle.x, z = _hip.z - _ankle.z, d = _hip.y - _ankle.y - Math.sqrt(Math.max(0, long * long - x * x - z * z)); if (d > 0 && x * x + z * z < long * long * 0.8) need = Math.max(need, d); if (Math.abs(f.at.y - level(this.root, f.up, f.at.x, f.at.z)) > 0.03 * k) most = Math.max(most, 0.24)
    }
    need = Math.min(need * s, most * k); const next = damp(this.low, need, need > this.low ? 25 : this.steep ? 4 : 10, dt), fast = (deep > 0 ? 2.2 : 1.5) * dt; this.low += clamp(next - this.low, -fast, fast); if (this.low < 1e-5) { this.low = 0; return } this.shift(P, _a.set(0, -this.low / s, 0))
  }
  /** Takes hips, trunk, arms and head along, and the hip joints. */
  private shift(P: Float32Array, v: V3) { for (let i = 0; i <= B.thighL; i++) { P[i * 3] += v.x; P[i * 3 + 1] += v.y; P[i * 3 + 2] += v.z } const i = B.thighR * 3; P[i] += v.x; P[i + 1] += v.y; P[i + 2] += v.z }
  /** The ball in the space of the model, under the ankle that stands in _ankle. */
  private balls(f: Foot, to: Vector3) { return to.copy(f.toe).applyQuaternion(_q.copy(this.turn).invert().multiply(f.turn)).add(_ankle) }
  /** How long a leg may get: nearly straight, or as straight as the pose has it. */
  private reachOf(f: Foot) { return Math.max(0.985 * this.leg, Math.min(f.long, 0.998 * this.leg)) }
  /** Turns thigh, shin and foot so that the foot is on its place. */
  private bend(f: Foot, p: BodyPose, dt: number) {
    const { G, P } = p, { off } = this.body, { s } = this, i = f.first, a = i + 2, b = i + 3; _hip.fromArray(P, i * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball)
    // However high a step is that he runs up, his heels stay clear of his seat: lower, but no further ahead or behind, else a foot that passes under him would be thrown from one side of him to the other. Whoever rolls or climbs may be upside down: there they go straight away from it. Not into the ground: whoever gets up from a slide has it close below him.
    if (!f.on) { const d = _a.copy(_ankle).sub(_hip), least = Math.min(f.long, (f.rough ? 0.36 : 0.45) * this.leg); if (d.length() < least) { const low = _c.set(0, -1, 0); if ((f.mode === FREE || f.mode === SLIDE) && d.lengthSq() > 1e-4) low.copy(d).normalize(); const has = d.dot(low), room = f.mode === FREE || f.mode === NAMED || low.y >= 0 ? 9 : Math.max(0, (by(_d.copy(_ball), this.m, true).y - this.under(f, _d, f.mode)) / s - f.sole) / -low.y, more = Math.min(room, Math.sqrt(Math.max(0, least * least - d.lengthSq() + has * has)) - has); _ankle.addScaledVector(low, more); _ball.addScaledVector(low, more) } }
    const turn = _t.copy(this.turn).invert(), foot = _s.copy(turn).multiply(f.turn), up = raise(_ball, _ankle, _hip, this.reachOf(f), f.on ? 1.05 : 0.3); if (up) foot.premultiply(_q.setFromAxisAngle(_axis, up))
    // A foot that is drawn up on to an edge goes to where its knee was. The knee turns with the leg then as it does on the way there from hanging straight down; and until the foot is back with the pose.
    _side.copy(f.knee).applyAxisAngle(UP, f.on ? 0.4 * f.twist : 0); if (f.mode === NAMED || f.had && !f.on) _side.applyQuaternion(_q.setFromUnitVectors(f.line, DOWN)).applyQuaternion(_q.setFromUnitVectors(DOWN, _d.copy(_ankle).sub(_hip).normalize()))
    const lack = this.fold(i, _hip, _ankle, f.line, f.knee, _side, 1) * s; this.set(p, i); foot.toArray(G, a * 4)
    _a.set(off[b * 3], off[b * 3 + 1], off[b * 3 + 2]).applyQuaternion(foot); for (let j = 0; j < 3; j++) P[b * 3 + j] = P[a * 3 + j] + _a.getComponent(j)
    _q.copy(turn).multiply(f.over).multiply(this.turn).multiply(_r.fromArray(G, b * 4)).toArray(G, b * 4)
    by(_b.fromArray(P, b * 3), this.m, true); f.speed.copy(_b).sub(f.ball).divideScalar(dt); f.ball.copy(_b)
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
  private fold(i: number, H: Vector3, to: Vector3, line: Vector3, side: Vector3, then: Vector3, share: number, has = 0) {
    const l1 = this.len[i + 1], l2 = this.len[i + 2], d = _w.copy(to).sub(H), far = d.length() || 1e-6, D = clamp(far, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); d.divideScalar(far)
    // The whole triangle turns: first the line, then about it, so that the middle joint comes to its side. So bones keep their roll against the bend.
    const M = _all.setFromUnitVectors(line, d), was = _c.copy(side).applyQuaternion(M).normalize(), now = _d.copy(then).addScaledVector(d, -then.dot(d)); _round = has; if (share > 0 && now.lengthSq() > 1e-8) _round += share * wrapAngle(Math.atan2(_e.crossVectors(was, now).dot(d), was.dot(now)) - has); now.copy(was).applyAxisAngle(d, _round); M.premultiply(_r.setFromAxisAngle(d, _round))
    const cos = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1); _mid.copy(H).addScaledVector(d, cos * l1).addScaledVector(now, Math.sqrt(1 - cos * cos) * l1); _end.copy(H).addScaledVector(d, D); return far - D
  }
  /** Turns the two bones from joint i as fold() found it. */
  private set({ G, P }: BodyPose, i: number) {
    const { off } = this.body; for (let j = 0; j < 2; j++) { const o = (i + j) * 4, n = (i + j + 1) * 3, g = _r.fromArray(G, o).premultiply(_all), b = _e.set(off[n], off[n + 1], off[n + 2]).applyQuaternion(g).normalize(); if (j) _a.copy(_end).sub(_mid).normalize(); else _a.copy(_mid).sub(_u.fromArray(P, i * 3)).normalize(); g.premultiply(_q.setFromUnitVectors(b, _a)).toArray(G, o) }
    _mid.toArray(P, i * 3 + 3); _end.toArray(P, i * 3 + 6)
  }

  // ---- hands ----
  /** The place of a grip on this frame, in the world: where, which way it faces, and which way it runs: a line, a rung, or the wall as he goes along it. goal: where the limb will be when it has come over to the next. */
  private place(l: Limb, p: BodyPose, first: number, side: 1 | -1, dt: number, at: Vector3, face: Vector3, run: Vector3, goal: Vector3) {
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
    if (wall) { out(g, m, at.set(0, 0, 0), true); at.addScaledVector(face, g.along ? out(g, m, _a.set(g.at.x, g.at.y, g.at.z), true).sub(at).dot(face) : _a.copy(this.at).sub(at).dot(face) - g.at.x); over.crossVectors(UP, face); if (over.lengthSq() < 0.01) over.copy(left); if (over.normalize().dot(left) < 0) over.negate(); run.crossVectors(over, face) }
    else { out(g, m, at.set(g.at.x, g.at.y, g.at.z), true); if (g.along) out(g, m, run.set(g.along.x, g.along.y, g.along.z), false); else run.crossVectors(UP, face); if (run.lengthSq() < 0.01) run.copy(left); run.normalize(); goal.copy(at); if (g.kind !== 'line') return; over.crossVectors(run, face).normalize() }
    // Whoever turns about under bars has each hand on its old side of them until it goes over.
    const about = !wall && over.dot(left) < 0 ? -1 : 1
    // Its natural place: beside its shoulder, or a little over that on what goes up, and a foot well under the hips. On rungs both keep step, a hand with the foot across from it.
    const foot = first >= B.thighL, rise = wall || !g.along ? run.y : g.along.y /* also of a rope that swings far out */, up = Math.abs(rise) > 0.7 ? Math.sign(rise) : 0, { shoulder, hip } = this, arm = (this.len[B.armL + 1] + this.len[B.handL]) * s, mid = up && !wall ? 0.69 * shoulder.y : shoulder.y /* with a rope he turns about his middle */
    const me = by(mid < shoulder.y ? _a.set(0, mid, 0) : _a.set(shoulder.x * side, mid, shoulder.z), this.m, true).sub(at), aim = _me.set(me.dot(run) + up * ((shoulder.y - mid) * s + 0.2 * arm), wall ? me.dot(over) : aside * side * about)
    if (foot) { const d = (shoulder.y - hip.y + (wall ? 0.56 : 0.62) * this.leg) * s + 0.2 * arm; by(_a.set(hip.x * side, hip.y, hip.z), this.m, true).sub(at); if (up) aim.x -= up * (every ? Math.max(1, Math.round(d / every)) * every : d); else aim.x = _a.dot(run); if (wall) aim.y = _a.dot(over) + 0.03 * side * this.k } if (up && !every) aim.x += 0.09 * side * this.k * (foot ? -1 : 1); if (every && !up && !wall) aim.x += 0.15 * arm * clamp(l.track.speed.x / 1.5, -1, 1) /* hand over hand he reaches ahead */; if (ends) if (wall) { out(g, m, _a.set(g.at.x, g.at.y, g.at.z), true).sub(at); const o = _a.dot(over), k = out(g, m, _a.set(g.along!.x, g.along!.y, g.along!.z), false).dot(over) < 0 ? -1 : 1; aim.y = clamp(aim.y, o + (k > 0 ? ends[0] : -ends[1]), o + (k > 0 ? ends[1] : -ends[0])) } else aim.x = clamp(aim.x, ends[0], ends[1]); if (wall) aim.x += (foot ? 0.06 : -0.05) * side * this.k
    const t = l.track, x = this.handOver(t, (foot ? this.feet : this.hands)[side > 0 ? 1 : 0].track, aim, every, wall, up ? (foot ? -side : side) : every && !wall ? (side > 0 ? -0.5 : 1.5) * Math.sign(Math.sin(this.yaw) * run.x + Math.cos(this.yaw) * run.z) /* he comes to them with his right hand ahead */ : 0, side * run.dot(left), side, (up ? 1.5 : 2) * arm, dt, l.t < 0.04 /* a move has just put him there: he is not drawn there yet */, wall ? undefined : ends, (l as Foot | Hand).lack > 0.015 && l.t > l.way, this.vel.x * run.x + this.vel.y * run.y + this.vel.z * run.z)
    goal.copy(at).addScaledVector(run, t.to.x).addScaledVector(over, t.to.y); at.addScaledVector(run, lerp(t.on.x, t.to.x, x)).addScaledVector(over, lerp(t.on.y, t.to.y, x)).addScaledVector(face, (foot ? 0.09 : 0.05) * this.k * 4 * x * (1 - x)); if (every) run.copy(over).multiplyScalar(about)
  }
  /**
   * Hand over hand: a limb stays where it is until he has gone on so far that it has to come after, further at once the faster he goes, and never two hands or two feet together. me: its natural place
   * now; first: halves of a step that it begins further on than there; ahead, across: how far it is the one in front when he goes along or across; most: metres that a limb may go at once; short: it no longer reaches its place; going: metres a second that he goes along it as he takes hold. Returns how far it is on its way, 0..1.
   */
  private handOver(t: Track, mate: Track, me: Vector2, every: number, both: boolean, first: number, ahead: number, across: number, most: number, dt: number, anew: boolean, ends: readonly [number, number] | undefined, short: boolean, going: number) {
    const { k } = this, { on, to, speed } = t; if (anew || on.x !== on.x) { t.done = 1; speed.set(going, 0); on.copy(me); on.x += 0.5 * every * first; to.copy(within(snap(on, every, both), ends)); on.copy(to) } else { const e = 1 - Math.exp(-25 * dt), f = e / dt; speed.x += (me.x - t.me.x) * f - speed.x * e; if (both) speed.y += (me.y - t.me.y) * f - speed.y * e } t.me.copy(me)
    const v = speed.length(), go = v > 0.1 ? 1 / v : 0, x = speed.x * go, y = speed.y * go, far = every ? every * clamp(Math.round((0.5 + 0.12 * v) * k / every), 1, Math.max(1, Math.floor(most / every))) : Math.min(most, clamp(0.2 + 0.12 * v, both ? 0.2 : 0.36 /* a rope swings under him: hands stay */, 0.6) * k)
    // While it is on its way he goes on: it leaves so much earlier and goes so much further that it is as far ahead of him when it comes as it is behind when it leaves.
    const lasts = clamp(0.4 * far / Math.max(0.1, v), 0.07, 0.2), half = 0.5 * Math.min(0.8 * far, v * lasts)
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
  /** Where a hand is or goes on this frame, in the model. */
  private aim(h: Hand, p: BodyPose, now: Cue, dt: number) {
    h.heed(now.holds[h.name], now, dt); const g = h.grip; if (!g) { h.share = h.lead = 0; h.lost = h.held = false; return }
    this.place(h, p, h.first, h.side, dt, h.at, h.out, h.along, h.goal); by(h.goal, this.undo, true); h.soon(this.slow, dt); h.gives = Math.abs(h.palm.x); h.share = h.way > 0 ? smooth(0, h.way, h.t) : 1; h.lead = h.way > 0 ? smooth(0, h.way, h.t + 0.07) : 1; by(h.at, this.undo, true); by(h.face.copy(h.out), this.undo, false).normalize(); by(h.along, this.undo, false).normalize(); if (g.palm === 'bar' || g.palm === 'hook') { const d = _a.copy(h.goal).sub(_b.fromArray(p.P, h.first * 3)).normalize().dot(h.along); h.gives *= Math.sqrt(Math.max(0.04, 1 - d * d)) }
    // Out of reach for too long: it has let go, until the place comes near again.
    if (h.lost && _a.fromArray(p.P, h.first * 3).distanceTo(h.at) < 0.95 * (this.len[h.first + 1] + this.len[h.first + 2]) + Math.abs(h.palm.x)) { h.lost = false; h.t = h.share = h.lead = 0; h.anew = true /* it looks anew how it can lie there */ } if (h.lost) h.share = h.lead = 0
  }
  /** The chest goes with hands that do not reach their place: up to 20 degrees, further only for what is far off a short arm while he stands, and down to the floor when his knees are bent already. The head keeps looking where it did. */
  private lean(p: BodyPose, dt: number) {
    const { P } = p, to = _x.set(0, 0, 0), c = _c.fromArray(P, B.middle * 3); let all = 0, most = 0
    for (const h of this.hands) if (h.share > 0) { const S = _a.fromArray(P, h.first * 3), d = _b.copy(h.goal).sub(S), far = d.length() + h.more, lack = far - 0.94 * (this.len[h.first + 1] + this.len[h.first + 2]) - h.gives; S.sub(c); all += S.lengthSq(); if (lack > 0) { most = Math.max(most, lack * h.lead); to.add(S.cross(d).multiplyScalar(lack * h.lead / far)) } }
    if (all) to.divideScalar(all).clampLength(0, 0.35 + 0.65 * smooth(0.1, 0.45, this.low / this.k) + 0.3 * smooth(0.07, 0.2, most / this.k) * +this.slow); this.help.lerp(to, 1 - Math.exp(-(this.slow ? 24 : 14) * dt)); const angle = this.help.length(); if (angle < 1e-4) return; const axis = _d.copy(this.help).divideScalar(angle)
    let n = 0; for (let i = B.spine; i <= B.chest; i++) if (this.len[i] > 1e-4) n++; for (let i = B.spine; i <= B.chest; i++) if (this.len[i] > 1e-4) turn(p, i, B.handR, _q.setFromAxisAngle(axis, angle / n), _a.fromArray(P, i * 3)); turn(p, B.neck, B.head, _q.setFromAxisAngle(axis, -0.6 * angle), _a.fromArray(P, B.neck * 3))
  }
  /** Collarbone, arm, wrist: first the way there on an arc clear of the chest, then exactly on its place. */
  private grasp(h: Hand, p: BodyPose, dt: number) {
    const { G, P } = p, i = h.first, g = h.lost ? null : h.grip, W = _wrist.fromArray(P, i * 3 + 6); if (h.age > 0) h.pace.copy(W).sub(h.asked).divideScalar(dt); h.asked.copy(W)
    // Another hold, or none: from there on what it is off the pose dies away, in place and turn.
    if (h.had !== g && h.kept && g) { h.had = g; h.kept = false } else if (h.had !== g) { h.had = g; h.anew = true; if (h.age >= 0) { h.rest.x.copy(h.wrist).sub(W); h.turn.copy(h.drawn).multiply(_q.fromArray(G, i * 4 + 8).invert()); h.round = h.swung; h.age = 0; h.half = 0.4 * Math.max(g ? 0.12 : h.home, 0.3 * h.rest.x.length() / this.k) } }
    else if (h.age === 1) h.rest.v.copy(h.speed).sub(h.pace).clampLength(0, 8); if (h.age > 0) { const { half } = h, e = Math.exp(-0.69 * dt / half); h.rest.fade(dt, half); h.turn.slerp(_q.identity(), 1 - e); h.round *= e } h.age = Math.max(1, h.age + 1)
    const free = !g || h.share <= 0; if (free && h.rest.x.lengthSq() < 1e-7 && h.shrug.lengthSq() < 1e-7) { h.wrist.copy(W); h.speed.copy(h.pace); h.drawn.fromArray(G, i * 4 + 8); h.held = false; h.lack = h.swung = 0; return }
    const from = _from.copy(W).add(h.rest.x), to = _ankle.copy(from), S = _hip.fromArray(P, i * 3), L = this.len[i + 1] + this.len[i + 2], pole = this.elbow(p, h), k = free ? 0 : h.share
    _hand.copy(h.turn).multiply(_q.fromArray(G, i * 4 + 8)); if (this.len[i - 1] > 1e-4) this.collar(p, h, _x.copy(from).lerp(h.goal, h.lead), L + (h.gives - h.more) * h.lead, h.lead, dt)
    const line = _line.copy(W).sub(S).normalize(), side = _side.fromArray(P, i * 3 + 3).sub(S).addScaledVector(_a.set(0, 0, -1).applyQuaternion(_q.fromArray(G, i * 4)), 0.02 * L); line.copy(_x.fromArray(P, i * 3 + 6).sub(S.fromArray(P, i * 3))).normalize(); side.addScaledVector(line, -side.dot(line))
    if (!free) { this.settle(h, g!.palm, S, pole, dt); to.copy(_wristTo); if (k < 1) { to.lerpVectors(from, to, k); this.around(p, h, to, 4 * k * (1 - k)) } }
    const lack = this.fold(i, S, to, line, side, pole, k, h.round); h.swung = _round; this.set(p, i)
    // The turn of the hand. How far that is round from where the thumb is on the inside of the elbow, half of it is seen at the wrist and half at the elbow: there is no other bone for it.
    const f = _f.copy(_end).sub(_mid).normalize(), fore = _q.fromArray(G, i * 4 + 4), hand = free ? _hand : _hand.slerp(_s, smooth(0, 0.9, k)), rel = _r.copy(hand).multiply(_t.copy(fore).invert()), twist = 2 * Math.atan2(rel.x * f.x + rel.y * f.y + rel.z * f.z, rel.w), inner = _x.copy(S).sub(_mid), thumb = _d.copy(AHEAD).applyQuaternion(fore), has = Math.atan2(_e.crossVectors(inner.addScaledVector(f, -inner.dot(f)), thumb).dot(f), inner.dot(thumb))
    fore.premultiply(_r.setFromAxisAngle(f, (0.5 * wrapAngle(twist + has) - has) * (free ? clamp(h.rest.x.length() * 20) : k))).toArray(G, i * 4 + 4); hand.toArray(G, i * 4 + 8)
    W.fromArray(P, i * 3 + 6); h.speed.copy(W).sub(h.wrist).divideScalar(dt); h.wrist.copy(W); h.drawn.copy(hand); const nearer = lack * this.s < h.lack - 0.1 * dt; h.lack = lack * this.s
    // What it only just misses it still stretches for; from what is far off it lets go at once.
    h.more = free ? 0 : k > 0.85 ? clamp(h.more + (lack - 0.004) * 20 * dt, 0, 0.16) : h.more
    h.short = free || k < 1 || h.lack < 0.015 ? 0 : nearer ? h.short : h.short + dt * (1 + 20 * Math.max(0, h.lack / this.k - (this.slow ? 0.4 : 0.13))); if (h.short > (this.slow ? 1 : 0.2)) { h.lost = true; h.short = 0 } h.held = !free && k >= 1 && h.lack < 0.015; if (!free && k >= 1) this.seen.short = Math.max(this.seen.short, h.lack)
  }
  /** The collarbone goes with an arm that does not reach a place: up to 20 degrees. */
  private collar(p: BodyPose, h: Hand, to: Vector3, long: number, share: number, dt: number) {
    const i = h.first, J = _w.fromArray(p.P, i * 3 - 3), up = share && raise(J, _u.fromArray(p.P, i * 3), to, 0.965 * long, 0.35); h.shrug.lerp(up ? _v.copy(_axis).multiplyScalar(up * share) : _v.set(0, 0, 0), 1 - Math.exp(-20 * dt))
    const a = h.shrug.length(); if (a > 1e-4) turn(p, i - 1, i + 2, _q.setFromAxisAngle(_d.copy(h.shrug).divideScalar(a), a), J)
  }
  /** Where an elbow goes when its hand is there, in the model: out when the arm is up, down and out when it is ahead, back when it hangs. */
  private elbow(p: BodyPose, h: Hand) { const d = _a.copy(h.at).sub(_b.fromArray(p.P, h.first * 3)).normalize().applyQuaternion(_r.fromArray(p.G, B.chest * 4).invert()), up = Math.max(0, d.y), low = Math.max(0, -d.y); return _pole.set(h.side * (0.5 + 0.55 * up), -0.9 * (1 - up), -0.3 - 0.65 * low * low).applyQuaternion(_r.invert()) }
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
    if (round) { const T = _t0.copy(h.along); if (T.y * 1.2 - T.x * side + T.z * 0.3 < 0) T.negate(); _f1.copy(n).negate().addScaledVector(T, n.dot(T)).normalize(); _f0.crossVectors(T, _f1).normalize(); if ((h.anew ? _f0.y + 0.2 * _f0.z /* over a bar above him: away from him, both alike */ : _f0.dot(h.up)) < 0) _f0.negate(); h.up.copy(_f0) }
    else { _f0.copy(h.at).sub(S).setY(0).multiplyScalar(0.8).add(UP); _f0.addScaledVector(n, -_f0.dot(n)).normalize(); _f1.crossVectors(_f0, n).multiplyScalar(side) }
    if (palm === 'clip') { _s.copy(_hand); h.felt.copy(h.palm); _wristTo.copy(h.at).sub(_c.copy(h.felt).applyQuaternion(_s)); return }
    const first = h.anew, plane = h.grip!.kind === 'plane' && !(h.grip as Rungs).every, most = first ? 0.35 : (h.share < 1 || h.track.done < 1 ? 18 : 6 + 14 * clamp(h.lack / 0.03)) * dt, hook = palm === 'hook', flat = !round && palm !== 'fist'; h.anew = false; let was = Infinity
    // On the way there his shoulder counts from where it will be: as near as his arm is long. The closer the hand is the more it counts from where it is.
    const from = _x.copy(S); if (h.share < 1) { from.sub(h.at); from.multiplyScalar(lerp(Math.min(1, (0.97 * (this.len[h.first + 1] + this.len[h.first + 2]) + Math.abs(h.palm.x)) / (from.length() || 1)), 1, h.share * h.share)).add(h.at) }
    // Taking hold it looks round first how it could lie at all.
    if (first) { let spin = 0, tip = 0, swing = 0; ease.fill(0); for (let i = -3; i <= 3; i++) for (let j = 0; j < (flat ? 2 : 1); j++) for (let k = -1; k <= 1; k++) { ease[0] = hook ? Math.abs(i) * 0.5 : palm === 'fist' ? 0 : 0.7 * i; ease[1] = 0.6 * j; ease[2] = 0.8 * k; const x = this.strain(h, palm, from); if (x < was) { was = x; spin = ease[0]; tip = ease[1]; swing = ease[2] } } ease[0] = spin; ease[1] = tip; ease[2] = swing } was = this.strain(h, palm, from)
    // Then each of them goes to where it has least of it, as the slope to both sides and its bend tell: so it gets there without a tremble.
    for (let r = first ? 8 : 1; r > 0; r--) {
      for (let j = 0; j < 5; j++) { _step[j] = 0; if (j === 1 && round || palm === 'fist' && j < 2 || j > 2 && !plane) continue; const d = j > 2 ? 0.005 : 0.02, x = ease[j]; ease[j] = x + d; const a = this.strain(h, palm, from); ease[j] = x - d; const b = this.strain(h, palm, from); ease[j] = x; const far = j > 2 ? 0.25 * most : most; _step[j] = clamp(0.3 * (b - a) / d / Math.max((a + b - 2 * was) / (d * d), j > 2 ? 24 : 0.7), -far, far) }
      for (let j = 0; j < 5; j++) ease[j] = !j && palm === 'bar' ? wrapAngle(ease[0] + _step[0]) /* all the way round it, if need be */ : clamp(ease[j] + _step[j], hook && !j ? -0.2 : LEAST[j], hook && !j ? 2.5 : MOST[j]); was = this.strain(h, palm, from)
    }
    if (plane) h.at.addScaledVector(h.along, ease[3]).addScaledVector(UP, ease[4])
    // From how it is at rest, fingers out and palm down, to that.
    _m.makeBasis(_fingers, _inner, _d.crossVectors(_fingers, _inner)); _s.setFromRotationMatrix(_m); _m.makeBasis(_e.set(side, 0, 0), _u.set(0, -1, 0), _d.set(0, 0, -side)); _s.multiply(_r.setFromRotationMatrix(_m).invert()); if (palm === 'loose') { _s.slerp(_hand, 0.5); _wristTo.copy(h.at).sub(_c.copy(h.felt).applyQuaternion(_s)) } pole.copy(_elbowTo)
  }
  /** How ill at ease an arm is that lies in that way, by its wrist first of all. Leaves fingers, palm, wrist and elbow of it. */
  private strain(h: Hand, palm: Grip['palm'], S: Vector3) {
    const [spin, tip, swing, ahead, up] = h.ease, n = h.face, c = Math.cos(spin), s = Math.sin(spin), F = _fingers.copy(_f0).multiplyScalar(c).addScaledVector(_f1, s), N = _inner, i = h.first, l1 = this.len[i + 1], l2 = this.len[i + 2]; let x = Math.abs(h.palm.x), y = -h.palm.y, cost = 0
    if (palm === 'bar' || palm === 'hook') { N.crossVectors(F, _t0).multiplyScalar(h.side); if (palm === 'hook') { x *= lerp(1.45, 0.9, clamp(spin / 1.5)); y *= 0.5 } else cost += 0.05 * spin * spin }
    else if (palm === 'fist') { F.copy(n).negate(); N.copy(UP).negate().addScaledVector(F, F.y).normalize(); x *= 1.1; y = 0 }
    else { const k = clamp(tip / 0.4); N.copy(n).negate(); _v.copy(F); F.multiplyScalar(Math.cos(tip)).addScaledVector(N, Math.sin(tip)); N.multiplyScalar(Math.cos(tip)).addScaledVector(_v, -Math.sin(tip)); x *= 0.95 + 0.9 * k; y *= 0.5 - 0.3 * k; cost += 0.08 * spin * spin + 0.8 * (tip - (palm === 'brush' ? BRUSH : 0)) ** 2 }
    h.felt.set(x * h.side, -y, 0); const W = _wristTo.copy(h.at).addScaledVector(h.along, ahead).addScaledVector(UP, up).addScaledVector(F, -x).addScaledVector(N, -y), d = _v.copy(W).sub(S), far = d.length() || 1e-6, D = clamp(far, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); d.divideScalar(far)
    const p = _elbowTo.copy(_pole0).addScaledVector(d, -_pole0.dot(d)).normalize().applyAxisAngle(d, swing), cos = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sin = Math.sqrt(1 - cos * cos)
    // The forearm goes from the elbow to the wrist. At ease the thumb is on the inside of the elbow; from there a forearm turns by a quarter to either side, not more.
    const a = (D - cos * l1) / l2, b = sin * l1 / l2, f = _e.copy(d).multiplyScalar(a).addScaledVector(p, -b), inner = _u.copy(d).multiplyScalar(-b).addScaledVector(p, -a), T = _d.crossVectors(N, F).multiplyScalar(h.side), along = F.dot(f), turned = Math.acos(clamp(T.dot(inner) - T.dot(f) * F.dot(inner) / Math.max(0.05, 1 + along), -1, 1)), twist = Math.max(0, turned - 1)
    const bend = Math.acos(clamp(along, -1, 1)), over = Math.max(0, bend - 1.05), much = Math.max(0, bend - 1.3), lack = Math.max(0, far - 0.99 * (l1 + l2)) / (l1 + l2)
    // An elbow does not go into what his palm lies on.
    if (palm === 'flat' || palm === 'brush') { const in_ = Math.max(0, 0.22 - ((S.x + (d.x * cos + p.x * sin) * l1 - h.at.x) * n.x + (S.y + (d.y * cos + p.y * sin) * l1 - h.at.y) * n.y + (S.z + (d.z * cos + p.z * sin) * l1 - h.at.z) * n.z) / l1); cost += 6 * in_ * in_ }
    return cost + 12 * (ahead * ahead + up * up) + 0.35 * swing * swing + 1.5 * over * over + 6 * much * much + TWIST * twist * twist + 200 * lack * lack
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
