// What a body does because it has weight. It leans until gravity and its own push run through its feet; a stop carries the chest on; on the
// spot the head turns first, then the chest, then the hips; it breathes and looks at things. And six springs that all knocks share, so that a
// landing in the middle of a flinch goes on from where the body is. All of it lies over the clips and under the limbs: hips and trunk move,
// the feet stay where the pose has them, and limbs.ts bends the legs to that afterwards.
import { Quaternion, Vector3 } from 'three'
import { clamp, damp, wrapAngle } from '../../core/math'
import { after, fights, type Cue } from './cue'
import type { Care } from './halves'
import { B, flat, turn } from './limbs'
import type { V3 } from './move'
import type { BodyPose } from './pose'

/** Radians ahead, to his left, and round to his left; metres down; share of a tuck; share of arms out. */
export interface Six { bend: number; aside: number; twist: number; down: number; tuck: number; arms: number }
const six = (): Six => ({ bend: 0, aside: 0, twist: 0, down: 0, tuck: 0, arms: 0 })
/** They are worked out as a row of numbers, in this order: a frame makes nothing. */
const BEND = 0, ASIDE = 1, TWIST = 2, DOWN = 3, TUCK = 4, ARMS = 5, N = 6, row = (o: Six, to = new Float64Array(N)) => { to[BEND] = o.bend; to[ASIDE] = o.aside; to[TWIST] = o.twist; to[DOWN] = o.down; to[TUCK] = o.tuck; to[ARMS] = o.arms; return to }
/** All six swing 3.2 times a second and lose most of it in one swing. A push of 1 / PEAK a second carries one of them as far as 1. */
const TURNS = 2 * Math.PI * 3.2, LOSS = 0.55, ROUND = TURNS * Math.sqrt(1 - LOSS * LOSS), PEAK = Math.exp(-LOSS * Math.acos(LOSS) / Math.sqrt(1 - LOSS * LOSS)) / TURNS
/** As far as they may go, all knocks together. */
const LEAST = row({ bend: -0.45, aside: -0.45, twist: -0.6, down: -0.05, tuck: 0, arms: 0 }), MOST = row({ bend: 0.8, aside: 0.45, twist: 0.6, down: 0.4, tuck: 1, arms: 1 })
/** Who hangs by his hands alone is a pendulum under them: so fast, in radians a second, and so soon at rest. His legs go on by this share beyond the rest of him. */
const HANGS = 4.4, CALMS = 0.22, WHIP = 0.4
/** How far each kind of knock carries them. ahead, aside: the way it pushes him, 0..1; speed: how fast he fell. */
const KNOCKS: Record<string, (power: number, ahead: number, aside: number, speed: number, to: Six) => void> = {
  jump: (_p, _a, _s, _v, o) => { o.bend = -0.1; o.arms = 0.35 },
  // The hips go on down as fast as he fell, until the legs catch them.
  land: (p, _a, _s, v, o) => { o.down = PEAK * Math.min(v, 14); o.bend = 0.06 + 0.3 * Math.min(p, 1.2); o.arms = 0.12 + 0.35 * Math.min(p, 1) },
  pound: (_p, _a, _s, _v, o) => { o.down = 0.4; o.bend = 0.5; o.arms = 0.5 },
  rise: (p, _a, _s, _v, o) => { o.down = 0.12 * p; o.bend = 0.12 * p },
  // A blow takes the chest along, turns the side away that it meets, and buckles the knees a little.
  hit: (p, a, s, v, o) => { const k = Math.min(0.5, 0.14 + 0.9 * p); o.bend = a * k; o.aside = s * k; o.twist = 0.7 * s * k + 0.2 * k; o.down = (0.12 + 0.05 * v) * k; o.arms = 0.6 * k },
  // His head stops, all else comes after it: chin down, shoulders up.
  bump: (p, _a, _s, _v, o) => { o.bend = 0.34 * p; o.down = 0.05 * p; o.tuck = 0.5 * p; o.arms = 0.3 * p },
  // His toes are held, all else goes on.
  trip: (p, _a, _s, _v, o) => { o.bend = 0.4 * p; o.down = 0.1 * p; o.arms = 0.5 * p },
  // Work: a push with a hand, weight hung on a lever, something heavy that comes off the ground, a swing back and a throw.
  press: (p, _a, _s, _v, o) => { o.bend = 0.12 * p; o.down = 0.04 * p },
  pull: (p, _a, _s, _v, o) => { o.bend = -0.14 * p; o.down = 0.1 * p; o.twist = 0.12 * p },
  heave: (p, _a, _s, _v, o) => { o.bend = 0.12 * p; o.down = 0.14 * p },
  // Down to something on the ground, in passing.
  scoop: (p, _a, _s, _v, o) => { o.bend = 0.75 * p; o.down = 0.34 * p },
  back: (p, _a, _s, _v, o) => { o.bend = -0.28 * p; o.down = 0.06 * p },
  throw: (p, _a, _s, _v, o) => { o.bend = 0.5 * p; o.down = 0.12 * p },
  brace: (p, a, s, _v, o) => { o.bend = -a * p; o.aside = -s * p; o.down = 0.1 * p; o.arms = p },
}

export class Springs {
  /** Radians that he hangs back, and to his right, under his hands, and how fast that changes. */ private readonly sway = new Float64Array(4)
  /** What habits lay over them on this frame. It is used once and then forgotten. */ readonly laid = six()
  /** Where the six are, how fast they go, where head and arms have them, a moment later, and what is drawn of them. */ private readonly x = row(six()); private readonly v = row(six()); private readonly late = row(six()); private readonly drawn = row(six())
  private readonly kick = six(); private readonly kicks = row(six()); private heard = -1
  /** Radians he leans ahead and to his left. */ private ahead = 0; private side = 0
  /** Fastest since he began to brake, and his speed on the last frame. */ private top = 0; private paced = 0; /** Which way that was: ahead and to his left, -1..1. */ private went = 1; private wide = 0; private readonly floor = new Vector3()
  /** Radians his hips are behind his heading, how fast that changes, and how many of them chest and head have taken up: their way ahead of the hips is a turn as well, and no leap. */ private behind = 0; private turning = 0; private led = 0; private yaw = NaN; private host: unknown = null; private hostYaw = 0
  /** How high the pose had his hips on the last frame, seconds since he went, and metres that they have yet to come up since he stopped. */ private high = NaN; private stopped = 9; private sits = 0
  /** Bones of the spine that this body has. */ private spine: number[] = []
  /** Share of what weight does that is not in the recording already. */ private own = 1
  /** How steep it is where he goes, as he leans into it. */ private hill = 0
  /** Both palms are on a wall that he runs into, by this share: they take the stop, and his face stays off it. For this frame, and then forgotten. far: metres to it, ahead of his feet; deep: those from the joint of his head to his nose. */ caught = 0; far = 0; deep = 0.14
  /** Where habits have him look on this frame, and how much of the way there he turns: used once and then forgotten, and only if the rules name nothing. */ readonly eyes = new Vector3(); heed = 0
  /** Radians that his eyes are ahead of his head, to his left and down. */ readonly glance = { left: 0, down: 0 }
  /** Is his breath to be seen? */ breathes = true
  /** How far his chest turns with his head: hardly, while he pulls something with both hands and looks where he goes. */ private chest = 0.2
  private look = 0; private pitch = 0; private breath: number; private effort = 0
  /** Does he shift his weight and look about him while he stands? Whoever has a habit for that in its place says no. */ lives = true; /** Seconds, other ones for everybody; how much of it shows; and the leg he rests on, -1 to 1 his left one. */ private age: number; private rests = 0; private leg = 0
  /** who: his number in the world. Where his breath begins goes by it and not by dice: everybody in a shared world sees the same. */ constructor(who = 0) { this.breath = (who * 0.618034 % 1) * 6.283; this.age = this.breath * 17 }

  /** A knock of some kind. from: the speed it met him with, m/s, in the world. */
  push(kind: string, power: number, from: V3) {
    const o = this.kick, s = Math.sin(this.yaw || 0), c = Math.cos(this.yaw || 0), far = flat(from.x, from.z) || 1, far2 = Math.min(1, far) / far; o.bend = o.aside = o.twist = o.down = o.tuck = o.arms = 0
    KNOCKS[kind]?.(power, (from.x * s + from.z * c) * far2, (from.x * c - from.z * s) * far2, Math.abs(from.y), o); row(o, this.kicks); const own = kind === 'hit' ? Math.max(0.85, this.own) /* no recording knows where it came from */ : this.own; for (let i = 0; i < N; i++) this.v[i] += (i === DOWN && this.own < 1 ? 0 /* how low it goes is recorded */ : own) * this.kicks[i] / PEAK
  }
  /** Where the six are. */ get six(): Six { const x = this.x; return { bend: x[BEND], aside: x[ASIDE], twist: x[TWIST], down: x[DOWN], tuck: x[TUCK], arms: x[ARMS] } }
  clear() { this.sway.fill(0); this.x.fill(0); this.v.fill(0); this.late.fill(0); this.ahead = this.side = this.top = this.behind = this.turning = this.led = this.look = this.pitch = this.effort = this.sits = this.stoops = this.rests = this.hill = 0; this.yaw = this.high = NaN; this.heard = -1; this.floor.set(0, 0, 0) }

  /** He has another heading at once, so many radians to his left. join.ts turns him there; how he leans in the world stays. */
  turned(turn: number) {
    const s = Math.sin(turn), c = Math.cos(turn), a = this.ahead; this.yaw = wrapAngle(this.yaw + turn); this.ahead = a * c + this.side * s; this.side = this.side * c - a * s; const w = this.sway; for (let i = 0; i < 4; i += 2) { const b = w[i]; w[i] = b * c + w[i + 1] * s; w[i + 1] = w[i + 1] * c - b * s }
    for (let k = 0; k < 3; k++) { const l = k ? k > 1 ? this.late : this.v : this.x, b = l[BEND]; l[BEND] = b * c + l[ASIDE] * s; l[ASIDE] = l[ASIDE] * c - b * s }
  }
  /** Before the limbs. on: what he is on by the moment that is drawn: a landing is felt when he is down. since: seconds since contact, negative while a queued rebound is still on its way down. round: radians that he has yet to come round to a heading he has at once. */
  apply(p: BodyPose, now: Cue, dt: number, care: Care, on = now.on, since = Infinity, round = 0) {
    if (care > 1) { if (this.yaw === this.yaw) this.clear(); return }
    const { x, late, laid, drawn: o } = this, { at, P } = p, yaw = Math.atan2(at[8], at[10]), tall = p.size.hip / 0.932, pace = flat(now.vel.x, now.vel.z), { holds: h } = now, rides = now.on === 'hold' && !!h.footL && !!h.footR && !h.handL && !h.handR /* a rail */, stands = now.on === 'ground' || rides
    // A recording of all of him, a blow or a hard landing say, has his weight in it already.
    const { clip, stance } = now.body.move.look; this.own = stands && !rides && (clip || stance) && !now.going && now.body.name !== 'crouch' ? 0.35 : 1; for (const a of now.plays) if (!a.ending && a.upper < 0.5) this.own = 0.35
    this.follow(now, yaw, pace, dt); if (this.heard < 0) for (const j of now.jolts) this.heard = Math.max(this.heard, j.n); let left = dt; if (since >= 0 && on === now.on) for (let j; (j = after(now, this.heard)); this.heard = j.n) { if (since < left) { this.swing(left - since); left = since } this.push(j.kind, j.power, j.from) }
    this.weigh(now, pace, stands, dt); this.hangs(p, now, dt); const sits = this.rise(P[1], now, dt)

    const soon = 1 - Math.exp(-dt / 0.05), held = now.holds.handL || now.holds.handR ? 0.5 : 1; this.swing(left)
    // Uphill he leans into it, downhill he sits back, unless a habit has him do so already.
    this.hill = damp(this.hill, stands && now.going && !laid.bend ? clamp(now.floor.grade, -0.9, 0.9) * clamp(pace / 2.4, 0.4, 1) : 0, 6, dt); if (Math.abs(this.hill) > 1e-3) laid.bend += (this.hill > 0 ? 0.22 : 0.18) * this.hill
    row(laid, o); laid.bend = laid.aside = laid.twist = laid.down = laid.tuck = laid.arms = 0; for (let i = 0; i < N; i++) { late[i] += (x[i] - late[i]) * soon; o[i] = clamp(x[i] * held + o[i], LEAST[i], MOST[i]) }

    // Hips and all above them: behind his heading, leaning about the feet, sinking. The feet stay.
    if (this.behind) turn(p, 0, 21, _q.setFromAxisAngle(Y, -this.behind), _o.set(0, 0, 0));
    if (Math.abs(this.ahead) + Math.abs(this.side) > 1e-4) this.rock(p, bow(_q, this.ahead, this.side, 0), _o.set(0, 0, 0)); this.rock(p, bow(_q, 0.25 * o[BEND], 0.25 * o[ASIDE], 0.15 * o[TWIST]), _o.fromArray(P, 0))
    this.shift(p, now, dt); const low = o[DOWN] * (now.going ? 0.6 : 1) * tall + sits; for (let i = 0; i < B.thighL; i++) P[i * 3 + 1] -= low; P[B.thighL * 3 + 1] -= low; P[B.thighR * 3 + 1] -= low;
    // The trunk by itself, joint by joint. Head and arms come a moment later, and the head keeps itself level.
    const { spine } = this, behind = this.led += (clamp(this.behind + round, -1.2, 1.2) - this.led) * (1 - Math.exp(-dt / 0.03)); if (!spine.length) for (let i = B.spine; i <= B.chest; i++) if (_o.fromArray(P, i * 3).distanceTo(_v.fromArray(P, i * 3 - 3)) > 1e-4) spine.push(i); const n = spine.length, lungs = this.breathe(pace, tall, dt); this.gaze(p, now, yaw, dt)
    for (const i of spine) turn(p, i, B.handR, bow(_q, (0.75 * o[BEND] + lungs) / n, (0.75 * o[ASIDE] - 0.022 * this.leg) / n, (0.85 * o[TWIST] + 0.35 * behind + this.chest * this.look) / n), _o.fromArray(P, i * 3))
    const bend = (late[BEND] - x[BEND]) * held, aside = (late[ASIDE] - x[ASIDE]) * held, twist = (late[TWIST] - x[TWIST]) * held, out = clamp(o[ARMS] + (late[ARMS] - x[ARMS]) * held)
    // A change of heading happens before the body has come round to it. Keep
    // the nod about the same axis as the face, including on a half-turn.
    const pitch = 0.8 * this.pitch, ahead = pitch * Math.cos(round), across = pitch * Math.sin(round)
    for (let i = B.neck; i <= B.head; i++) { const k = i === B.neck ? 0.4 : 0.6; turn(p, i, B.head, bow(_q, k * (bend - 0.45 * o[BEND] - lungs + ahead), k * (aside - 0.45 * o[ASIDE] - 0.7 * this.side /* his eyes stay level in a turn */ + 0.045 * this.leg - across), k * (twist + 0.35 * behind + 0.8 * this.look)), _o.fromArray(P, i * 3)) }
    for (let i = B.armL; i <= B.armR; i += B.armR - B.armL) turn(p, i, i + 2, bow(_q, 0.8 * bend, i === B.armL ? -out : out, 0), _o.fromArray(P, i * 3))
    if (!stands && o[TUCK] > 0) for (let i = B.footL; i <= B.footR; i += B.footR - B.footL) { const y = 0.35 * o[TUCK] * (P[1] - P[i * 3 + 1]); P[i * 3 + 1] += y; P[i * 3 + 4] += y }
    if (this.caught || this.reared) this.rears(p, dt)
  }
  /** His trunk comes up from the hips until his face is off the wall before him, and leans in again by and by. */ private reared = 0
  private rears(p: BodyPose, dt: number) {
    const { P } = p, h = B.head * 3, over = P[h + 2] + this.deep - this.far, need = this.caught * (over + Math.sqrt(over * over + 2e-3)) / (P[h + 1] - P[1]), a = this.reared = Math.min(0.55, Math.max(need, this.reared * Math.exp(-9 * dt))); this.caught = 0; if (a < 1e-3) this.reared = 0
    for (const i of this.spine) turn(p, i, B.handR, bow(_q, -a / this.spine.length, 0, 0), _o.fromArray(P, i * 3))
  }
  /** The six go on, worked out exactly for whatever time has passed. */
  private swing(dt: number) { const { x, v } = this, e = Math.exp(-LOSS * TURNS * dt), c = Math.cos(ROUND * dt), s = Math.sin(ROUND * dt) / ROUND; for (let i = 0; i < N; i++) { const a = x[i], b = v[i]; x[i] = clamp(e * (a * c + (b + LOSS * TURNS * a) * s), LEAST[i], MOST[i]); v[i] = e * (b * c - (LOSS * TURNS * b + TURNS * TURNS * a) * s) } }
  /** Under something low his chest goes down first and then his knees give way, while his face stays up and his arms go on as they did. roof: metres over his feet; crown: those from the joint of his head to the top of it; pace: m/s, for whoever is fast has less time. */
  stoop(p: BodyPose, roof: number, crown: number, pace: number, dt: number) {
    const { P } = p, h = B.head * 3, to = roof < Infinity ? Math.max(0, this.upright - roof + 0.03 * p.size.hip) : 0; this.stoops += (to - this.stoops) * (1 - Math.exp(-(to > this.stoops ? clamp(7 * pace, 9, 36) : 9) * dt)); if (this.stoops < 2e-3) { this.stoops = 0; return }
    const most = this.upright - this.stoops, over = P[h + 1] + crown - most, need = (over + Math.sqrt(over * over + 4e-4)) / 2, dy = P[h + 1] - P[1], dz = P[h + 2] - P[2], long = Math.sqrt(dy * dy + dz * dz), now = Math.atan2(dz, dy), bend = clamp((Math.acos(clamp((dy - 0.75 * need) / long, 0.3, 1)) - Math.abs(now)) / 0.74, 0, 1.4), n = this.spine.length
    this.rock(p, bow(_q, 0.35 * bend, 0, 0), _o.fromArray(P, 0)); for (const i of this.spine) turn(p, i, B.handR, bow(_q, 0.65 * bend / n, 0, 0), _o.fromArray(P, i * 3)); for (let i = B.neck; i <= B.head; i++) turn(p, i, B.head, bow(_q, -0.42 * bend, 0, 0), _o.fromArray(P, i * 3))
    for (let i = B.armL; i <= B.armR; i += B.armR - B.armL) turn(p, i, i + 2, bow(_q, -0.45 * bend, 0, 0), _o.fromArray(P, i * 3))
    // What is still too high the legs have to give, and so that he does not fall over his toes the hips go back.
    const sink = clamp(P[h + 1] + crown - most, 0, 0.42 * p.size.hip), back = 0.2 * (P[h + 2] - P[2] - dz); for (let i = 0; i < B.thighL; i++) { P[i * 3 + 1] -= sink; P[i * 3 + 2] -= back } for (let i = B.thighL; i <= B.thighR; i += B.thighR - B.thighL) { P[i * 3 + 1] -= sink; P[i * 3 + 2] -= back }
  }
  /** Metres to the top of his head when he stands upright, and how many of them he takes off for what is over him. */ upright = 0; private stoops = 0
  /** Turns hips, trunk, arms and head about a place, and takes only the places of the hip joints along. */
  private rock(p: BodyPose, q: Quaternion, about: Vector3) { turn(p, 0, B.handR, q, about); for (let i = B.thighL; i <= B.thighR; i += B.thighR - B.thighL) _v.fromArray(p.P, i * 3).sub(about).applyQuaternion(q).add(about).toArray(p.P, i * 3) }
  /** How far the hips are behind his heading. Only on the spot: who goes turns as one. A floor that turns takes his hips along. */
  private follow(now: Cue, yaw: number, pace: number, dt: number) {
    const h = now.floor.host, m = h?._ob.quaternion, on = m ? Math.atan2(2 * (m.x * m.z + m.w * m.y), 1 - 2 * (m.x * m.x + m.y * m.y)) : 0
    if (this.yaw === this.yaw && !now.still) this.behind = clamp(this.behind + (wrapAngle(yaw - this.yaw) - (h && h === this.host ? wrapAngle(on - this.hostYaw) : 0)) * clamp(1.5 - pace), -1.05, 1.05)
    this.yaw = yaw; this.host = h; this.hostYaw = on
    const y = 1.678 / 0.06, e = Math.exp(-y * dt), c = this.turning + this.behind * y; this.behind = e * (this.behind + c * dt); this.turning = e * (this.turning - c * y * dt); if (Math.abs(this.behind) + Math.abs(this.turning) < 1e-4) this.behind = this.turning = 0
  }
  /** Leaning into what pushes him, and the chest that goes on when he stops. */
  private weigh(now: Cue, pace: number, stands: boolean, dt: number) {
    // Brace against the turn while throwing. A ball follows one shoulder, a box needs both level.
    // At a door he has a hold: a quick step aside does not tip him over the leaf that comes.
    const cast = now.job?.name === 'toss', own = this.own * (cast ? 0.12 : now.job?.name === 'door' ? 0.3 : 1)
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = now.floor.push, u = now.push, soft = u.x * now.vel.x + u.z * now.vel.z > 0 ? clamp(pace / 1.6) : 1, k = 1 - Math.exp(-10 * dt), w = now.wind, into = -(w.x * s + w.z * c), over = -(w.x * c - w.z * s), to = stands ? own * (clamp(tips(u.x * s + u.z * c, soft, f.x * s + f.z * c), -0.21, 0.297 * soft) + clamp(0.05 * into + 0.13 * fights(now), -0.2, 0.4)) : 0
    // He comes up again faster than he leans back.
    const by = cast ? 1 - Math.exp(-21 * dt) : k
    const ahead = to + (cast && now.load?.hold === 'one' ? now.load.b.arm < 0.5 ? 0.02 : 0.075 : 0)
    this.ahead += (ahead - this.ahead) * (!cast && this.ahead < Math.min(0, to) ? 1 - Math.exp(-16 * dt) : by)
    this.side += ((stands ? own * (clamp(tips(u.x * c - u.z * s, soft, f.x * c - f.z * s), -0.35, 0.35) + clamp(0.045 * over, -0.26, 0.26)) : 0) - this.side) * by
    // A floor that starts or stops under him takes the feet first.
    const jx = f.x - this.floor.x, jz = f.z - this.floor.z, jerk = flat(jx, jz); if (jerk > 3) this.push('brace', Math.min(0.3, 0.015 * jerk), _v.set(jx, 0, jz)); if (Math.abs(f.y - this.floor.y) > 2) this.push('rise', clamp(0.05 * (f.y - this.floor.y), -0.3, 0.9), _v.set(0, 0, 0)); this.floor.copy(f as Vector3)
    // His feet stop, his chest goes on: from the last two fifths of the braking, so that it is furthest when he stands.
    if (!stands || now.asked > pace - 0.3 && pace > 0.3 || pace > this.top) this.top = pace; else if (this.top > 2) { const lost = Math.min(this.paced, 0.4 * this.top) - pace; if (lost > 0) { const by = 0.18 * own * (1 - 0.75 * this.caught) * lost / PEAK; this.v[BEND] += by * this.went; this.v[ASIDE] += by * this.wide; this.v[DOWN] += 0.008 * own * lost / PEAK } } this.paced = pace
    if (pace > 0.8) { this.went = (now.vel.x * s + now.vel.z * c) / pace; this.wide = (now.vel.x * c - now.vel.z * s) / pace }
  }
  /** Hands that take hold stop him and the rest swings on. Pressing up on
   * a ledge already carries the body over the lip in the pose itself. */
  private hangs(p: BodyPose, now: Cue, dt: number) {
    const w = this.sway, h = now.holds, { like, look } = now.body.move, on = (now.on === 'hold' || like === 'glide') && (h.handL || h.handR) && !h.footL && !h.footR && look.stance !== 'clamber' && look.about === undefined; if (!on) { const e = Math.exp(-14 * dt); for (let i = 0; i < 4; i++) w[i] *= e; if (Math.abs(w[0]) + Math.abs(w[1]) < 1e-3) return }
    else { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), ax = now.push.x, az = now.push.z, { x: vx, z: vz } = now.vel, e = Math.exp(-CALMS * HANGS * dt), r = HANGS * Math.sqrt(1 - CALMS * CALMS), k = Math.cos(r * dt), l = Math.sin(r * dt) / r; for (let i = 0; i < 2; i++) { const to = (i ? ax * c - az * s : ax * s + az * c) / 28 + 0.04 * (i ? vx * c - vz * s : vx * s + vz * c) /* the wind */, a = w[i] - to, b = w[i + 2]; w[i] = clamp(to + e * (a * k + (b + CALMS * HANGS * a) * l), -0.65, 0.65); w[i + 2] = e * (b * k - (CALMS * HANGS * b + HANGS * HANGS * a) * l) } }
    // Under closely spaced rungs the knees can swing further than
    // a large helmet. Keep the follow-through of the legs below.
    const share = now.body.name === 'bars' && p.size.hip < 0.55 * p.size.shoulder ? 0.32 : 1
    turn(p, 0, 21, bow(_q, share * w[0], share * w[1], 0), _o.set(0, p.size.shoulder + 0.95 * p.size.handL, 0)); bow(_q, WHIP * w[0], WHIP * w[1], 0); for (let i = B.thighL; i <= B.thighR; i += B.thighR - B.thighL) turn(p, i, i + 3, _q, _o.fromArray(p.P, i * 3))
  }
  /** Who stops stands up by and by, however soon the pose has him upright: metres that his hips have yet to come up. */
  private rise(y: number, now: Cue, dt: number) { const up = y - this.high; this.high = y; this.stopped = now.going ? 0 : this.stopped + dt; if (up > 0 && this.stopped > 0 && this.stopped < 0.4 && now.body.name === 'go') this.sits += up; return this.sits *= Math.exp(-9 * dt) }
  /** Whoever stands rests on one leg and then on the other: his hips go over it, that side of them comes up, and his chest leans against that. */
  private shift(p: BodyPose, now: Cue, dt: number) {
    const { P } = p, calm = this.lives && this.own === 1 && now.on === 'ground' && !now.going && now.body.name === 'go' && !now.plays.length && !now.job && now.tall > 0.9 && !this.laid.aside; this.age += dt; this.rests = damp(this.rests, +calm, calm ? 1.2 : 7, dt); if (this.rests < 1e-3) { this.leg = 0; return }
    const t = this.age, w = 2.4 * Math.sin(t * 0.98) + 0.9 * Math.sin(t * 0.587 + 1), x = this.leg = this.rests * w / Math.sqrt(1 + w * w); this.rock(p, bow(_q, 0, -0.03 * x, 0.035 * x), _o.fromArray(P, 0)); const far = 0.026 * x * p.size.hip / 0.932; for (let i = 0; i <= B.thighL; i++) P[i * 3] += far; P[B.thighR * 3] += far
  }
  /** A look to one side, now and then: radians to his left. */
  private about() { const n = Math.floor(this.age / 4.4), t = this.age - n * 4.4, a = dice(n), b = dice(n + 0.37); return this.rests * (t > 1.6 * a && t < 1.6 * a + 0.9 + 1.2 * b ? (b < 0.5 ? -1 : 1) * (0.2 + 0.3 * a) : 0) }
  /** Radians the chest is lifted by a breath: deeper and quicker after twelve seconds of running. */
  private breathe(pace: number, tall: number, dt: number) { this.effort = damp(this.effort, clamp((pace / (6 * Math.sqrt(tall))) ** 2), 1 / 6, dt); this.breath = (this.breath + (1.6 + 2.4 * this.effort) * dt) % 6.2831853; return this.breathes ? -(0.034 + 0.02 * this.effort) * Math.sin(this.breath) : 0 }
  /** Chest, neck and head turn to what he looks at, unless that is behind him; else to where he is going, and about him while he stands. */
  private gaze(p: BodyPose, now: Cue, yaw: number, dt: number) {
    let to = now.going ? clamp(0.09 * now.turn, -0.35, 0.35) : this.about(), up = 0; const at = now.look ?? (this.heed > 0 ? this.eyes : undefined), much = now.look ? 1 : this.heed; this.heed = 0; if (at) { const e = p.at, i = B.head * 3, x = p.P[i], y = p.P[i + 1] + 0.08 * p.size.hip, z = p.P[i + 2]; _v.set(at.x - (e[0] * x + e[4] * y + e[8] * z + e[12]), at.y - (e[1] * x + e[5] * y + e[9] * z + e[13]), at.z - (e[2] * x + e[6] * y + e[10] * z + e[14])); const a = wrapAngle(Math.atan2(_v.x, _v.z) - yaw); if (Math.abs(a) < 2.2) { to = clamp(a, -1.25, 1.25) * much; up = clamp(-Math.atan2(_v.y, flat(_v.x, _v.z)), -0.6, 0.6) * much } }
    this.chest = damp(this.chest, now.body.name === 'pull' ? 0.03 : 0.2, 8, dt); this.look = damp(this.look, to, 7, dt); this.pitch = damp(this.pitch, up, 10, dt); this.glance.left = clamp(to - this.look, -0.5, 0.5); this.glance.down = clamp(up - this.pitch, -0.35, 0.35)
  }
}
/** How far what pushes him tips him over, in radians: his own legs, a share of them, and the floor. */ const tips = (own: number, share: number, floor: number) => share * Math.atan(own / 20) + Math.atan(floor / 20)
/** A number from 0 to 1 that looks like chance and is the same for the same n. */ const dice = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) }
const _o = new Vector3(), _v = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
/** A turn ahead, to his left, and round to his left. */
const bow = (q: Quaternion, ahead: number, left: number, round: number) => q.setFromAxisAngle(Y, round).multiply(_r.setFromAxisAngle(X, ahead)).multiply(_r.setFromAxisAngle(Z, -left))
