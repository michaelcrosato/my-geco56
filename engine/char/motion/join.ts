// Motion carried over a leap: when what drives a part of the body changes, only the new move runs from then on. The difference of place and
// speed of every joint to what was shown is kept and dies away like a spring that does not swing. So nothing is ever shown that lies
// between two moves, a cut in the middle of a cut is as clean as the first, and a tenth of the answer to a press is on the next picture.
// Climb does the same for his height over the ground, which leaps on every stair, and Round for a heading alone.
import { Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { lerp, smooth, wrapAngle } from '../../core/math'
import { STEP } from '../../core/time'
import { showing, type Cue } from './cue'
import { bodyOf } from './pairs'
import { PARTS, Pose, swivel, type Build, type Region } from './pose'

/** How sharp a join is: seconds for each metre the furthest joint has to go, and the least and the most of them; how many more for each metre that his hips have to be lifted, beyond a quarter: getting up is work; and for a heading that he has at once, seconds and seconds more for each radian, for somebody who only turns: whoever runs off that way takes a third less. */
export const JOIN = { metre: 0.2, least: 0.08, most: 0.25, rise: 0.4, round: [0.14, 0.1] }
/** Seconds in which he comes round to a heading so many radians away. haste: how much he wants to go there, 0..1 of a run. */
export const roundIn = (turn: number, haste: number) => (JOIN.round[0] + JOIN.round[1] * Math.abs(turn)) * (1 - 0.35 * haste)
/** Faster than this nothing is carried on: radians and metres a second. */
const SPIN = 15, DRIFT = 4
/** A spring that does not swing has lost all but a fiftieth of its way after 5.83 of its own times. */
const GONE = 5.83
const REGIONS: readonly Region[] = ['legs', 'trunk', 'armL', 'armR', 'head'], N = 22, _x = new Float32Array(3), _w = new Float32Array(3)
/** Which way and how far b has to be turned to become a, as one vector. */
function gap(a: Float32Array, b: Float32Array, i: number, out: Float32Array) {
  const o = i * 4, ax = a[o], ay = a[o + 1], az = a[o + 2], aw = a[o + 3], bx = -b[o], by = -b[o + 1], bz = -b[o + 2], bw = b[o + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz
  if (w < 0) { x = -x; y = -y; z = -z; w = -w } const s = Math.sqrt(x * x + y * y + z * z), k = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s; out[0] = x * k; out[1] = y * k; out[2] = z * k
}
const hold = (v: number, most: number) => v < -most ? -most : v > most ? most : v

/** A heading that he has at once, and is drawn on his way to. */
class Turn {
  /** Radians that he is still drawn off it, to his left, and how fast that changes. */ off = 0; private v = 0; private rate = 0
  /** It has leapt by so many radians to his left. */ turned(turn: number, seconds: number) { this.off = wrapAngle(this.off - turn); this.rate = GONE / seconds }
  /** A throw may already be aiming into the turn while his feet are still braking. */
  go(dt: number, lead = 0) {
    if (lead) this.rate = GONE / 0.21
    const y = this.rate
    if (!y) return 0
    const k = Math.exp(-y * dt), d = lead ? wrapAngle(this.off - lead) : this.off, c = this.v + d * y
    this.off = k * (d + c * dt); this.v = k * (this.v - c * y * dt)
    if (lead) this.off = wrapAngle(lead + this.off)
    else if (Math.abs(this.off) + 0.02 * Math.abs(this.v) < 1e-3) this.clear()
    return this.off
  }
  clear() { this.off = this.v = this.rate = 0 }
}

export class Join {
  /** What is left of the difference, and its speed: a turn for each bone, and the place of the hips. */ private readonly x = new Float32Array(N * 3 + 3); private readonly v = new Float32Array(N * 3 + 3)
  /** How fast it dies in each part; 0 when nothing is left. */ private readonly rate = new Float32Array(REGIONS.length)
  /** What was shown on the last frame and on the one before it, and how long that took. */ private last: Pose; private older: Pose; private took = 0; private shown = 0; /** Places of what was shown and of the source are worked out for this frame. */ private stood = false
  /** Size of the body against that of a grown person. */ private readonly tall: number
  constructor(body: Build) { this.last = new Pose(body); this.older = new Pose(body); this.tall = body.size.hip / 0.932 }
  /** Nothing has been shown yet, or it was forgotten. */ get fresh() { return !this.shown }
  /** Metres a second that the joins add to the fastest joint now. */ get speed() { let s = 0; for (let i = 0; i < N * 3; i += 3) s = Math.max(s, Math.abs(this.v[i]) + Math.abs(this.v[i + 1]) + Math.abs(this.v[i + 2])); return s }
  /**
   * What drives these parts has leapt. now: the new source on this frame. was: the same source as it would have been on the last one, dt ago.
   * seconds: until the difference is gone, else .2 for each metre the furthest joint of the part has to go. Call it before apply().
   */
  cut(parts: readonly Region[], now: Pose, was: Pose, dt: number, seconds?: number) {
    const { last, older, x, v } = this, go = this.shown > 1 && this.took > 0 && dt > 0; if (!this.shown || !parts.length) return; if (!this.stood) { last.stand(); was.stand(); this.stood = true }
    for (const part of parts) {
      let far = 0; const bones = PARTS[part]
      for (const i of bones) {
        gap(last.q, was.q, i, _x); const o = i * 3; x[o] = _x[0]; x[o + 1] = _x[1]; x[o + 2] = _x[2]; if (seconds === undefined) { const a = last.P[o] - was.P[o], b = last.P[o + 1] - was.P[o + 1], c = last.P[o + 2] - was.P[o + 2]; far = Math.max(far, Math.sqrt(a * a + b * b + c * c)) }
        if (go) { gap(last.q, older.q, i, _x); gap(now.q, was.q, i, _w); for (let j = 0; j < 3; j++) v[o + j] = hold(_x[j] / this.took - _w[j] / dt, SPIN) } else v[o] = v[o + 1] = v[o + 2] = 0
      }
      if (part === 'legs') { const o = N * 3, L = last.hip, W = was.hip, O = older.hip, H = now.hip; x[o] = L.x - W.x; x[o + 1] = L.y - W.y; x[o + 2] = L.z - W.z; v[o] = go ? hold((L.x - O.x) / this.took - (H.x - W.x) / dt, DRIFT) : 0; v[o + 1] = go ? hold((L.y - O.y) / this.took - (H.y - W.y) / dt, DRIFT) : 0; v[o + 2] = go ? hold((L.z - O.z) / this.took - (H.z - W.z) / dt, DRIFT) : 0 }
      const rise = part === 'legs' ? Math.max(0, (was.hip.y - last.hip.y) / this.tall - 0.25) : 0
      this.rate[REGIONS.indexOf(part)] = GONE / Math.max(0.01, seconds ?? Math.min(JOIN.most, Math.max(JOIN.least, far * JOIN.metre)) + rise * JOIN.rise)
    }
  }
  /** An idle gesture was laid over the pose afterwards. Keep it for the next
   * join, before the turn of the whole body, as with all the other sources. */
  remember(p: Pose) { this.last.copy(p); swivel(this.last.q, this.last.hip, -this.round.off) }
  /** The model has leapt in the world, by so many metres in its own axes: what was shown stays where it was. Before cut(), with the legs among the parts. */
  moved(x: number, y: number, z: number) { const a = this.last.hip, b = this.older.hip; a.x -= x; a.y -= y; a.z -= z; b.x -= x; b.y -= y; b.z -= z; this.stood = false }
  /** His heading, when he has another one at once: he comes round to it by himself, whatever his limbs do. Before moved(). */ readonly round = new Turn()
  /** Lays what is left of the differences over the new source, and remembers what comes out. */
  apply(p: Pose, elapsed: number, since = Infinity, lead = 0) {
    // A landing can occur at the very end of the frame. Velocity still spans the whole frame.
    const { x, v } = this, q = p.q, dt = Math.min(elapsed, since)
    for (let r = 0; r < REGIONS.length; r++) {
      const y = this.rate[r]; if (!y) continue; const bones = PARTS[REGIONS[r]], e = Math.exp(-y * dt); let left = 0
      for (let k = 0; k < bones.length + (r ? 0 : 1); k++) {
        const o = (k < bones.length ? bones[k] : N) * 3; for (let j = o; j < o + 3; j++) { const c = v[j] + x[j] * y; x[j] = e * (x[j] + c * dt); v[j] = e * (v[j] - c * y * dt); left = Math.max(left, Math.abs(x[j]) + Math.abs(v[j]) * 0.02) }
        if (k === bones.length) { p.hip.x += x[o]; p.hip.y += x[o + 1]; p.hip.z += x[o + 2]; continue }
        const a = x[o], b = x[o + 1], c = x[o + 2], l = Math.sqrt(a * a + b * b + c * c), s = l < 1e-6 ? 0.5 : Math.sin(l / 2) / l, X = a * s, Y = b * s, Z = c * s, W = Math.cos(l / 2), i = bones[k] * 4, qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3]
        q[i] = W * qx + X * qw + Y * qz - Z * qy; q[i + 1] = W * qy - X * qz + Y * qw + Z * qx; q[i + 2] = W * qz + X * qy - Y * qx + Z * qw; q[i + 3] = W * qw - X * qx - Y * qy - Z * qz
      }
      if (left < 2e-4) this.rate[r] = 0
    }
    const o = this.older; this.older = this.last; this.last = o.copy(p); this.took = elapsed; this.shown = Math.min(2, this.shown + 1); this.stood = false; swivel(q, p.hip, this.round.go(elapsed, lead))
  }
  clear() { this.shown = 0; this.rate.fill(0); this.x.fill(0); this.v.fill(0); this.round.clear() }
}

/** How soon he is as high as the ground after a stair, and after the foot or the top of a ramp, 1/s; and from how many metres down on he does not climb down but falls. */
const STAIR = 32, BEND = 12, DEEP = 0.22
/** Metres that the ground he is on takes him up in a step of the rules. */
const climbs = ({ floor: { out }, vel }: Cue) => -(out.x * vel.x + out.z * vel.z) / Math.max(0.3, out.y) * STEP
/**
 * The same for the way he goes up and down. Rules are on a stair at once, and go up a ramp from its first step on as fast as from there on;
 * a body gets there by and by. Counted in steps and drawn between two of them like his place, else he would drop by a whole stair for one picture.
 */
export class Climb {
  /** Metres that he is off his place because of stairs, and because of bends of the ground, each with its speed, how far he went up in that step, whether he falls, and steps since the last stair: by the end of the last step that was counted, and of the one after it. */
  private readonly was = new Float64Array(7); private readonly is = new Float64Array(7); private tick = -1; /** Gravity, m/s². */ pull = 22; /** On this picture he has nothing under his feet: off a deep step he falls like anybody, though by the rules he is down at once. */ drops = false
  constructor(private readonly tall: number) {}
  /** A step has been written down, and another one is over. */
  count(before: Cue, now: Cue) { this.go(before, now); this.was.set(this.is); this.tick = now.tick }
  /** How far he is off between the last two steps. */
  at(before: Cue, now: Cue, alpha: number) { const { was, is } = this; if (now.tick - this.tick > 1) was.fill(0); this.go(before, now); this.drops = is[5] > 0 || was[5] > 0 && lerp(was[0], is[0], alpha) > 0.01; return lerp(was[0] + was[2], is[0] + is[2], alpha) }
  private go(b: Cue, n: Cue) {
    const { was, is, tall } = this; if (n.still) was.fill(0); is.set(was); is[4] = NaN; is[6]++; if (n.on !== 'ground') is[5] = 0
    if (!n.still && b.on === 'ground' && n.on === 'ground') {
      const all = n.pos.y - b.pos.y, off = all - (climbs(b) + climbs(n)) / 2, stair = Math.abs(off) > 0.04 && (n.floor.host?.body?.kind ?? 'static') === 'static' ? off : 0
      is[0] = hold(is[0] - stair, 0.45); if (stair < -DEEP * Math.max(1, tall) && was[6] > 20 /* one alone: stairs are no deep steps, not for a goblin either */) { is[1] = 0; is[5] = 1 } if (stair) is[6] = 0; is[4] = all - stair; if (was[4] === was[4]) is[3] -= (is[4] - was[4]) / STEP
    }
    if (is[5]) { is[1] -= this.pull * STEP; is[0] += is[1] * STEP; if (is[0] <= 0) is[0] = is[1] = is[5] = 0 }
    for (let i = is[5] ? 2 : 0; i < 4; i += 2) { const w = (i ? BEND : STAIR) / Math.sqrt(tall), e = Math.exp(-w * STEP), q = is[i + 1] + w * is[i]; is[i] = (is[i] + q * STEP) * e; is[i + 1] = (is[i + 1] - w * q * STEP) * e }
  }
}

/**
 * The end of a fall. Rules look for the ground a whole step ahead of where they have just put him, and set him on it: in one step he comes down by up to three times as much as he falls in it. He is
 * drawn falling on as fast as he fell, until he is there himself, and what begins with a landing begins at that moment.
 */
export class Fall {
  /** ground: how high it is at a place, looked for from a height downwards, and which way it faces. */
  constructor(private readonly ground: (x: number, z: number, from: number) => { y: number; normal: Vector3 } | undefined) {}
  /** The step on which the rules have him down; how high he was before it, and how fast he falls, m/s. */ tick = -9; private from = 0; speed = 1; /** The moment he is down, in steps, as the clock counts them. */ private down = -9
  /** His flight as it was on the step before, and where he was in the round of his feet. */ readonly flew = showing(); phase = 0
  /** Height at impact. A moving support may already be lower by the time a boot reaches it. */
  floor = 0
  /** Speed the hands were preparing for just before contact. */
  expected = 0
  support?: Entity
  /** Where he came down; out of the ground there, and the landing for which that was looked for. */ private readonly spot = new Vector3(); readonly out = new Vector3(0, 1, 0); private felt = -9
  private base = 0
  /** The step on which a leap began that follows at once on this landing, and how high the rules had taken him by the moment at which his foot has pushed him off. */ private leapt = -9; private lag = 0
  get surface() {
    const e = this.support
    return this.floor + (e?.alive ? e.drawnAt.y - this.base : 0)
  }
  /** The same at a place close by, for whoever leaps again: up a slope the toe stands higher than his middle, down it lower. */
  under(x: number, z: number) { const { out: n, spot: p } = this; return this.surface - (n.x * (x - p.x) + n.z * (z - p.z)) / n.y }
  /** He has landed between these two. pull: gravity, m/s². */
  see(b: Cue, n: Cue, pull: number) {
    if (n.tick === this.tick) return
    const drop = Math.max(0, b.pos.y - n.pos.y)
    this.floor = n.pos.y; this.support = n.floor.host; this.spot.copy(n.pos as Vector3)
    this.base = this.support ? (this.support.parent ? this.support.place.y : this.support.pos.y) : 0
    this.tick = n.tick; this.from = b.pos.y; this.speed = Math.max(1, pull * STEP - b.vel.y, drop / (3 * STEP))
    // A pound can hit a raised surface on its first downward step, while the last cue still points up.
    if (b.body.name === 'pound') for (const j of n.jolts) if (j.kind === 'pound') this.speed = Math.max(this.speed, j.from.y)
    const L = b.landing
    this.expected = L && L.t < 0.1 && Math.abs(L.y - n.pos.y) < 0.08 && L.speed > 0 ? L.speed : this.speed
    this.down = n.tick - 1 + drop / this.speed / STEP; Object.assign(this.flew, b.body); this.phase = b.phase
  }
  /** A leap has begun before any picture could show him on the ground: he stands there all the same for as long as a foot needs to push him off, and catches up with the rules in the air. Counted in steps, and asked for the one that is drawn. */
  springs(b: Cue, n: Cue) {
    const { spot, out } = this; if (n.on !== 'air' || n.still) { this.leapt = -9; return } if (n.body.t < b.body.t || n.body.name !== b.body.name) this.leapt = n.body.move.rise !== undefined && b.on === 'ground' && this.flew.name !== 'pound' /* that has a way of its own to spring up again */ && n.tick - 1 - this.down < PUSH / STEP && n.tick - this.tick < 6 ? n.tick : -9
    if (this.leapt < 0) return
    // On a slope rules stop him where the first edge of his foot meets it, a little over the place under his middle, and as if it were level.
    if (this.felt !== this.tick) { this.felt = this.tick; const h = this.ground(spot.x, spot.z, this.floor + 0.3); if (h && h.normal.y > 0.7 && Math.abs(h.y - this.floor) < 0.3) { this.floor = h.y; out.copy(h.normal) } else out.copy(UP) }
    const off = this.down + PUSH / STEP - n.tick + 1; if (off > 0 && off <= 1) this.lag = lerp(b.pos.y, n.pos.y, off) - this.under(lerp(b.pos.x, n.pos.x, off), lerp(b.pos.z, n.pos.z, off))
  }
  /** Seconds since he was down, while such a leap is behind the rules; NaN: he is where they have him. */ late(n: Cue, alpha: number) { const t = this.since(n, alpha); return this.leapt > 0 && n.tick >= this.leapt && t < PUSH + CATCH ? t : NaN }
  /** Seconds since he was down, alpha of the way through a step; below 0: until he is. */ since(n: Cue, alpha: number) { return (n.tick - 1 + alpha - this.down) * STEP }
  /** Seconds since the last step of his flight was over. */ gone(n: Cue, alpha: number) { return (n.tick - this.tick + alpha) * STEP }
  /** Metres that he is over the place where the rules have him. */
  over(b: Cue, n: Cue, alpha: number) {
    const t = this.gone(n, alpha), late = this.late(n, alpha); if (late >= PUSH) return -this.lag * (1 - smooth(PUSH, PUSH + CATCH, late)); if (late >= 0) return this.under(lerp(b.pos.x, n.pos.x, alpha), lerp(b.pos.z, n.pos.z, alpha)) - lerp(b.pos.y, n.pos.y, alpha); if (n.still || !(t < 0.1)) return 0; const high = this.from - this.speed * t, y = lerp(b.pos.y, n.pos.y, alpha); return n.tick === this.tick ? Math.max(n.pos.y, high) - y : late < 0 ? Math.max(this.floor, high) - y : Math.max(0, high - y)
  }
}
/** Seconds that he stands between a landing and a leap at the least, and in which he catches up after that. */
const PUSH = 0.05, CATCH = 0.15

const _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/**
 * And for his heading alone, where a look has no joins of its own: creatures, models of a game's own, realistic people until poser.ts draws them. By the new rules whoever goes slowly turns
 * at once; in the picture he goes round by and by.
 */
export class Round {
  private readonly turn = new Turn(); /** Radians that the picture is off his heading. */ get off() { return this.turn.off } /** What the rules had turned him at once by the last picture, and the step in which that was. */ private known = 0; private at = -1
  /** Turns the body that is drawn, once it has been put between the last two steps. spun: what the rules have turned him at once, all together; tall: his size against that of a grown person, for long arms take longer. */
  lay(e: Entity, spun: number, tall: number, dt: number) {
    const by = spun - this.known, { turn } = this, { tick } = e.g.clock, q = e._ob.quaternion; this.known = spun; if (e._jump || e.parent || bodyOf(e)?.rider /* who rides is not put there anew for each picture, and goes round with what bears him */) turn.clear()
    else if (by) { this.at = tick; turn.turned(by, roundIn(wrapAngle(turn.off - by), 0.5) * Math.max(1, tall)) }
    if (!turn.off) return; if (this.at === tick) q.copy(e.quat); q.multiply(_q.setFromAxisAngle(UP, turn.go(dt)))
  }
}
