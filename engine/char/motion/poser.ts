// The poser: the order in which a frame makes a pose, and how much care it takes for whom. What drives the legs, the trunk, each arm and the
// head is found first: going, standing, the clip or the stance of his move, what play() shows over it. Each part shows one of them, at the
// moment between two steps that is drawn. Where one of them has leapt, a join carries the motion on (join.ts); then springs, then the hips,
// feet and hands on what they hold (limbs.ts); then the bones, once. Nothing here is a rule, and nothing leads back to one.
import { Quaternion, Vector3, type Object3D } from 'three'
import { angleTo, clamp, damp, lerp, smooth, wrapAngle, yawOf } from '../../core/math'
import { STEP } from '../../core/time'
import type { Action, Rig } from '../anim'
import type { Character } from '../character'
import { Perch } from '../perch'
import { FINGERS, Repertoire, type Table } from './clips'
import { Blow } from './blow'
import { AT_ONCE, copy, fights, headwind, Note, show, type Cue, type Hold, type Showing } from './cue'
import { leggy, limpOf, paceOf, stepsAt } from './drive'
import { Legs, rowsFor, WAYS } from './gaits'
import { Habits } from './habits'
import { Hair } from './hair'
import { Aloft } from './aloft'
import { Cape } from '../cape'
import { Mantle } from '../mantle'
import { Sway } from '../flesh/sway'
import type { Care, Look } from './halves'
import { Climb, Fall, Join, roundIn } from './join'
import { gripOn } from './knobs'
import { HELP } from './law'
import { gripDrawn, Limbs, palmsOf, turn, wayDrawn } from './limbs'
import { allMoves, stanceOf, type Grip, type LimbName, type MoveLook, type Palm, type Rungs, type V3 } from './move'
import { B, bear, Build, type BodyPose, flatten, norm, PARTS, Pose, reach, roll, sample, sampleHip, type Region } from './pose'
import type { Runner } from './runner'
import { ShowToday } from './show-today'
import { Springs } from './springs'
import { Reels, Steel } from './steel'
import { Tool, type Works } from './tool'
import { Hands, Posture, SHUFFLE, STANCES, strike } from './stances'
import { Traces } from './traces'

/** For tests and for the skeleton view, about the last frame. Metres and seconds. */
export interface Seen {
  /** Way a foot that is down has slid since it came down, and how deep a sole is under the floor. */ slip: number; under: number
  /** What a hand lacks to its hold. */ short: number
  held: Record<LimbName, boolean>
  /** Radians a second that joins add to the fastest joint. */ leap: number
}

const REGIONS: readonly Region[] = ['legs', 'trunk', 'armL', 'armR', 'head'], LEGS = 1, TRUNK = 2, ARM_L = 4, ARM_R = 8, HEAD = 16, ALL = 31, UPPER = 30
/** Clips that were recorded for the left hand. All others work with the right one, push off with the right foot and have the wall on their right. */
const LEFT = new Set(['interact', 'pickup_table', 'open_chest', 'eat', 'drink', 'cast', 'punch', 'yes'])
/** Whoever falls further than he had leapt looks like anybody who falls. */ const FALLS: MoveLook = { stance: 'drop', instead: 'fall', side: 'foot' }
const SLIDE_OUT = 0.66, _ramp = new Vector3()
const GOES = 0, PLAYS = 1, STANDS = 2, HIPS = [0], EVERY = Array.from({ length: 22 }, (_, i) => i)
/** Something that drives parts of the body on this frame. */
class Source {
  kind = GOES; /** The parts it would take, and those that nobody after it took. */ parts = 0; mine = 0
  legs: Legs | null = null; table: Table | null = null; look: MoveLook | null = null; stance = ''; mirrored = false
  /** How far through the clip it is, 0..1, and how fast that goes on, in shares a second. */ x = 0; rate = 0; /** Another moment of it that shows as well, and its share. */ y = 0; share = 0; /** The same of its beat, or of his flight, for what goes by formula. */ u = 0; pace = 0
  /** Whole turns by formula, in radians, and how fast; and whether they are done, 0..1. */ over = 0; spin = 0; done = 1; /** How much of a stance shows over the clip, 0..1. */ much = 1
  /** Whose it is, since which step, and the beat of a pose by hand: while these and the clip stay, nothing leaps. */ owner: unknown = null; since = 0; beat = ''; /** Its clip goes on from another moment: he let go of the button and rises no longer as he did. */ cut = false
  /** Seconds that its join takes, coming and going; 0: by the way the joints have to go. */ comes = 0; goes = 0; palm: Palm | undefined
}

export class Poser implements Look {
  readonly seen: Seen = { slip: 0, under: 0, short: 0, held: { handL: false, handR: false, footL: false, footR: false }, leap: 0 }
  /** Leads the head of a tool onto what he works on; and whether it does in this picture. */ private blow?: Blow; private strikes = false
  /** Brings a blow and the one it is meant for together; the seconds into it, in this picture; and metres that he is still drawn behind the place where the rules have him. */ private steel?: Steel; private struck = -1; /** All of him strikes, and not only his trunk and his arms. */ private whole = true; /** How he catches himself when he is hit; and whether he does. */ private readonly reels = new Reels(); private reeling = false; private behind = 0
  readonly clips: Repertoire; readonly body: Build; readonly pose: Pose; readonly join: Join; readonly climb: Climb; readonly fall: Fall; readonly springs: Springs; readonly limbs: Limbs; /** What he does by himself, once somebody has seen him from near by. */ habits?: Habits; /** Hair that swings, if he has some. */ private hair?: Hair | null; /** What water, mud and embers have left on him. */ private traces?: Traces
  /** Whoever has no such body, or no clips for it (four legs, toys, realistic creatures with nerves of their own), is drawn as before. */ private readonly old?: ShowToday
  /** A climber's change of direction as seen in the shoulders and head. */ private readonly climbing = new Vector3()
  private openGround = -1
  private bank = 0
  private readonly toeBend = new Float32Array(2)
  private preparing = 0
  /** How far into the last downhill stride, and seconds left in the recovery. */
  private downhill = 0
  private afterSlide = 0
  private seatLift = 0
  /** Time to keep following the last slope as the heels come over its edge. */
  private slopeTime = -1
  private slopeYaw = 0
  private readonly shins = new Float32Array(32)
  /** Height when last hanging from the bars, for the swing out. */
  private barOff?: number
  private singleBar = false
  private dismount?: Dismount
  private shuffle = 0
  private lastPhase = 0
  /** Rising from rest straight into a roll. Only the first beat needs extra time for the arms. */
  private rising = false
  private readonly was: Pose; private readonly hands: Hands; private readonly posture = new Posture(); private readonly under = new Float32Array(4)
  /** The record at the moment that is drawn, and how many seconds that is before the end of its step. */ private readonly at = new Note([]); private late = 0; private phase = 0; private pace = 2; private v = 0; private way = 0; /** The speed by whose rows he goes, now and by the end of the step before; and that by which he carries himself: his trunk and arms take a quarter of a second for what his legs do at once. */ private like = 0; private liked = 0; private airs = 0; private aired = 0; /** How fast he went when he let go of the stick, how hard he brakes, 0..1, and on stairs how many times the steps that his speed asks for he takes. */ private fast = 0; private brakes = 0; private quick = 1
  /** Going or standing, his move, the work of his hands, and what is played over them. */ private readonly all = [0, 1, 2, 3, 4].map(() => new Source()); private n = 0; private readonly top: Source[] = []
  /** What drove each part on the last frame. */ private readonly last = REGIONS.map(() => ({ owner: null as unknown, since: 0, beat: '', what: null as unknown, x: 0, rate: 0, goes: 0, borne: false }))
  private readonly ways = new Map<string, Legs>(); private readonly named: unknown[] = []; /** Clips to be unpacked. */ private readonly soon: string[] = []
  /** How hurt and how out of breath he is, 0..1, seconds since he went, and whether he stands bent to get his breath back: counted in steps too, for rules may ask where his hands are. */ private hurt = 0; private tired = 0; private rests = 0; private winded = false; /** Seconds since he came down from a trick. */ private proud = 9
  /** Seconds he has been there and metres he has gone, counted in steps: what turns round by itself goes by them. */ private age = 0; private gone = 0; private went = 0; private readonly from = new Vector3()
  /** Speed upwards at which his move began, counted in steps too. */ private rose = 1; /** That of what is drawn. */ private up = 1; /** Radians of the round that he was in the middle of when his move began, forward or back, counted in steps like the rest; and for what is drawn. */ private midst = 0; private mid = 0; /** The share of his flight that is behind him, counted in steps, and at the moment that is drawn; and how much of it goes by in a second. */ private flown = 0; private share = 0; private passes = 0; private still = -1; /** When he was drawn last, in seconds of the game. */ private drawn = 0; private perch_?: Perch
  /** Metres of water or mud over his feet, and how strongly a wind blows in his face, 0..1: both come and go by and by. */ private wet = 0; private gale = 0; /** How near a swimmer is to finding ground under his feet, 0..1; and how much he holds his feet against a wall ahead: as he turns it is there all of a sudden. */ private shoals = 0; private braces = 0
  /** Metres that he may still be lower than the ground says, from going down it, when he lies or slides on it. */ private sags = 0.02
  /** Out of the ground as somebody lies or slides on it: where that bends he comes round by and by. */ private readonly lies = new Vector3(0, 1, 0)
  /** He is still falling in the picture, though the rules have him on the ground. */ private falls = false; /** Radians that he aims down. */ private pitch = 0; /** Metres from the joint of his head to the top of it. */ private readonly crown: number
  /** Where the joint of his chest is when he stands. */ private readonly breast: Vector3
  private readonly cape?: Cape; /** What a flight is to whoever plays him, beyond his body. */ private aloft?: Aloft
  private readonly mantle?: Mantle
  /** What hangs on a body of the game's own. */ private readonly sway: Sway | null
  /** Where he was drawn last, in the world; the move he was in, the step on which that began, and what his face says to it. */ private readonly root = new Vector3(); private shown = ''; private began = -1; private says?: string; /** Metres a second that he was moved then beyond his own speed. */ private readonly drift = new Vector3()
  /** Radians that rules turned him by at once, which no picture has shown yet; and the last step that was asked. */ private spun = 0; private asked = -1

  constructor(readonly c: Character) { this.springs = new Springs(c.id); this.fall = new Fall((x, z, from) => c.g.physics.ground(x, z, from, c))
    const { anim, rig } = c; this.clips = new Repertoire(c); this.body = new Build(rig, (i) => anim.bones[i], c.pivot, c.radius, c.g.assets.model(c.modelName).outline ?? c.g.assets.model(c.modelName).root); this.pose = new Pose(this.body); this.was = new Pose(this.body); this.join = new Join(this.body); this.climb = new Climb(this.body.size.hip / 0.932); this.hands = new Hands(FINGERS, (n) => { const i = rig.index.get(n); return i === undefined ? undefined : anim.bones[i] }, c.pivot)
    // A ray that starts inside a wall returns its origin with a zero normal. It is no foothold.
    this.cape = Cape.of(c.model)
    this.mantle = Mantle.of(c.model)
    this.sway = c.g.assets.model(c.modelName).whole ? Sway.of(c.model) : null
    this.limbs = new Limbs(this.body, (at, up, down, g) => { const P = c.g.physics, h = P.ground(at.x, at.z, at.y + up, c); if (!h || h.normal.y <= 0 || h.y < at.y - down) return false; const on = gripOn(h.entity, 'point', 'flat', _v.set(at.x, h.y, at.z), h.normal); g.host = on.host; copy(g.at, on.at); copy(g.out, on.out); return true }, palmsOf(c.pivot, c.g.assets.meta('model', c.modelName)?.sockets, [this.body.bones[B.handL], this.body.bones[B.handR]], (n) => { const i = rig.index.get(n); return i === undefined ? undefined : anim.bones[i] }), (p, q, dt, fresh) => this.visor(p, q, dt, fresh))
    const breast = this.breast = this.body.hip.clone(); for (const i of [B.spine, B.middle, B.chest]) { breast.x += this.body.off[i * 3]; breast.y += this.body.off[i * 3 + 1]; breast.z += this.body.off[i * 3 + 2] }
    let neck = this.body.hip.y; for (const i of [B.spine, B.middle, B.chest, B.neck, B.head]) neck += this.body.off[i * 3 + 1]; this.crown = (this.springs.upright = c.mover.s.height) - neck; this.springs.deep = 0.6 * this.crown
    this.age = c.id * 1.37 % 7; const pose = anim.pose.bind(anim); if (c.nerves || !this.body.whole || !this.clips.get('idle') || !this.clips.get('walk')) this.old = new ShowToday(c)
    // Whoever puts him into a move by hand and calls pose() of the animator, a photographer say, sees him as things stand at that moment. Loops of the animator are its own business.
    else anim.pose = () => { if (anim.base.length) pose(); else { const { before, now } = c.cues; this.snap(); this.frame(before, now, c.g.alpha, 0, 0) } }
  }
  /** They stay ordinary three.js objects for all who read them. */ get bones(): readonly Object3D[] { return this.c.anim.bones }
  get rig(): Rig { return this.c.rig }
  get perch(): Look['perch'] { return this.old?.perch ?? this.perch_ }
  /** Has his game, or his model, something of its own in place of this move? */
  private readonly own = (move: string, start = 0) => {
    const { clips } = this, t = clips.get(move)
    if (!t || t === clips.tables.get(move)) return false
    // A short climb cannot be played backwards from a point beyond its
    // last frame. Use the lowering pose unless the game chose this clip.
    if (start > t.dur && !clips.choice(move)) return false
    // A rig may know only a regular jump. Keep the second push distinct unless
    // the game or model explicitly wants the regular jump for both.
    return move !== 'jump_ninja' || t !== clips.tables.get('jump') || !!clips.choice(move)
  }

  get knows() { return !this.old }
  private readonly foot = (side: 0 | 1) => this.limbs.ball(side)
  begin() {
    if (this.old) { this.old.begin(); return } const { anim, rig } = this.c
    // Whoever measured a pose before has left the other bones where that had them.
    anim.bones.forEach((b, i) => b.quaternion.fromArray(rig.restQ, i * 4)); this.from.copy(this.c.pos); this.legsFor('go')
    // Clips are unpacked when somebody asks for them. Those of the one who is played are asked for before he needs them, one in a step, so that no first jump makes the picture wait.
    if (this.c.player) for (const m of allMoves().values()) if (typeof m.look.clip === 'string' && !this.soon.includes(m.look.clip)) this.soon.push(m.look.clip)
    const { before, now } = this.c.cues; this.frame(before, now, 1, 0, 0); this.snap()
  }
  count(dt: number) {
    if (this.old) { this.old.count(dt); return } const { c, from } = this; this.spins(c.cues.before, c.cues.now); if (!c._ice) this.age += dt; if (this.soon.length) this.clips.get(this.soon.pop()!, true)
    const x = c.pos.x - from.x, y = c.pos.y - from.y, z = c.pos.z - from.z, flat = Math.sqrt(x * x + z * z); from.copy(c.pos); this.went = flat + Math.abs(y) > 1 ? 0 : c.cues.now.on === 'hold' && Math.abs(y) > flat ? y : flat; this.gone += this.went; const { before, now } = c.cues; this.falling(before, now); this.rose = this.rise(before, now); this.midst = this.middle(before, now); this.flown = this.flight(before, now); this.aired = this.carry(before, now); this.liked = this.gather(before, now); this.stops(now); this.climb.pull = c.mover.pull(-1, false); this.climb.count(before, now)
    { const { swift } = this, { vel: v } = c.cues.now; swift[0] = swift[1]; swift[1] = Math.max(Math.sqrt(v.x * v.x + v.z * v.z), swift[1] - 0.4) }
    if (c.player && (c._rules as Runner).b?.flows) (this.aloft ??= new Aloft(c)).count(before, now, dt); else if (this.aloft) { this.aloft.clear(); this.aloft = undefined }
    this.hurt += (limpOf(c) - this.hurt) * 0.07; const pace = this.went / STEP / (6 * Math.sqrt(this.body.size.hip / 0.932)); this.tired = damp(this.tired, now.on === 'ground' ? clamp(pace * pace) : this.tired, 1 / 6, dt)
    if (lands(before, now)) this.proud = before.body.move.look.turn && before.vel.y < -6 ? 0 : 9; else this.proud += dt
    this.rests = now.going || now.body.name !== 'go' || now.floor.host?.actor ? 0 : this.rests + dt; this.winded = this.rests > 0.05 && c.habits.breath && this.tired > (this.winded ? 0.5 : 0.72) && !c.anim.actions.length
  }
  private falling(b: Cue, n: Cue) { if (lands(b, n)) this.fall.see(b, n, this.c.mover.pull(-1, false)); this.fall.springs(b, n) }
  /** Radians by which this step turned him at once, as at the end of a skid: rules that turn him by and by do no more than 22 in a second. */
  private spins(b: Cue, n: Cue): number { const a = angleTo(b.yaw, n.yaw), by = Math.abs(a) > AT_ONCE ? a : 0; if (n.tick !== this.asked) { this.asked = n.tick; this.spun += by } return by }
  /** Metres a second upwards with which the move of a record began. */
  private rise(b: Cue, n: Cue) { return begins(b, n) ? Math.max(1, n.vel.y) : this.rose }
  private middle(b: Cue, n: Cue) { return begins(b, n) ? midway(b.body, this.flown) : this.midst }
  /** His speed over the ground at the last two steps, as far as his arms and legs know of it (Posture.swift): counted in steps, for rules may ask where his hands are. */ private readonly swift: [number, number] = [0, 0]
  /** The share of his flight that is behind him at the end of a step. What is left of it goes by evenly in the time that is left: until the ground is there, or until he is as low as he began. So whoever turns over does it at the pace of his leap, quicker if something comes up to meet him, and never backwards. 2: he falls on, further than he had leapt. */
  private flight(b: Cue, n: Cue) {
    if (n.on !== 'air') return 0; const { mover: m } = this.c, was = begins(b, n) ? 0 : this.flown, v = n.vel.y; if (was >= 1) return was > 1 || !(n.landing && n.landing.t < 0.3) ? 2 : 1; const g = m.pull(9, false), G = m.pull(-9, false), fall = this.rise(b, n) / Math.sqrt(g * G), left = Math.max(0, Math.min(v > 0 ? v / g + fall : fall + v / G, n.landing ? n.landing.t : Infinity)); return clamp(was + (1 - was) * STEP / (left + STEP))
  }
  /** The speed whose steps he takes: who gathers speed for a run runs from the first step on, with short steps, and who stops from a run does not tiptoe at the end of it. */
  private gather(b: Cue, n: Cue) { const v = Math.sqrt(n.vel.x * n.vel.x + n.vel.z * n.vel.z), to = Math.max(v, n.asked), was = this.liked; return !b.going || !n.going ? to : was < to ? Math.min(to, was + 0.5) : Math.max(to, was - (n.asked > 0.3 ? 0.43 : 0.13)) }
  /** Who lets go of the stick at a run leans back and brakes on his heels, the more the faster he was. */
  private stops(n: Cue) { const v = Math.sqrt(n.vel.x * n.vel.x + n.vel.z * n.vel.z) / Math.sqrt(this.body.size.hip / 0.932), on = n.going && n.asked < 0.1; this.fast = on ? Math.max(this.fast, v) : 0; this.brakes = n.going ? this.brakes + ((on ? clamp((this.fast - 2.2) / 5) : 0) - this.brakes) * 0.2 : 0; this.quick = n.going ? this.quick + ((n.floor.treads ? this.pace / Math.max(0.5, stepsAt(v * Math.sqrt(this.body.size.hip / 0.932), 2 * this.body.size.footL)) : 1) - this.quick) * 0.2 : 1 }
  private carry(b: Cue, n: Cue) { const to = this.gather(b, n), was = this.aired, most = Math.max(was, to) > 3 ? 0.25 : 0.1; return !b.going || !n.going ? to : was + clamp(to - was, -most, most) }
  place(dt: number) {
    if (this.old) { this.old.place(dt); return } const { c } = this, P = c.pivot; this.posture.swift = this.swift[1]; if (this.habits?.busy && c.g.time - this.drawn > 0.2) this.habits.clear() /* nobody sees him any more */
    if (c.lifted > 9 || this.perch_) { const p = this.perch_ ??= new Perch(c, () => c.height, () => c.radius, () => c._reach), a = c.anim.actions.find((x) => !x.ending && x.upper < 0.5); p.update(dt, c.lifted > 9 && !c.skills.state && c.alive, a?.clip.name.replace(/^.*[/:]/, '')); c._ob.position.add(p.off); if (p.turn) c._ob.quaternion.multiply(_q.setFromAxisAngle(UP, p.turn)); if (!c.lifted && !p.off.lengthSq()) this.perch_ = undefined }
    P.rotation.set(0, 0, 0); P.scale.setScalar(1); P.position.x = P.position.z = 0; this.hangs(dt)
  }
  /** On the rope of a hook he hangs by his hands, and leans with it. */
  private hangs(dt: number) {
    const { c, rope } = this, on = c.skills.state === 'swing', k = this.hung = damp(this.hung, on ? 1 : 0, 12, dt); this.high = 0; if (!on && k < 0.01) { rope.copy(UP); return } if (on) rope.lerp(c.skills._up(_v), 1 - Math.exp(-20 * dt)).normalize()
    const h = c.height, P = c.pivot; P.quaternion.setFromUnitVectors(UP, _w.copy(rope).applyQuaternion(_q.copy(c._ob.quaternion).invert())).slerp(_q.identity(), 1 - k); _v.set(0, -h, 0).applyQuaternion(P.quaternion); P.position.x = _v.x; P.position.z = _v.z; this.high = _v.y + h
  }
  private hung = 0; private high = 0; /** Metres that he is higher because of what is under his feet on a rail. */ private deck = 0; private readonly rope = new Vector3(0, 1, 0)
  snap() { this.sway?.clear(); if (this.old) return; this.spun = 0; this.rising = false; this.dismount = undefined; this.lastEdge = undefined; this.seatLift = this.downhill = this.afterSlide = 0; this.openGround = this.slopeTime = -1; this.toeBend.fill(0); this.kneeAngle.fill(0); this.streaks(); this.aloft?.clear(); this.join.clear(); this.springs.clear(); this.limbs.clear(); this.habits?.clear(); this.hair?.clear(); this.cape?.clear(); this.mantle?.clear() }

  frame(before: Cue, now: Cue, alpha: number, dt: number, care: Care) {
    now.part?.show(alpha)
    if (this.old) { this.old.frame(before, now, alpha, dt); return }
    if (now.leaps !== this.still) { this.still = now.leaps; this.snap() }
    this.posture.swift = this.swift[0] + (this.swift[1] - this.swift[0]) * alpha; this.posture.knee = this.limbs.knee
    this.falling(before, now)
    // Whoever goes gives at the knees where the ground bends up; whoever slides on his seat cannot sink into it.
    const lift = this.climb.at(before, now, alpha), free = now.body.move.look.feet === 'free' && now.on !== 'air'; this.c.pivot.position.y = (free ? Math.max(-this.sags, lift) : lift) + this.fall.over(before, now, alpha) + this.high + this.deck
    // Seconds of the game, not of the screen: in slow motion his joins and springs are slow too. Who has not been drawn for a while begins anew.
    const t = (now.tick + alpha) * STEP; dt = t - this.drawn; if (dt > 0.2) this.snap()
    this.sags = free ? 0.02 + (this.sags - 0.02) * Math.exp(-12 * dt) : Math.max(0.02, -lift)
    const { c, pose: p, was, join, springs, limbs, body } = this, q = this.moment(before, now, alpha)
    if (this.reeling = this.reels.takes(now, Math.max(0, dt), this.foot)) q.going = false; this.find(before, now, q, this.lifted())
    // Placement resets the pivot even on a redraw of the same moment.
    if (this.spins(before, now) && !now.rider) { const o = c._ob.quaternion; c.pivot.rotation.y = angleTo(Math.atan2(2 * (o.x * o.z + o.w * o.y), 1 - 2 * (o.x * o.x + o.y * o.y)), now.yaw) }
    // Where no time has passed nothing has changed, unless a hand has set the moment of a move: that is shown at once.
    if (dt < 1e-6 && !join.fresh) { if (!this.leaps(0)) { now.load?.again(); now.toy?.again(); return } this.snap() } this.drawn = t; if (join.fresh) dt = STEP
    // On a rail his board is between that and his feet.
    const deck = now.toy && now.body.name === 'rail' ? now.toy.deck : 0; if (deck || this.deck) this.deck = Math.abs(deck - this.deck) < 1e-3 ? deck : damp(this.deck, deck, 24, dt)
    // A heading that leaps is there at once, and his body comes round to it the shorter way.
    const { spun } = this; if (spun) { this.spun = 0; if (!now.rider /* whoever is carried goes round with his bearer */) join.round.turned(spun, now.job?.name === 'toss' ? 0.2 : roundIn(wrapAngle(spun - join.round.off), clamp(now.asked / c.speed))); springs.turned(spun) }
    // The grips change at once. His chest and gaze follow over a few frames.
    if (q.body.move.look.stance === 'climbs') {
      const v = this.climbing
      v.lerp(q.vel, join.fresh || before.body.name !== now.body.name ? 1 : 1 - Math.exp(-18 * dt))
      copy(q.vel, v)
    }
    // Ignore the instant change of turn rate at a reversal. Bank into it on the water and down a hill.
    if (q.on === 'water' || q.body.name === 'hill_slide') {
      const roll = clamp(q.turn, -3, 3)
      this.bank = join.fresh ? roll : damp(this.bank, roll, 15, dt)
      q.turn = this.bank
    } else this.bank = 0
    this.wet = damp(this.wet, now.wet, 9, dt); this.gale = damp(this.gale, now.wet > 0.1 /* that is a stream */ ? 0 : Math.max(fights(now), clamp((headwind(now) - HELP.brace[1] + 0.8) / 1.6)), 5, dt); if (this.wet < 1e-3) this.wet = 0
    // Half a second before it is shallow enough to stand he lets his legs down for it.
    { const w = now.water, was = before.water, { name } = now.body, up = w && was && name === 'swim' ? (w.bed - was.bed) / STEP : 0, to = up > 0.2 ? smooth(0.42, 0.06, (w!.depth - 0.55 * c.height) / up) : 0, wall = w && (name === 'swim' || name === 'sink') ? smooth(0.88, 0.42, w.room / c.height) : 0; this.shoals = join.fresh ? to : damp(this.shoals, to, 16, dt); this.braces = join.fresh ? wall : wall < 0.01 && this.braces < 0.01 ? 0 : damp(this.braces, wall, 8, dt) }
    { const n = q.floor.out, { lies } = this, f = q.floor; if (join.fresh || q.on === 'air') lies.set(n.x, n.y, n.z); else lies.lerp(n as Vector3, 1 - Math.exp(-13 * dt)).normalize(); if (now.body.move.look.feet === 'free') f.grade = -(lies.x * Math.sin(q.yaw) + lies.z * Math.cos(q.yaw)) / Math.max(0.2, lies.y) }
    c.pivot.updateWorldMatrix(true, false); c.pivot.matrixWorld.toArray(p.at)
    const wake = this.habits?.leaveRest(q) ?? 0
    if (wake) limbs.leaving = wake
    this.rising = (this.rising || !!wake) && this.top[0].owner === 'roll' && this.top[0].stance === 'tumble' && this.top[0].beat === 'over'
    if ((q.body.name === 'bars' || q.body.name === 'high_bar') && body.size.hip < 0.55 * body.size.shoulder) {
      this.barOff = q.pos.y
      this.singleBar = q.body.name === 'high_bar'
      if (this.singleBar && body.head) this.dismount ??= new Dismount()
    } else if (q.body.name !== 'leap_off' || join.fresh) this.barOff = undefined
    // A ledge can disappear under a landing ray. Let the bent legs
    // unfold over the rest of the flight instead of straightening at once.
    // Let the knees give while he still takes the last stride. He can
    // stop or turn back before the slope carries him onto his seat.
    const moving = q.body.name === 'go' && !q.job && !q.load
    const steep = moving && q.on === 'ground' && q.going && q.floor.grade < -HELP.hill[0] && this.v > 1.85 && c.skills.falls
    this.downhill = !moving || join.fresh ? 0 : clamp(this.downhill + (steep ? dt / HELP.hill[1] : -dt * 6.8))
    this.afterSlide = q.body.name === 'hill_slide' ? SLIDE_OUT :
      join.fresh || !moving && q.body.name !== 'jump' && q.body.name !== 'fall' ? 0 : Math.max(0, this.afterSlide - dt)
    const close = readiness(q)
    // Whoever has just been thrown up again from a landing is done with it: his legs do not reach for where the next one ends, which may be high above him.
    this.preparing = q.on !== 'air' || join.fresh || begins(before, now) || q.vel.y > 1 ? close :
      clamp(close, this.preparing - 7 * dt, this.preparing + 13 * dt)
    // Short legs close up and set out again more often per metre.
    // Advance only on a new picture. A request for a bone inside a
    // rules step must never advance the visual stride.
    const phase = q.phase
    if (q.body.name === 'sidle' && body.size.hip < 0.55 * body.size.shoulder && !join.fresh) {
      const advance = (phase - this.lastPhase + 1.5) % 1 - 0.5
      q.phase = this.shuffle = (this.shuffle + advance * SHUFFLE + 1) % 1
    } else this.shuffle = phase
    this.lastPhase = phase
    const speed = this.stepSpeed(dt), legs = this.all[0].legs, gait = legs?.gait ?? 0, turned = this.lay(p, q, 0, speed, this.preparing)
    // The spine counters the hips as the stride reverses. Join both over the
    // same time or the head turns twice in quick succession.
    const reversed = turned && legs && ((legs.gait ^ gait) & 1)
    const impact = this.fall.since(now, alpha)
    let leapt = (wake ? ALL : 0) | this.leaps(dt) | (turned || spun && this.all[0].kind === GOES ? this.all[0].mine : 0) | this.placed(p, before, now, dt, impact) | this.shoved(q, dt)
    if (leapt & LEGS && this.borne(1)) leapt |= TRUNK
    if (leapt && !join.fresh) {
      this.lay(was, q, dt, speed, this.preparing)
      for (let r = 0; r < 5; r++) if (leapt >> r & 1) {
        const s = this.top[r], l = this.last[r]
        // Let the whole body uncurl together when a second jump interrupts the tuck.
        const jump = l.owner === 'pound' && (s.owner === 'air_jump' || s.owner === 'pound_jump')
        // Whoever leaps in the middle of a roll has his legs over his head: they have a long way to go under him.
        const uncurls = (q.on === 'air' || s.owner === 'dash') && (l.owner === 'roll' || l.owner === 'land_roll' || l.owner === 'roll_on')
        // Short legs can make an ordinary catch look like a very slow rise.
        // Let the hips catch up to the hands. Give a change of stroke one clock
        // for the whole body, so the shoulders do not turn before the wrists.
        const catching = s.owner === 'hang' && p.size.hip < 0.55 * p.size.shoulder && q.body.t < 0.09
        // From his feet onto his chest, and back again, takes longer than from one stroke to the next.
        const stroke = s.owner === 'swim', lands = l.owner === 'swim' && s.owner !== 'climb_out' && (s.kind === GOES || s.owner === 'rest')
        const seconds = catching ? 0.295 : lands ? 0.36 : stroke ? (l.owner === 'rest' || l.what instanceof Legs ? 0.42 : 0.265) : jump ? (s.owner === 'air_jump' ? 0.2 : 0.18) :
          reversed && s.kind === GOES ? 0.21 : this.ease(s, now, r)
        // Out of an overhead stretch the hands have to come down before the shoulders meet the floor.
        const catchRoll = wake && this.rising && s === this.top[0] && (r === 2 || r === 3)
        join.cut(ONE[r], p, was, dt, catchRoll ? 0.1 : uncurls ? 0.27 : s.comes || l.goes || wake || seconds)
      }
    }
    for (let r = 0; r < 5; r++) this.keep(r)
    // Contact and a new jump can both fall between pictures. Count only the time since contact.
    const since = this.falls ? Infinity : Math.max(0, impact)
    join.apply(p, dt, leapt ? since : Infinity, now.load?.aheadOfTurn)
    if (q.body.name === 'land_hard' && this.fall.flew.name === 'pound' && impact >= 0 && impact < 0.1) {
      // The feet stop on contact. Take the last few centimetres of the fall in the knees.
      p.hip.y -= 0.26 * this.fall.speed * impact * Math.exp(-impact / 0.012)
    }
    if (q.body.name === 'pound_jump' && this.fall.flew.name === 'pound' && impact < 0.18) {
      // Give at the knees for the first part of the rise. The rules have already launched him.
      const up = Math.max(0, (p.at[13] - this.fall.floor) / Math.hypot(p.at[4], p.at[5], p.at[6]))
      p.hip.y -= Math.min(up, 0.16 * p.size.hip) * (1 - smooth(0.014, 0.105, q.body.t))
    }
    const { struck, steel } = this; const strides = struck >= 0 && this.whole; this.behind = strides ? steel!.lag(q, struck) : Math.abs(this.behind) < 1e-3 ? 0 : this.behind * Math.exp(-18 * dt);
    p.stand(); if (this.behind || strides) limbs.shift(p.P, _v.set(0, strides ? steel!.lifts(p.hip.y, struck) : 0, -this.behind / (Math.hypot(p.at[4], p.at[5], p.at[6]) || 1)))
    if (this.rising) {
      // From a low seat, give the knees room to fold before the boots come underneath.
      const low = 0.05 * p.size.hip - Math.min(p.P[B.footL * 3 + 1], p.P[B.footR * 3 + 1])
      if (low > 0) {
        const lift = 0.6 * low * (1 - smooth(0.09, 0.2, q.body.t))
        p.hip.y += lift
        for (let i = 1; i < p.P.length; i += 3) p.P[i] += lift
      }
    }
    if (care < 2 && q.seat?.turn && (q.body.name === 'lying' || q.body.name === 'stand_up')) this.prop(p, q)
    this.behave(p, q, dt, care)
    if (this.habits?.posed) join.remember(p)
    if (this.hurt && now.on === 'ground') springs.laid.bend += 0.14 * this.hurt; springs.breathes = c.habits.breath; springs.lives = care > 0 || !c.habits.idle; springs.apply(p, now, dt, care, q.on, this.falls ? -1 : since, -join.round.off); if (care < 1) { const { eyes } = c.mood, { glance } = springs; eyes.left = glance.left; eyes.down = glance.down }
    if (care < 2) {
      // A grille is still coming up when he first sets off underneath it.
      const pace = now.job?.name === 'gate' ? Math.max(5.5, this.v) : this.v
      springs.stoop(p, now.roof, this.crown, pace, dt)
    }
    this.aim(p, dt)
    now.load?.bear(p, this.breast, alpha, join.round.off)
    // A thin strip of trim below a wall can look like a full stair tread
    // from above. Check at head height before choosing the next footfall.
    limbs.wallOut.set(0, 0, 0)
    if (!care && this.openGround !== q.tick && q.on === 'ground' && (q.body.name === 'go' && (q.going || q.job || q.asked > 0.3 /* a wall holds him */) || q.body.name === 'sidle')) {
      const at = _v.set(p.at[12], p.at[13] + 0.91 * c.height, p.at[14])
      if (c.g.physics.surface(at, limbs.wallAt, c, now.pickup) === 1) {
        const n = limbs.wallOut.subVectors(at, limbs.wallAt)
        // A distant floor leaves no wall in reach for the rest of this
        // step. Keep measuring nearby faces as the shoulders move past.
        const length = n.lengthSq()
        if (Math.abs(n.y) > 0.3 * Math.sqrt(length)) {
          if (length > 0.49 * c.height * c.height) this.openGround = q.tick
          n.set(0, 0, 0)
        } else n.setY(0).normalize()
      }
    }
    limbs.footing = strides && q.body.move.look.feet !== 'free' ? steel!.footing : this.reeling ? this.reels.footing : undefined; for (const l of limbs.leads) l.set(0, 0, 0)
    if (this.strikes && now.job && now.hit && !care || struck >= 0 && care < 2) {
      const lead = struck >= 0 ? steel!.leads(limbs.leads[steel!.limb], q, struck, p) : this.blow!.leads(limbs.leads[0], now.job!, now.hit!, p), { P } = p, low = Math.max(0, -lead.y - 0.1 * body.size.hip)
      // For something low he goes down with his knees as well.
      if (low) { lead.y += low; for (let i = 0; i <= B.thighL; i++) P[i * 3 + 1] -= low; P[B.thighR * 3 + 1] -= low } if (struck < 0) limbs.leads[1].copy(lead)
    }
    this.pushes(p, now, alpha)
    limbs.solve(p, now, dt, care, alpha, q.on, join.round.off, this.habits?.senses)
    if (this.dismount && !this.dismount.clear(p, body, q, dt)) this.dismount = undefined
    if (care < 2) {
      this.recline(p, q); this.clear(p, q, impact, dt); this.beside(p, q, dt); this.followSlope(p, q, dt)
    } else {
      this.slopeTime = -1
      if (q.going) for (const [i] of TOES) flatten(p.G, i, 0, 1, 0, (p.P[3 * i + 1] - body.toe) / body.front)
    }
    body.write(p); now.toy?.show(p, q)
    const works = now.job && BOTH_HANDS[now.job.name]; if (works || this.tool?.on) (this.tool ??= new Tool(c)).frame(works, p, now.hit)
    if (this.cape) this.cape.frame(p, body, q, c, dt, care)
    if (this.mantle) this.mantle.frame(p, body, q, c, limbs, dt, care)
    if (this.sway) if (care < 2) this.sway.frame(now.on === 'ground' ? c._ob.matrixWorld.elements[13] : -1e9, now.on !== 'ground', dt); else this.sway.clear()
    if (care < 1) {
      this.palm(0, dt); this.palm(1, dt)
      if (c.player) { this.aloft?.frame(now, dt); this.streaks(q.body.move.look.wind) }
      if (this.hair === undefined) this.hair = Hair.of(c.model)
      this.hair?.frame(p, c.pivot.matrixWorld, now.vel, body.size.hip / 0.932, now.on === 'ground' ? c._ob.matrixWorld.elements[13] : -Infinity, dt)
      if (c.player && c.habits.traces && (c._rules as Runner).b?.flows) (this.traces ??= new Traces(c, body, limbs)).frame(p, q, dt); else this.traces?.clear()
    } else this.hair?.clear()
    if (c.anim.extra.size) for (const [i, turn] of c.anim.extra) c.anim.bones[i].quaternion.premultiply(turn)
    const S = this.seen, L = limbs.all, l = limbs.seen; S.leap = join.speed; S.slip = l.slip; S.under = l.under; S.short = l.short; S.held.handL = L.handL.held; S.held.handR = L.handR.held; S.held.footL = L.footL.held; S.held.footR = L.footR.held
  }

  private tool?: Tool
  /** The foot on which he has just come down, if he leaps again at once: it stays where it is until that leg is straight. */ private pusher?: LimbName
  private pushes(p: Pose, now: Cue, alpha: number) {
    const { fall, limbs, body: { size } } = this, t = fall.late(now, alpha), on = t >= 0, was = this.pusher; if (!on && !was) return; const e = p.at, scale = Math.hypot(e[4], e[5], e[6])
    if (on && !was && t < 0.05) {
      // That one is it that is nearest to the ground, or furthest in it: up a slope the one ahead.
      let least = Infinity, by: LimbName = 'footL'; for (const l of FEET) { const o = (l === 'footL' ? B.toeL : B.toeR) * 3, x = p.P[o], y = p.P[o + 1], z = p.P[o + 2], X = e[12] + e[0] * x + e[8] * z, Z = e[14] + e[2] * x + e[10] * z, at = fall.under(X, Z), over = e[13] + e[5] * y - at; if (over < least) { least = over; by = l; _v.set(X, at, Z) } }
      if (now.holds[by]) return; this.pusher = by; limbs.all[by].hold(gripOn(fall.support, 'point', 'flat', _v, fall.out), 0)
    } else if (was) {
      const limb = limbs.all[was], o = (was === 'footL' ? B.thighL : B.thighR) * 3, g = limb.grip && gripDrawn(limb.grip, _v)
      const far = g ? Math.hypot(e[12] + e[0] * p.P[o] + e[4] * p.P[o + 1] + e[8] * p.P[o + 2] - g.x, e[13] + e[1] * p.P[o] + e[5] * p.P[o + 1] + e[9] * p.P[o + 2] - g.y, e[14] + e[2] * p.P[o] + e[6] * p.P[o + 1] + e[10] * p.P[o + 2] - g.z) / scale : 9
      if (!on || t > 0.09 || far > 1.1 * size.footL) { limb.drop(0.1); this.pusher = undefined }
    }
  }
  /** Seconds in which a part takes up how he goes or stands now: nothing hurries whoever hardly moves, but his legs have to be there for the first step. Nothing: as far as it has to go. */
  private ease(s: Source, n: Cue, part: number) { const slow = s.kind === GOES || s.owner === 'rest' ? 1 - Math.max(n.asked, this.v) / (3.6 * Math.sqrt(this.body.size.hip / 0.932)) : 0; return slow > (part ? 0 : 0.6) ? (0.16 + 0.24 * slow) * (part ? 1 : 0.6) : undefined }
  /** A move may begin by putting him somewhere at once: on an edge, a ladder, a rail. He is drawn on his way there. Says that his hips and legs have leapt. */
  private placed(p: Pose, b: Cue, n: Cue, dt: number, impact: number): number {
    // Keep looking where he sits until he begins to lie back.
    const says = n.body.name === 'lying' && this.reclining(n) < 0.11 ? undefined : saying(n.body.move.look.face, n)
    if (this.shown !== n.body.name || this.says !== says) {
      if (this.shown !== n.body.name) { this.shown = n.body.name; this.began = n.tick }
      const { mood } = this.c
      if (says) mood.show(says, 0)
      else if (this.says) mood.show(mood.usual, 0)
      this.says = says
    }
    // What neither his speed before nor that after it explains.
    const { at } = p, { root } = this, u = b.vel, v = n.vel, dx = (v.x - u.x) * dt, dy = (v.y - u.y) * dt, dz = (v.z - u.z) * dt; let x = at[12] - root.x - u.x * dt, y = at[13] - root.y - u.y * dt, z = at[14] - root.z - u.z * dt; root.set(at[12], at[13], at[14])
    // The last picture may still have shown the descent. The remaining drop is part of the fall.
    if (n.tick - this.fall.tick < 3 || impact <= dt) return 0
    const k = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1)); x -= dx * k; y -= dy * k; z -= dz * k
    // Nor what carried him along before: a train, a lift.
    const { drift } = this; if (n.tick - this.began > 1) { drift.set(x, y, z).divideScalar(dt); return 0 } x -= drift.x * dt; y -= drift.y * dt; z -= drift.z * dt
    const s = at[0] * at[0] + at[1] * at[1] + at[2] * at[2], far = x * x + y * y + z * z; if (this.join.fresh || far < 0.01 * s || far > 9 * s) return 0
    const by = this.limbs.moved.set((x * at[0] + y * at[1] + z * at[2]) / s,
      (x * at[4] + y * at[5] + z * at[6]) / s, (x * at[8] + y * at[9] + z * at[10]) / s)
    this.join.moved(by.x, by.y, by.z)
    return LEGS
  }
  /** Near the camera he has habits, as far as his arms are his own: not busy with his move, his hands or a play(), and empty. */
  private behave(p: Pose, q: Cue, dt: number, care: Care) {
    const { c, body } = this, b = (c._rules as Runner).b; if (care || !b || !c.alive) { this.habits?.clear(); return }
    let arms = 0, waved = 0; for (let s = 0; s < 2; s++) { const a = this.top[s + 2]; if (q.holds[s ? 'handR' : 'handL'] || c.holding(s ? 'right' : 'left')) continue; if (a.kind === GOES || a.owner === 'rest') arms |= 1 << s; else if (FLIES.has(a.owner)) waved |= 1 << s }
    (this.habits ??= new Habits(c, b, this.limbs, this.springs, body.size)).frame(p, q, dt, c.strafe ? 0 : arms, waved)
  }
  /** A sudden change of cadence, as when a crate hits a wall, cannot stretch a step in mid-swing.
   * Keep the footfall clock and let the length of the step catch up in the picture alone. */
  private span = 0
  private stepSpeed(dt: number) {
    const rate = Math.max(0.2, this.pace), span = this.v / rate, by = 4 * this.body.size.hip * dt
    if (this.at.body.move.look.feet !== 'hold' || !this.trod || this.join.fresh || Math.abs(span - this.span) <= by) { this.span = span; return this.v }
    this.span += span > this.span ? by : -by; return this.span * rate
  }
  /** If a blow or a turn changes his velocity faster than his legs can, join from the last step.
   * Several frames may share the same impulse, so compare over at most one tick. */
  private shoved(q: Cue, dt: number): number { const { x, z } = q.vel, w = this.rode, d = Math.sqrt((x - w.x) ** 2 + (z - w.z) ** 2), S = this.all[0], goes = q.going && S.kind === GOES; w.set(x, 0, z); const was = this.trod; this.trod = goes; return goes && was && d > 1.3 * Math.min(1, dt / STEP) + 22 * dt ? S.mine : 0 }
  /** His speed on the last picture, and whether he went on his feet. */ private readonly rode = new Vector3(); private trod = false
  /** Who aims over his shoulder bends up and down with the view. */
  private aim(p: Pose, dt: number) {
    const { c } = this, A = this.at.aim; if (A && this.at.job?.name === 'aims') this.points(p, A, dt); else this.sighted = 0; const to = A ? 0 : c.strafe && c.player && !this.at.look ? clamp(c.player.input.pitch, -0.9, 0.9) : 0; this.pitch = damp(this.pitch, to, 10, dt); if (Math.abs(this.pitch) < 1e-3) return
    for (const i of AIMS) { const a = this.pitch / 6; p.turn(i, Math.sin(a), 0, 0, Math.cos(a)) }
  }
  /** How far his arms have come onto the line on which he aims, and that line: radians to his left and up. */ private sighted = 0; private readonly line = [0, 0]; /** The bones of the back that he has. */ private spine?: number[]
  /** What he holds comes onto its line. His feet and hips are where the rules have him, his chest gives a third of it at most, and his arms bring the rest, both as one, with his eyes behind them: his back is never wrung. */
  private points(p: Pose, A: NonNullable<Cue['aim']>, dt: number) {
    const { line } = this, turn = clamp(A.yaw, -0.7, 0.7), tip = clamp(A.pitch, -1.1, 1.1), fresh = !this.sighted, k = fresh ? 1 : 1 - Math.exp(-16 * dt); line[0] += (turn - line[0]) * k; line[1] += (tip - line[1]) * k; this.sighted = Math.max(1e-3, A.up)
    const s = smooth(0, 1, A.up), kick = Math.min(1.6, A.power) * Math.exp(-A.kick / 0.075) * smooth(0, 0.02, A.kick), yaw = s * line[0], pitch = -s * line[1] - 0.09 * kick, bow = A.how === 'bow'
    // An archer stands side on: he leans from his hips, and all of him above them goes along.
    const chest = bow ? 1 : 0.28; const spine = this.spine ??= [B.spine, B.middle, B.chest].filter((i) => this.body.bones[i]); for (const i of spine) this.turnBy(p, i, yaw / spine.length, chest * pitch / spine.length)
    this.turnBy(p, B.neck, 0, bow ? 0 : 0.3 * pitch); this.turnBy(p, B.head, 0, bow ? 0 : 0.4 * pitch - 0.03 * kick); const rest = (1 - chest) * pitch; if (Math.abs(rest) < 1e-3 && kick < 0.01) return
    // Both hands go round one place between his shoulders, as they stand to each other: so they stay on what they hold.
    const { P } = p, L = B.armL * 3, R = B.armR * 3, x = (P[L] + P[R]) / 2, y = (P[L + 1] + P[R + 1]) / 2, z = (P[L + 2] + P[R + 2]) / 2, sin = Math.sin(yaw), cos = Math.cos(yaw), q = _q.setFromAxisAngle(_v.set(cos, 0, -sin), rest), back = 0.035 * kick * p.size.hip
    for (const i of [B.armL, B.armR]) {
      const h = (i + 2) * 3, to = _w.set(P[h] - x, P[h + 1] - y, P[h + 2] - z).applyQuaternion(q); reach(p, i, to.x + x - back * sin, to.y + y, to.z + z - back * cos, i === B.armL ? 0.5 : -0.5, -1, -0.3); p.turn(i + 2, q.x, q.y, q.z, q.w)
    }
  }
  private turnBy(p: Pose, i: number, yaw: number, pitch: number) { const q = _q.setFromAxisAngle(UP, yaw).multiply(_r.setFromAxisAngle(AXES.x, pitch)); p.turn(i, q.x, q.y, q.z, q.w) }
  /** Seconds since the turn onto the mattress or the start of getting up. */
  private reclining({ body }: Cue) {
    return body.name === 'stand_up' ? body.t : body.t - (body.move.beats?.down ?? 0.8) * body.stretch
  }

  /** Take some weight on the nearer palm while turning. A very short
   * arm cannot reach back down to help him get up. */
  private prop(p: Pose, q: Cue) {
    const seat = q.seat!, t = this.reclining(q), k = this.c.height / 1.78
    const floor = seat.floor ?? seat.up - 0.09 * k, small = p.size.hip < 0.55 * p.size.shoulder
    const steady = q.body.name === 'stand_up' ?
      (small ? 0 : smooth(-0.01, 0.1, t) * (1 - smooth(0.12, 0.24, t))) :
      smooth(-0.25, -0.03, t) * (1 - smooth(0.08, 0.29, t))
    if (steady <= 0) return
    const s = this.posture.begin(seat.turn > 0)
    s.handL(0.31 * k, floor + this.body.palm + 0.018 * k, -seat.lies + 0.32 * k)
      .elbowL(0.72, 0.46, -1).palmL(0, -1, 0).fingersL(0.72, 0, 0.84)
    strike(p, s.share(steady), false)
    p.stand()
  }

  /** Resting arms in the axes of the bed. Part of the source pose so the
   * elbows follow the torso through interruptions and on the way up. */
  private restArms(p: Pose, seat: NonNullable<Cue['seat']>) {
    const side = seat.turn > 0, s = this.posture.begin(side), k = this.c.height / 1.78
    const x = side ? -p.hip.x : p.hip.x, small = p.size.hip < 0.55 * p.size.shoulder
    if (small) s.handL(x + 0.22 * k, seat.up + 0.45 * k, -seat.lies + 0.057 * k).elbowL(-0.42, 0.23, 1)
    const floor = seat.floor ?? seat.up - 0.09 * k
    s.handR(x + 0.115 * k, floor + this.body.palm + (small ? 0.047 : 0.001) * k, -seat.lies - 0.27 * k)
      .elbowR(0.35, 0.2, -1).palmR(0, -1, 0).fingersR(-1, 0, 0.08)
    strike(p, s, false)
  }

  /** The mattress carries the hands and boots while he turns. */
  private recline(p: Pose, q: Cue) {
    const seat = q.seat, out = q.body.name === 'stand_up'
    if (!seat?.turn || !(q.body.name === 'lying' || out)) return
    const { P } = p, h = p.size.hip, scale = this.c.height / 1.78
    const edge = seat.edge ?? seat.back - 0.33 * scale, floor = seat.floor ?? seat.up - 0.09 * scale
    const t = this.reclining(q)
    if (this.c.habits.breath) {
      // A quiet breath lifts the chest and hands. Keep the head on the pillow.
      const depth = out ? 1 - smooth(0, 0.16, t) : smooth(0.09, 0.5, t)
      if (depth > 0) {
        const breath = depth * (0.5 - 0.5 * Math.cos(1.8 * this.drawn + this.c.id))
        const tilt = _q.setFromAxisAngle(_n.set(0, 0, seat.turn > 0 ? -1 : 1), 0.04 * breath)
        turn(p, B.spine, B.handR, tilt, _v.fromArray(P, B.spine * 3))
        turn(p, B.neck, B.head, tilt.invert(), _v.fromArray(P, B.neck * 3))
      }
    }
    const brace = out ? 1 - smooth(0.145, 0.235, t) : smooth(-0.24, -0.12, t)
    if (brace > 0) for (let arm = B.armL; arm <= B.armR; arm += B.armR - B.armL) {
      const hand = arm + 2, j = hand * 3, side = arm === B.armL ? 1 : -1
      const need = floor + this.body.wrist(p.G, hand, 0, 0) - P[j + 1]
      if (need > 0) reach(p, arm, P[j], P[j + 1] + need * brace, P[j + 2], side, 0, -1)
      if (brace >= 1) flatten(p.G, hand, 0, 1, 0, (P[j + 1] - floor) / this.body.fingers, side)
    }
    // Fold one leg before the other swings across. On the way back,
    // take both heels out past the edge before they reach for the floor.
    for (const [a, , , side] of LEGS_) {
      const j = a * 3, knee = j + 3, foot = j + 6, lag = side * seat.turn > 0 ? 0 : 0.06
      const up = out ? 1 - smooth(0.118 - lag * 0.45, 0.27 - lag * 0.27, t) : smooth(-0.15 + lag, 0.03 + lag, t)
      if (up <= 0) continue
      const over = out ? smooth(0.005, 0.12, t) * (1 - smooth(0.17, 0.266, t)) : 0
      const z = over * Math.max(0, -edge + 0.2 * h - P[foot + 2])
      const tuck = out ? smooth(0, 0.093, t) * (1 - smooth(0.16, 0.28, t)) : 1 - smooth(0.025 + lag, 0.32 + lag, t)
      const y = Math.max(0, floor + 0.175 * h * tuck + 0.01 - this.body.sole(p, a + 2, 0, 0)) * up
      if (y > 0 || z > 0) {
        reach(p, a, P[foot], P[foot + 1] + y, P[foot + 2] + z, P[knee] - P[j], P[knee + 1] - P[j + 1], P[knee + 2] - P[j + 2])
        p.hang(a + 3)
      }
    }
  }

  /** A slope can turn into a flat run while the boot is still behind on the
   * incline. Follow the bend of the knee and the path of the ankle together.
   * When a nearly straight leg folds, either alone can miss a change of side. */
  private followSlope(p: Pose, q: Cue, dt: number) {
    const { P, G, size, at } = p, { limbs, shins, body } = this, h = size.hip
    const go = q.body.name === 'go' && !q.job, ground = q.on === 'ground'
    const landing = q.body.name === 'land_roll' || q.body.name === 'stumble'
    const active = this.afterSlide > 0 || (this.falls || landing) && q.floor.out.y < 0.998 || landing && q.on === 'ground' && q.body.t < 0.09 ||
      go && ground && !limbs.onSteps && !limbs.descending &&
      (limbs.onSlope || q.floor.out.y < 0.998 || this.downhill > 0 || P[1] < 0.62 * h || at[13] > q.pos.y + 0.115 * h)
    const follow = this.slopeTime >= 0 && at[5] > 1e-5 && (active ||
      this.slopeTime > 0 && (go || landing || !q.job && (q.body.name === 'jump' || q.body.name === 'fall')))
    this.slopeTime = active ? 0.15 : Math.max(0, this.slopeTime - dt)
    const yaw = Math.atan2(at[8], at[10])
    if (follow) {
      // The controller can change heading in a tick. Bring the previous
      // turns into the new frame before measuring a change in a leg.
      if (yaw !== this.slopeYaw) {
        _q.setFromAxisAngle(UP, this.slopeYaw - yaw)
        for (let i = 0; i < shins.length; i += 4) _r.fromArray(shins, i).premultiply(_q).toArray(shins, i)
      }
      const turn = Math.min(Math.PI, Math.min(64, 28 / Math.sqrt(size.footL * at[5])) * dt)
      const sole = Math.min(Math.PI, (h < 0.55 * size.shoulder ? 54 : landing ? 38 : 42) * dt)
      const by = 15 * dt * Math.sqrt(this.c.height / 1.78) / at[5]
      const low = this.afterSlide > 0 || this.downhill > 0 || P[1] < 0.52 * h
      const rising = q.pos.y - at[13] > 0.045 * h
      for (const [a] of LEGS_) {
        const o = a * 3, j = o + 3, k = j + 3, n = a * 4, l = n - 4 * B.thighL
        let part = 1
        for (let i = 0; i < 8; i += 4) {
          const t = Math.abs(_q.fromArray(shins, l + i).dot(_r.fromArray(G, n + i)))
          if (t < Math.cos(turn / 2)) part = Math.min(part, turn / (2 * Math.acos(t)))
        }
        // Compare the two ankles relative to their hip joint, in metres of the model.
        const now = _v.fromArray(P, k).sub(_n.fromArray(P, o))
        const last = _w.fromArray(body.off, j).applyQuaternion(_q.fromArray(shins, l))
          .add(_n.fromArray(body.off, k).applyQuaternion(_r.fromArray(shins, l + 4)))
        if (now.distanceToSquared(last) > by * by) part = Math.min(part, by / now.distanceTo(last))
        if (part < 1) {
          for (let i = 0; i < 8; i += 4) _q.fromArray(shins, l + i).slerp(_r.fromArray(G, n + i), part).toArray(G, n + i)
          p.hang(a + 1); p.hang(a + 2)
        }
        let changed = part < 1
        for (let i = 8; i < 16; i += 4) {
          _q.fromArray(shins, l + i); _r.fromArray(G, n + i)
          if (Math.abs(_q.dot(_r)) >= Math.cos(sole / 2)) continue
          _q.rotateTowards(_r, sole).toArray(G, n + i)
          changed = true
        }
        if (changed) p.hang(a + 3)
        // Off the slope his legs still catch up by and by, and not in one picture.
        if (part < 1) this.slopeTime = Math.max(this.slopeTime, 0.03)
        // Turning a long boot can put the heel back through the surface.
        // On the descent take it out along the normal so it also moves ahead.
        if (ground && (rising || changed && (low || q.floor.out.y < 0.989))) {
          const depth = this.slopeRoom(p, a + 2)
          if (depth <= 0.001) continue
          const step = low ? depth : Math.min(depth, 2.4 * dt * size.shoulder)
          reach(p, a, P[k] + _ramp.x * step, P[k + 1] + _ramp.y * step, P[k + 2] + _ramp.z * step,
            P[j] - P[o], P[j + 1] - P[o + 1], P[j + 2] - P[o + 2])
          p.hang(a + 3)
        }
      }
    }
    this.slopeYaw = yaw
    for (let i = 0; i < shins.length; i++) shins[i] = G[4 * B.thighL + i]
  }

  /** Sample the ground at the boot or behind the seat. Its height relative to
   * the pose and its normal in the model give the actual supporting plane.
   * Returns the vertical lift, and in _ramp its direction along the normal. */
  private slopeRoom(pose: Pose, i: number) {
    const { at: e, P, size } = pose
    const scale = Math.hypot(e[8], e[10]), u = i * 3
    if (scale < 1e-5) return 0
    const c = e[10] / scale, s = e[8] / scale, seat = i === B.hips
    const x = seat ? P[0] : lerp(P[u], P[u + 3], 0.68)
    const z = seat ? P[2] - 0.17 * size.shoulder : lerp(P[u + 2], P[u + 5], 0.68)
    const high = Math.max(P[u + 1], P[u + 4]) + 0.36 * size.shoulder
    const hit = this.c.g.physics.ground(e[12] + e[0] * x + e[8] * z, e[14] + e[2] * x + e[10] * z, e[13] + scale * high, this.c)
    if (!hit || hit.normal.y < 0.42) return 0
    const n = hit.normal, nx = (c * n.x - s * n.z) / n.y, nz = (s * n.x + c * n.z) / n.y
    _ramp.set(nx, 1, nz).multiplyScalar(1 / (1 + nx * nx + nz * nz))
    const floor = (hit.y - e[13]) / scale + nx * x + nz * z
    if (seat) return Math.min(this.body.seat(pose, floor + 0.012 * size.shoulder, nx, nz), 0.24 * size.shoulder)
    const need = floor - this.body.sole(pose, i, nx, nz) + 0.012 * size.hip
    return clamp(need, -0.32 * size.shoulder, 0.39 * size.shoulder)
  }

  /** Where he rolls, dives, lies or kneels, nothing of him is under the floor: his trunk is lifted, then hands, elbows, feet and knees come up onto it, and fingers and toes lie on it. In the air the floor is that on which he will come down, once he is over it: before that he is still in front of its edge. */
  private clear(p: Pose, q: Cue, impact: number, dt: number) {
    const { G, P } = p, { size, toe } = this.body, h = size.hip, n = q.floor.out, c = Math.cos(q.yaw), s = Math.sin(q.yaw), lies = q.on === 'ground' || q.on === 'down', nx = lies ? n.x * c - n.z * s : 0, ny = lies ? n.y : 1, nz = lies ? n.x * s + n.z * c : 0
    if (q.water && p.at[5] > 1e-5 && p.at[13] - q.water.bed < 1.8 * size.shoulder * p.at[5]) this.seabed(p, q.water.bed)
    if (this.limbs.descending) {
      // Here the supporting surfaces are the treads under the boots.
      // The smoothed height of the hips lies somewhere between them.
      for (const [i, f] of TOES) {
        const room = this.limbs.all[f].held ? 0 : this.limbs.toeSpace(f) / this.body.front
        this.releaseToe(G, i, flatten(G, i, 0, 1, 0, room), dt)
      }
      return
    }
    const landing = q.body.name === 'land_hard' || q.body.name === 'pound_jump'
    const hit = landing && this.fall.flew.name === 'pound' && impact >= 0 && impact < 0.14
    const air = q.landing && q.landing.y < q.pos.y + 0.02 ? q.landing.y - q.pos.y : -9
    // A high point under the trailing heel, or a rising landing in front
    // of him, can touch a boot before the centre comes down.
    const riding = q.on === 'ground' && (this.afterSlide > 0 || this.downhill > 0 ||
      q.body.name === 'go' && !q.job && !this.limbs.onSteps && this.c.skills.falls &&
      (p.at[13] - q.pos.y > 0.12 * p.at[5] * h || q.floor.grade < -0.57 && this.v > 2.5))
    this.seatLift = Math.max(0, this.seatLift - 2.65 * dt * size.shoulder)
    if (q.on === 'air') {
      if (this.seatLift) for (let i = 1; i < P.length; i += 3) P[i] += this.seatLift
      const landingSoon = this.falls && n.y < 0.998 && q.landing && q.landing.t < 0.09
      if (this.afterSlide || landingSoon) for (const [a] of LEGS_) {
        const o = a * 3, j = o + 3, k = j + 3
        if (!landingSoon && P[k + 2] > 0 || P[k + 1] > 0.47 * size.shoulder) continue
        const up = Math.min((landingSoon ? 0.17 : 0.106) * size.shoulder, this.slopeRoom(p, a + 2))
        if (up <= 0) continue
        reach(p, a, P[k], P[k + 1] + up, P[k + 2], P[j] - P[o], P[j + 1] - P[o + 1], P[j + 2] - P[o + 2])
        p.hang(a + 3)
      }
    }
    const floor = hit ? clamp((this.fall.surface - p.at[13]) / Math.hypot(p.at[4], p.at[5], p.at[6]), -h, 0.12 * h)
      : q.on === 'air' ? air : !lies ? -9 :
        riding ? clamp((q.pos.y - p.at[13]) / Math.hypot(p.at[4], p.at[5], p.at[6]), -0.86 * h, 0.16 * h) : 0
    if (floor < -h || ny < 1e-4) {
      for (const [i] of TOES) this.releaseToe(G, i, 0, dt)
      return
    }
    const sx = nx / ny, sz = nz / ny, { front, fingers, palm } = this.body
    // As soon as the toes can touch the landing surface let them hinge against it.
    if (q.on === 'ground' || q.on === 'air') for (const [i, f] of TOES) {
      let here = floor
      // The trailing toes still hinge on the thing that caught them,
      // even if the rest of him has already stumbled past it.
      if (q.on === 'ground' && q.body.name === 'stumble' && q.body.t < 0.23 && ny > 0.96) {
        const e = p.at, j = i * 3
        const x = e[12] + e[0] * P[j] + e[8] * P[j + 2], z = e[14] + e[2] * P[j] + e[10] * P[j + 2]
        for (let k = 0; k < 2; k++) {
          const lead = 0.55 * front * k
          const top = this.c.g.physics.ground(x + e[8] * lead, z + e[10] * lead, e[13] + e[5] * (P[j + 1] + 0.076 * h), this.c)
          if (top && top.normal.y > 0.54) here = Math.max(here, (top.y - e[13]) / e[5])
        }
      }
      const flex = flatten(G, i, nx, ny, nz, this.limbs.all[f].held ? 0 : (-below(here, sx, sz, P, i * 3) - toe) / front)
      this.releaseToe(G, i, flex, q.on === 'air' || riding || this.limbs.onSteps ? dt : 1)
    }
    let up = riding ? this.body.seat(p, floor + 0.006 * size.shoulder, sx, sz) : this.body.lift(p, floor, sx, sz)
    if (riding) {
      // The knee can pass close to the incline as the heel comes through.
      // Give it room by rising a little before turning the knee outwards.
      if (P[1] < 0.65 * size.shoulder) up = Math.max(up, this.slopeRoom(p, B.hips))
      if (P[1] > 0.28 * h) {
        const low = Math.max(below(floor, sx, sz, P, 3 * B.calfL), below(floor, sx, sz, P, 3 * B.calfR))
        up = Math.max(up, Math.min(this.seatLift + 5.9 * dt * size.shoulder, 0.25 * h, low + 0.195 * h))
      }
      this.seatLift = up = Math.max(up, this.seatLift)
    }
    // Keep the planted heel on the floor as the hips rise over it.
    if (q.on === 'down' && q.body.name === 'get_up') {
      const sole = Math.min(this.body.sole(p, B.footR, sx, sz), this.body.sole(p, B.footL, sx, sz))
      up = Math.max(up, floor - sole)
    }
    if (this.rising || q.body.name === 'land_roll' && q.body.beat === 'over') {
      // An elbow can take the weight just before the shoulder. Let it support
      // the trunk, or a long arm can flip to the other side of its wrist.
      const low = Math.max(below(floor, sx, sz, P, 3 * (B.armL + 1)), below(floor, sx, sz, P, 3 * (B.armR + 1)))
      const onShoulder = this.rising ? smooth(0.18, 0.22, q.body.t) : smooth(0.15, 0.215, q.body.t)
      up += clamp(low + this.body.elbow + 0.006 * h - up, 0, 0.085 * h) * (1 - onShoulder)
    }
    if (up > 0) for (let i = 1; i < P.length; i += 3) P[i] += up
    else if (!hit && !riding && q.on !== 'air' && Math.min(P[3 * B.handL + 1], P[3 * B.handR + 1]) > floor + fingers + palm && Math.min(P[10], P[16] - 0.1 * h) > floor + 0.5 * h && (q.going || Math.min(P[KNEES[0]], P[KNEES[1]]) > floor + 0.2 * h)) return
    let deep = 0
    for (const [a, aside] of LIMBS) {
      const j = (a + 1) * 3, e = j + 3, arm = a < B.thighL
      // Over an edge a hand may be lower than what he lies on: it holds on to something down there.
      if (arm && q.on === 'down' && this.limbs.all[a === B.armL ? 'handL' : 'handR'].grip && below(floor, sx, sz, P, e) > 0.08 * h) continue
      const ball = arm ? -h : below(floor, sx, sz, P, e + 3) + toe
      // The tangent to a bank can pass through a raised arm well above
      // the bank itself. It is not taking any weight there.
      if (riding && arm && Math.abs(sx) > 0.14 && P[e + 1] > P[1]) continue
      const thickness = arm ? this.body.wrist(G, a + 2, sx, sz) : Math.max(this.body.ankle, 0.075 * h)
      const short = riding && !arm ? this.slopeRoom(p, a + 2) :
        Math.max(below(floor, sx, sz, P, e) + thickness, (ball + Math.sqrt(ball * ball + 2.5e-3 * h * h)) / 2 - 0.01 * h)
      // Keep a planted boot where it took the weight while the body rises to clear its armour.
      const shortStep = h < 0.55 * size.shoulder && q.body.name === 'go' && !!q.job && !q.body.clip
      const planted = up > 0 && !arm && (shortStep || this.limbs.all[a === B.thighL ? 'footL' : 'footR'].held)
      if (planted || short > 0) {
        const o = a * 3, by = planted && !riding ? -up : Math.max(planted ? -up : 0, short)
        _v.set(P[j] - P[o], P[j + 1] - P[o + 1], P[j + 2] - P[o + 2])
        reach(p, a, P[e], P[e + 1] + by, P[e + 2], _v.x, _v.y, _v.z)
        if (!arm) p.hang(a + 3)
      }
      const sag = below(floor, sx, sz, P, j) + (arm ? this.body.elbow : 0.083 * h)
      if (sag > 0) lift(p, a, sag, sx, sz)
      if (arm || q.on === 'down') flatten(G, arm ? a + 2 : a + 3, nx, ny, nz, -below(floor, sx, sz, P, arm ? e : e + 3) / (arm ? fingers : front), arm ? aside : 0)
      // The plane at the hips can run right through the air above the
      // summit. Measure the boot against the surface it is actually on.
      if (!arm) deep = Math.max(deep, riding ? this.slopeRoom(p, a + 2) - 0.012 * h :
        below(floor, sx, sz, P, e + 3) + toe)
    }
    if (hit) {
      // Keep the lower boot on the surface through the compression, even on a sinking platform.
      // Release it as the legs extend. A lift for clearance lasts a little longer.
      const sole = Math.min(this.body.sole(p, B.footL, sx, sz), this.body.sole(p, B.footR, sx, sz)), delta = floor - sole
      const correction = delta < 0 ? delta * (1 - smooth(0.016, 0.052, impact)) : delta
      const by = clamp(correction + 0.003 * h, -0.15 * h, 0.105 * h) * (1 - smooth(0.08, 0.133, impact))
      for (let j = 1; j < P.length; j += 3) P[j] += by
    }
    if (lies) this.limbs.seen.under = deep * this.c.scale.y
  }

  /** Nothing of a swimmer is in the bed. Arms and legs that would reach into it fold, as they do on land: so he comes from his feet onto his
   * chest and back again without a hop. Only where his trunk itself comes too close is all of him lifted. */
  private seabed(p: Pose, bed: number) {
    const { P, size } = p, ease = 0.12 * size.shoulder; let up = -ease
    for (const [i, radius] of TRUNK_) up = Math.max(up, this.intoBed(p, i, radius, bed))
    // Start rounding the turn just before touching bottom.
    if (up < ease) up = (up + ease) ** 2 / (4 * ease)
    if (up > 0) for (let j = 1; j < P.length; j += 3) P[j] += up
    for (const [a] of LIMBS) {
      const o = a * 3, j = o + 3, e = j + 3, leg = a >= B.thighL, soft = 0.03 * size.shoulder
      const by = Math.max(this.intoBed(p, a + 2, leg ? 0.085 : 0.18, bed), leg ? this.intoBed(p, a + 3, 0.14, bed) : -9)
      if (by > -soft) {
        // A leg that is straight bends as a knee does, towards the side that he turns his chest to.
        _v.set(P[j] - P[o], P[j + 1] - P[o + 1], P[j + 2] - P[o + 2]); if (leg) _v.set(0, 0, 1).applyQuaternion(_q.fromArray(p.G, 0))
        reach(p, a, P[e], P[e + 1] + (by < soft ? (by + soft) ** 2 / (4 * soft) : by), P[e + 2], _v.x, _v.y, _v.z); if (leg) p.hang(a + 3)
      }
      const sag = this.intoBed(p, a + 1, 0.14, bed); if (sag > 0) lift(p, a, sag, 0, 0)
    }
  }
  /** Metres of his by which a joint, and what of the body is around it, is in the bed; below 0 it is over it. There can be deep water under a
   * jetty: a ray from the sky finds the deck even when just one finger reaches beneath it. So it follows the slope of the land, or takes the
   * depth of the pool where there is none. */
  private intoBed({ P, G, at: e, size }: Pose, i: number, radius: number, bed: number): number {
    const j = 3 * i, scale = e[5], { terrainHeight } = this.c.g; if (P[j + 1] - radius * size.hip > 1.3 * size.shoulder) return -9
    const x = e[12] + P[j] * e[0] + P[j + 2] * e[8], z = e[14] + P[j] * e[2] + P[j + 2] * e[10]; let deep = ((terrainHeight?.(x, z) ?? bed) - e[13]) / scale - P[j + 1] + radius * size.hip
    // Short limbs can have a longer reach than it seems. The visor leads on a dive, and the toes reach furthest on the kick up.
    const points = this.body.outline(i); if (!points) return deep; const turned = _q.fromArray(G, 4 * i)
    for (let k = 0; k < points.length; k += 3) { const v = _v.fromArray(points, k).applyQuaternion(turned), here = terrainHeight?.(x + e[0] * v.x + e[8] * v.z, z + e[2] * v.x + e[10] * v.z) ?? bed; deep = Math.max(deep, (here - e[13]) / scale - P[j + 1] - v.y + 0.027 * size.shoulder) }
    return deep
  }

  /** After pushing off, unfold the toe over a few pictures. A planted
   * shoe still conforms to the surface immediately. */
  private releaseToe(g: Float32Array, i: number, angle: number, dt: number) {
    const j = i === B.toeL ? 0 : 1
    const bend = this.toeBend[j] = Math.max(angle, this.toeBend[j] - 18 * dt)
    if (bend > angle) {
      const x = (angle - bend) * 0.5
      _q.fromArray(g, i * 4).multiply(_r.set(Math.sin(x), 0, 0, Math.cos(x))).toArray(g, i * 4)
    }
  }
  /** Remember the edge while the hands let go and the trailing foot comes over. */
  private lastEdge?: Grip
  /** Keep each boot on the near side until it has cleared the top. */
  private fence(p: Pose, q: Cue, vault: boolean) {
    const holding = q.holds.handL ?? q.holds.handR
    const hand = holding?.grip ?? (vault ? undefined : this.lastEdge)
    this.lastEdge = vault ? undefined : hand
    if (!hand) return
    const { P, at: e } = p, pt = gripDrawn(hand, _v), unit = Math.sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]), h = this.body.size.hip
    // Under a beam the feet can still swing freely. Draw them back as the
    // hips rise, before the leading knee comes up, without arresting the swing.
    const swing = q.body.name === 'pull_up' && !q.holds.footL && !q.holds.footR && (q.ledge?.rise ?? 0) > 1.2 * h * unit
    const brace = swing ? smooth(0, 0.11, q.body.t) : 1
    const top = (pt.y - e[13]) / unit, edge = ((pt.x - e[12]) * e[8] + (pt.z - e[14]) * e[10]) / (unit * unit) - (vault ? 0.09 : (hand as Rungs).inset ?? 0) / unit
    for (const [a, key] of LEGS_) {
      const k = a * 3, foot = k + 6, toe = foot + 3
      // Once stepping on top, the sole can plant at its true height.
      const step = !vault && this.limbs.all[key].grip?.kind === 'point'
      // The trailing heel can still be turned sideways while it passes the
      // edge. Measure the whole boot on both faces and lead with the heel.
      const trailing = step && a === B.thighL
      const along = (trailing ? -this.body.sole(p, a + 2, 0, -1, 0) :
        Math.max(P[foot + 2] + 0.075 * h, P[toe + 2] + 0.122 * h)) - edge
      const under = top - (trailing ? this.body.sole(p, a + 2, 0, 0) :
        Math.min(P[foot + 1] - (step ? this.body.ankle : 0.08 * h), P[toe + 1] - (step ? this.body.toe : 0.055 * h)))
      if (along <= 0 || under <= 0) continue
      const below = under / h
      const stop = vault ? smooth(0.015, 0.17, below) : trailing ? smooth(0.09, 0.27, below) : smooth(0, 0.09, below)
      const back = brace * Math.min(0.38 * h, along) * stop
      const up = Math.min((vault ? 0.17 : trailing ? 0.29 : 0.055) * h, under) *
        (1 - (trailing ? smooth(0.3, 0.57, below) : smooth(0.17, 0.38, below)))
      reach(p, a, P[foot], P[foot + 1] + up, P[foot + 2] - back, P[k + 3] - (P[k] + P[foot]) / 2, P[k + 4] - (P[k + 1] + P[foot + 1]) / 2, P[k + 5] - (P[k + 2] + P[foot + 2]) / 2, true); p.hang(a + 3)
    }
  }

  /** A raised knee often reaches a wall before a hand is on the top. Leave room
   * for the front of the knee and the shin just below it as it goes by. */
  private kneeRoom(p: Pose, j: number) {
    const { P, at: e } = p, size = this.body.size.hip, scale = e[5], x = P[j], y = P[j + 1], z = P[j + 2]
    if (z < 0.04 * size || y <= 0.12 * size || scale < 1e-4) return Infinity
    _v.set(e[12] + e[0] * x, e[13] + scale * (y - 0.055 * size), e[14] + e[2] * x)
    const reach = (z + 0.14 * size) * scale
    const room = this.c.g.physics.room(_v, _n.set(e[8], 0, e[10]).normalize(), 0.095 * size * scale, reach, this.c)
    return room > 0.01 && room < reach ? room / scale : Infinity
  }

  /** As the knee comes up on approach the boot can reach farther still. */
  private bootRoom(p: Pose, a: number) {
    const { P, at: e } = p, size = this.body.size.hip, scale = e[5]
    const hip = a * 3, knee = hip + 3, ankle = knee + 3
    const tip = Math.max(P[ankle + 2], P[ankle + 5]) + this.body.front
    if (tip <= 0.12 * size || P[ankle + 1] <= 0.04 * size || scale < 1e-4) return
    const x = P[ankle], probe = _v.set(e[12] + x * e[0], e[13] + P[ankle + 1] * scale, e[14] + x * e[2])
    const d = this.c.g.physics.room(probe, _n.set(e[8], 0, e[10]).normalize(), 0.025 * size * scale, tip * scale, this.c)
    if (d <= 0.01 || d >= tip * scale) return
    const deep = -this.body.sole(p, a + 2, 0, -1, 0) - d / scale - 0.015 * size
    if (deep <= 0) return
    reach(p, a, x, P[ankle + 1], P[ankle + 2] - deep, P[knee] - P[hip], P[knee + 1] - P[hip + 1], P[knee + 2] - P[hip + 2])
    p.hang(a + 3)
  }

  /** The two palms define a ceiling even on sloping rungs. Tip the
   * helmet just far enough to clear it as the hips swing under. */
  private underRung(p: BodyPose, points: Float32Array) {
    const at = _hp.fromArray(p.P, 3 * B.head), rotation = _hq.fromArray(p.G, 4 * B.head)
    const limit = Math.min(this.limbs.palm(0).y, this.limbs.palm(1).y) - at.y - 0.058 * p.size.shoulder
    const axis = _ca.set(-1, 0, 0)
    let low = 0, high = 1.85
    for (let k = 0; k < 9; k++) {
      const by = k ? (low + high) / 2 : 0
      const up = _cn.set(0, 1, 0).applyQuaternion(_hr.setFromAxisAngle(axis, by).multiply(rotation).invert())
      let clear = true
      for (let j = 0; j < points.length; j += 3) if (_cv.fromArray(points, j).dot(up) > limit) { clear = false; break }
      if (!clear) low = by
      else if (!k) return
      else high = by
    }
    turn(p, B.head, B.head, _hr.setFromAxisAngle(axis, high), at)
  }
  // An oversized helmet can extend past the collision capsule. Remember
  // the correction in world axes through a change of heading.
  private brace = 0
  private readonly headTilt = new Vector3()
  private visor(p: BodyPose, q: Cue, dt: number, reset: boolean): boolean {
    const points = this.body.head
    if (!points) return false
    if (q.body.name === 'bars' && q.holds.handL && q.holds.handR && p.size.hip < 0.55 * p.size.shoulder) this.underRung(p, points)
    const { P, G, at: e } = p, scale = Math.hypot(e[4], e[5], e[6])
    if (scale < 1e-5) return false
    const c = e[10] / scale, s = e[8] / scale, j = 3 * B.head
    const job = q.job?.name, move = q.body.name, bows = move === 'go' && (job === 'chop' || job === 'mine' || job === 'hammer') /* over what he works on */, lip = bows || move === 'lower' || move === 'pull_up'
    const check = move === 'go' && (!job || job === 'door' || job === 'take' || job === 'key' || job === 'gate') ||
      lip || move === 'rebuff' || move === 'sidle' || move === 'jump' || move === 'air_jump' || move === 'two_steps' || move === 'ladder' || move === 'hang' || move === 'climb' || move === 'fall'
    const ask = _want.set(0, 0, 0), v = this.headTilt
    // Both hands under a rising gate need more room in front of the face.
    // Share the lean with the chest until the shoulders have turned
    // away. Dropping it as the palms let go throws the head back.
    // Whoever has long legs leans with his whole back, and that is what comes up again.
    const palms = move === 'rebuff' || !!this.habits?.facing
    this.brace = move === 'sidle' || p.size.hip >= 0.55 * p.size.shoulder ? 1 : reset || move !== 'go' && !palms ? 0 : palms ? Math.min(1, this.brace + dt * 15) : Math.max(0, this.brace - dt * 7.5)
    const gate = job === 'gate' || bows, through = gate ? 0.25 : lerp(TORSO, 0.74, smooth(0, 0.77, this.brace))
    if (check) {
      // Start inside the footprint so even a visor already through a thin
      // wall finds the face on this side. Find its normal in model space.
      const head = _hp.fromArray(P, j), rotation = _hq.fromArray(G, B.head * 4)
      const center = this.body.headCenter(_cp).applyQuaternion(rotation).add(head)
      const probe = _probe.set(e[12] + 0.48 * scale * (center.x * c + center.z * s),
        e[13] + scale * center.y, e[14] + 0.48 * scale * (center.z * c - center.x * s))
      const side = this.c.g.physics.surface(probe, _hit, this.c, q.pickup)
      if (side) {
        const n = _cn.copy(probe).sub(_hit), distance = n.length() / scale
        if (distance > 1e-4 && distance < this.body.size.shoulder && (lip || Math.abs(n.y) < 0.92 * scale * distance)) {
          n.set(n.x * c - n.z * s, n.y, n.x * s + n.z * c).normalize().multiplyScalar(side)
          const x = (_hit.x - e[12]) / scale, z = (_hit.z - e[14]) / scale
          const point = _surface.set(c * x - s * z, (_hit.y - e[13]) / scale, c * z + s * x)
          const base = _ch.fromArray(P, 3 * B.spine)
          const gap = base.dot(n) - point.dot(n)
          // A vertical face tips the head away from the wall. Over the
          // lip there can be a horizontal surface directly below the chin.
          const axis = Math.abs(n.y) > 0.98 ? _ca.set(-1, 0, 0) : _ca.set(n.z, 0, -n.x).normalize()
          const a = clearHead(points, _cv.subVectors(head, base), rotation, axis, n, gap, through, gate ? 1.06 : 0.68)
          ask.set(axis.x * c + axis.z * s, 0, axis.z * c - axis.x * s).multiplyScalar(a)
        }
      }
    }
    const fast = move === 'jump' || move === 'air_jump' || gate
    const rate = ask.lengthSq() > v.lengthSq() ? fast ? 126 : 90 : gate && q.going ? 15 : 18
    v.lerp(ask, reset ? 1 : 1 - Math.exp(-rate * dt))
    const angle = v.length()
    if (angle < 1e-5) return false
    const axis = _ca.set(v.x * c - v.z * s, 0, v.z * c + v.x * s).normalize()
    turn(p, B.spine, B.handR, _hr.setFromAxisAngle(axis, angle * through), _cp.fromArray(P, 3 * B.spine))
    turn(p, B.head, B.head, _hr.setFromAxisAngle(axis, angle * (1 - through)), _cp.fromArray(P, j))
    return angle > 1e-3
  }

  private readonly kneeAngle = [0, 0]
  /** Where a hand or a foot is on a wall, no knee and no foot of his goes into it: a foot that is free is led out before it, and a knee goes round outwards until it only touches. */
  private beside(p: Pose, q: Cue, dt: number) {
    const vault = q.body.name === 'vault'
    if (vault || q.ledge) this.fence(p, q, vault)
    else this.lastEdge = undefined
    const { P, at: e } = p, h = q.holds, size = this.body.size.hip, hand = planeOf(h.handL) ?? planeOf(h.handR); let g: Grip | undefined, nx = 0, ny = 0, nz = 0, far = 0
    const point = q.body.name === 'two_steps' ? (h.footL ?? h.footR)?.grip ?? this.limbs.lastStep : undefined
    const flight = q.on === 'air' && (q.body.name === 'jump' || q.body.name === 'fall'), facing = q.on === 'ground' ? this.habits?.facing : undefined
    for (const [a, foot, other, side] of LEGS_) {
      // Round a corner each leg has the wall that its own foot is on.
      const leg = side === 1 ? 0 : 1, on = planeOf(h[foot]) ?? hand ?? planeOf(h[other]) ?? point ?? facing
      const o = a * 3, j = o + 3, c = o + 6
      if (!on) {
        if (!q.ledge && !flight) { this.kneeAngle[leg] = 0; continue }
        far = this.kneeRoom(p, j)
        if (flight) this.bootRoom(p, a)
        if (far === Infinity && !this.kneeAngle[leg]) continue
        nx = ny = 0; nz = -1
      } else if (on !== g) { // Out of the wall and how far it is, as the model has it.
        g = on; const n = wayDrawn(on, on.out, _n); let off = on.at.x; if (on.along || on.kind === 'point') { gripDrawn(on, _v); off = n.x * (e[12] - _v.x) + n.y * (e[13] - _v.y) + n.z * (e[14] - _v.z) }
        const k = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], x = (n.x * e[0] + n.y * e[1] + n.z * e[2]) / k, y = (n.x * e[4] + n.y * e[5] + n.z * e[6]) / k, z = (n.x * e[8] + n.y * e[9] + n.z * e[10]) / k, l = Math.sqrt(x * x + y * y + z * z) || 1; nx = x / l; ny = y / l; nz = z / l; far = off / Math.sqrt(k)
      }
      const deep = !on ? 0 : point || on.palm === 'flat' && Math.abs(ny) < 0.2 ?
        Math.max(0, 0.009 - far - this.body.sole(p, a + 2, nx, nz, ny)) :
        this.limbs.all[foot].grip ? 0 : Math.max(0, 0.09 * size - far - nx * P[c] - ny * P[c + 1] - nz * P[c + 2],
          0.05 * size - far - nx * P[c + 3] - ny * P[c + 4] - nz * P[c + 5])
      if (deep > 0) { reach(p, a, P[c] + nx * deep, P[c + 1] + ny * deep, P[c + 2] + nz * deep, P[j] - (P[o] + P[c]) / 2, P[j + 1] - (P[o + 1] + P[c + 1]) / 2, P[j + 2] - (P[o + 2] + P[c + 2]) / 2, true); p.hang(a + 3) }
      // The knee goes on a circle about the line from hip to foot. u: where it is on that, v: where it would be a quarter of the way on.
      const at = _v.set(P[o], P[o + 1], P[o + 2]), d = _n.set(P[c], P[c + 1], P[c + 2]).sub(at).normalize(), u = _w.set(P[j], P[j + 1], P[j + 2]).sub(at), t = u.dot(d), v = _u.crossVectors(d, u.addScaledVector(d, -t)), mid = (on ? 0.07 : 0.025) * size - far - nx * (at.x + d.x * t) - ny * (at.y + d.y * t) - nz * (at.z + d.z * t)
      const A = nx * u.x + ny * u.y + nz * u.z, B = nx * v.x + ny * v.y + nz * v.z, S = Math.sqrt(A * A + B * B)
      // At a corner the new contact plane may arrive in a single tick. Keep the
      // bend on the same side of the leg while the knee swings around to it.
      const last = this.kneeAngle[leg], by = (on ? 18 : 26) * dt
      let goal = 0
      if (mid > A && S >= 1e-4) {
        let way = Math.atan2(B, A)
        if (last) way = last + wrapAngle(way - last)
        else if (Math.abs(way) > 2.6 && way * v.x * side < 0) way -= 2 * Math.PI * Math.sign(way)
        goal = way - Math.sign(way) * Math.acos(clamp(mid / S, -1, 1))
      }
      const angle = this.kneeAngle[leg] = last + clamp(goal - last, -by, by)
      if (angle) turn(p, a, a + 1, _q.setFromAxisAngle(d, angle), at)
    }
  }

  // ---- the moment that is drawn ----
  private moment(b: Cue, n: Cue, alpha: number): Note {
    const { at: q, c } = this, k = n.still ? 1 : alpha, late = this.late = (1 - k) * STEP
    // On the ground a flight goes on until it is over.
    const { fall } = this, rebound = n.body.name === 'pound_jump' && fall.flew.name === 'pound' || fall.late(n, k) < 0
    const falls = this.falls = !n.still && (n.on === 'ground' || n.on === 'down' || rebound) && fall.since(n, k) < 0
    q.tick = n.tick; q.still = n.still; q.on = falls || this.climb.drops && n.on === 'ground' ? 'air' : n.on; q.going = n.going && !falls; q.steps = n.steps; between(q.pos, b.pos, n.pos, k); between(q.vel, b.vel, n.vel, k); between(q.push, b.push, n.push, k); const turn = angleTo(b.yaw, n.yaw); q.yaw = Math.abs(turn) > AT_ONCE ? n.yaw : b.yaw + turn * k; q.turn = lerp(b.turn, n.turn, k); q.asked = lerp(b.asked, n.asked, k); q.tall = lerp(b.tall, n.tall, k); q.roof = n.roof
    q.ledge = n.ledge; q.seat = n.seat; q.blow = n.blow; q.guard = n.guard; q.aim = n.aim; q.hid = lerp(b.hid ?? 0, n.hid ?? 0, k); q.bare = !!n.bare; q.mate = n.mate; q.rider = n.rider; q.ail = n.ail; q.toy = n.toy
    const { music } = c.g as { music?: { beat: number; bpm: number } }, tune = q.tune ??= { at: 0, pace: 0 }, plays = music?.beat; tune.pace = plays ? music!.bpm / 60 : QUIET; tune.at = plays || (n.tick - 1 + k) * STEP * QUIET
    q.overhead = lerp(b.overhead ?? 0, n.overhead ?? 0, k)
    if (n.water) {
      const to = n.water, from = b.water ?? to; q.water = q.pool
      q.pool.bed = lerp(from.bed, to.bed, k); q.pool.depth = lerp(from.depth, to.depth, k); q.pool.room = lerp(from.room, to.room, k)
    } else q.water = undefined
    q.floor.host = n.floor.host; between(q.floor.out, b.floor.out, n.floor.out, k); between(q.floor.push, b.floor.push, n.floor.push, k); q.floor.grade = lerp(b.floor.grade, n.floor.grade, k); q.floor.treads = n.floor.treads; q.plays = n.plays; q.holds = n.holds; q.look = n.look
    // A falling body can pass the ray's landing plane one tick before it is
    // grounded. Keep that last approach rather than flinging both arms back out.
    const last = !n.landing && n.on === 'air' && b.on === 'air' && n.vel.y <= 0 && b.landing && b.landing.t < 0.04 && n.pos.y >= b.landing.y - 0.15 ? b.landing : null
    // At the foot of a ladder he can be stopped at floor height for a
    // few pictures before he stands. Keep the brace until then.
    const stopped = !n.landing && !last && !n.still && n.body.name === 'fall' && n.on === 'air' && b.on === 'air' &&
      n.vel.y <= 0 && n.vel.y >= -0.3 && q.landing && q.landing.t < 0.04 &&
      n.pos.y >= q.landing.y - 0.12 && n.pos.y < q.landing.y + 0.04
    const L = n.landing ?? last ?? (stopped ? q.landing : null)
    if (L || falls) {
      q.landing = q.end
      q.end.t = falls ? -fall.since(n, k) : stopped ? 0 : Math.max(0, L!.t + late - (last ? STEP : 0))
      q.end.y = falls ? n.pos.y : L!.y
      q.end.speed = falls ? fall.expected : L!.speed
    } else q.landing = null
    // A leap begins with all of its speed, a tap ends it at once, and so does the first step of a walk begin: nothing of him is on the way from the one to the other.
    if (falls) q.vel.y = -fall.speed; else if (begins(b, n) || cut(b, n)) q.vel.y = n.vel.y
    // Use the direction of the blow even on its first frame. Taking the
    // direction of the preceding walk can put the recoil on the wrong side.
    if (n.going && (!b.going || n.body.name !== b.body.name && (n.body.name === 'stagger' || n.body.name === 'squeeze' || n.body.name === 'sidle'))) { q.vel.x = n.vel.x; q.vel.z = n.vel.z }
    const like = this.gather(b, n); const airs = this.carry(b, n), goes = b.going && n.going; this.like = goes ? lerp(this.liked, like, k) : like; this.airs = goes ? lerp(this.aired, airs, k) : airs
    { const from = falls || !begins(b, n) ? this.flown : 0, to = falls ? 1 : this.flight(b, n); this.share = falls ? 1 : from + (to - from) * k; this.passes = falls ? 0 : (Math.min(1, to) - Math.min(1, from)) / STEP }
    if (falls) { const s = fall.flew; show(q.body, s.name, s.move, s.t + fall.gone(n, k), s.seconds, s.side, s.stretch); q.body.clip = s.clip; q.body.loop = s.loop; q.body.way = s.way } else this.earlier(q.body, n.body); q.job = n.job && this.earlier(q.hands, n.job); const v = this.v = Math.sqrt(q.vel.x * q.vel.x + q.vel.z * q.vel.z); this.way = v > 0.2 ? wrapAngle(yawOf(q.vel.x, q.vel.z) - q.yaw) : 0
    // A trip can start on ice with the body pointing across its path. Let the
    // recovery step come round under the chest while it pitches forward.
    if (q.body.name === 'stumble') this.way *= smooth(0, 0.14, q.body.t)
    // How fast his feet go round is told by the rules. Where they set the round anew it is worked out.
    const own = paceOf(n.body.move.stride, v, c.height, leggy(c)), d = b.going && n.going ? (n.phase - b.phase + 1) % 1 * 120 : 0; this.pace = d > 0.1 && d < Math.max(10, 2 * own) ? d : own
    // In flight the footfall clock may have stopped at a change of foot. Rewinding it
    // on every picture between ticks would alternate the leading knee on the way down.
    q.phase = this.phase = falls ? fall.phase : !n.going && n.phase === b.phase ? n.phase : (n.phase - late * this.pace / 2 + 1) % 1
    return q
  }
  private earlier(to: Showing, s: Showing) { show(to, s.name, s.move, Math.max(0, s.t - this.late), s.seconds, s.side, s.stretch, s.times); to.clip = s.clip; to.loop = s.loop; to.way = s.way; return to }

  // ---- what drives which part ----
  private find(before: Cue, now: Cue, q: Cue, lifted?: 'stand' | 'hang') {
    // Setting down a load bends the knees with the hands. Playing the crouch as well makes them rise too soon.
    const { c, all } = this, m = q.body, look = m.move.look, lowering = q.job?.name === 'set_down' && m.name === 'crouch' && !m.clip
    const own = !lowering && !!(m.clip || look.clip || look.stance) && !(q.going && WAYS[m.name]); this.n = 0; this.struck = -1; if (!this.falls) this.up = this.rise(before, now); this.mid = this.middle(before, now); const S = this.next(ALL)
    if (lifted) { this.stands(S); const T = lifted === 'hang' && this.clips.get('ledge_hang'); if (T) { S.table = T; S.owner = lifted; S.x = this.round((this.age - this.late) / T.dur, T.loop); S.rate = 1 / T.dur; S.palm = 'hook' } } else
    if (q.going && (!own || look.part && look.part !== 'all')) { S.kind = GOES; S.legs = this.legs = this.legsFor(WAYS[m.name] ? m.name : 'go'); S.owner = S.legs; S.since = 0; S.x = this.phase; S.rate = this.pace / 2; S.comes = S.goes = this.sneaks(m) } else this.stands(S)
    if (own && !lifted) this.moves(this.next(PART[look.part ?? 'all'] || (m.side ? ARM_R : ARM_L)), m, this.falls ? this.fall.flew : before.body, this.falls ? this.fall.flew : now.body, q)
    if (q.job && (q.job.move.look.clip || q.job.move.look.stance || q.job.clip)) this.moves(this.next((PART[q.job.move.look.part ?? 'arms'] || (q.job.side ? ARM_R : ARM_L)) & (q.going ? ~LEGS : ALL)), q.job, before.job, now.job!, q)
    for (const a of q.plays) if (!a.ending && this.n < all.length) this.plays(a, q)
    // A stance over some parts says little of them: what is under it lies there as well.
    let left = ALL, open = ALL; for (let i = this.n - 1; i >= 0; i--) { const s = all[i], M = s.parts & left; s.mine = M; if (s.kind !== STANDS || M === ALL) left &= ~s.parts; for (let r = 0; r < 5; r++) if (M & open & 1 << r) this.top[r] = s; open &= ~s.parts }
  }
  /** Whom a game moves by hand stands on what is close below, or hangs from an edge beside him (perch.ts), though by the rules he falls. */
  private lifted(): 'stand' | 'hang' | undefined { const { c, perch_: p } = this; return c.lifted > 9 && p && p.kind !== 'air' && !c.skills.state ? p.kind : undefined }
  /** Up out of a sneak he comes by and by, as he went down, though he changes from a walk to a run meanwhile: seconds that are left of it. */
  private sneaks(m: Showing) { const own = m.move.look.join; if (own) return this.sneaked = own; const left = this.sneaked - m.t; if (left > 0.04) return left; return this.sneaked = 0 } private sneaked = 0
  private next(parts: number) { const s = this.all[this.n++]; s.parts = parts; s.stance = s.beat = ''; s.cut = false; s.look = null; s.table = null; s.mirrored = false; s.over = s.spin = s.pace = 0; s.share = 0; s.done = s.much = 1; s.comes = s.goes = 0; s.palm = undefined; return s }
  private legsFor(name: string): Legs {
    // A game may give him other moves while he goes.
    const N = this.named, w = this.clips.get('walk'), r = this.clips.get('run'), s = this.clips.get('sprint'); if (N[0] !== w || N[1] !== r || N[2] !== s) { N[0] = w; N[1] = r; N[2] = s; this.ways.clear() }
    let L = this.ways.get(name); if (!L) this.ways.set(name, L = new Legs(this.body, (n) => this.clips.get(n), name === 'go' ? rowsFor(this.own) : WAYS[name])); L.hurt = this.hurt; L.brake = this.brakes; L.quick = this.quick; return L
  }
  /** The legs he went on last. */ private legs?: Legs
  /** At ease, or as the game has him stand. Who then goes on slowly walks, though he has run before. */
  private stands(S: Source) { if (this.legs) this.legs.gait = 0; const { c, clips } = this, m = this.at.body, rest = m.clip ?? c.rest, T = rest === 'idle' && !c.holding('right') && !this.own('idle') && clips.get('idle_calm') || clips.get(rest) || clips.get('idle')!; S.kind = PLAYS; S.table = T; S.owner = 'rest'; S.since = 0; S.x = this.round((this.age - this.late) / T.dur, T.loop); S.rate = 1 / T.dur; if (rest !== 'idle') return; if (this.winded || this.hurt > 0.3 && !c.holding('right')) { S.stance = S.owner = this.winded ? 'winded' : 'sore'; if (!this.winded) S.much = this.hurt; S.comes = 0.5 } else if (this.proud > 0.06 && this.proud < 0.75) { S.stance = S.owner = 'proud'; S.comes = 0.26; S.goes = 0.4 } }
  /** A move by its look. */
  private moves(S: Source, m: Showing, b: Showing | undefined, n: Showing, q: Cue) {
    const falls = this.share > 1 && m.move.like === 'jump', look = falls ? FALLS : m.move.look, own = !m.clip && look.instead && this.own(look.instead, look.stance && Array.isArray(look.cut) ? look.cut[0] : 0) ? look.instead : undefined, name = m.clip ?? own ?? (look.strikes && q.blow ? q.blow.clip : typeof look.clip === 'function' ? look.clip(q) : look.clip), since = Math.round(this.falls ? this.fall.tick - 1 - n.t / STEP : q.tick - n.t / STEP); S.look = look; S.owner = m.name; S.since = since; if (look.stance) S.beat = m.beat; S.stance = look.stance && !own && STANCES[look.stance] ? look.stance : ''; S.palm = look.palm; S.comes = S.goes = look.join ?? 0; const lasts = m.beat && !m.times ? m.move.beats![m.beat] * m.stretch : m.seconds, flies = !m.beat && lasts === Infinity; S.u = m.beat ? m.u : flies ? Math.min(1, this.share) : clamp(m.t / lasts); S.pace = flies ? this.passes : S.u < 1 ? 1 / lasts : 0
    S.mirrored = !!look.side && m.side !== (name && LEFT.has(name) ? 0 : 1); S.table = name ? this.clips.get(name, S.mirrored) : null; S.kind = S.table ? PLAYS : STANDS; if (!S.table && !S.stance) { if (name) S.table = this.clips.get(q.on === 'air' ? 'fall' : 'idle'); if (!S.table) { this.stands(S); return } S.kind = PLAYS }
    if (S.table) {
      if (look.strikes && q.blow) {
        const X = this.steel ??= new Steel(this.c, this.body), { free } = q.blow; X.takes(S.table, q.blow, q, m.t); S.x = X.at(m.t); S.rate = X.rate; S.beat = X.back ? 'back' : ''; S.comes = X.joins; this.struck = m.t; this.whole = m !== q.job; S.u = clamp(m.t / free); S.pace = S.u < 1 ? 1 / free : 0
      } else this.goes(S, S.table, m, b, n, q, look, !!own)
    }
    // Tapping jump shortens the flight. Keep enough time to extend the arms and finish the turn.
    if (m.name === 'pound_jump' && S.u > m.t / 0.68) { S.u = m.t / 0.68; S.pace = 1 / 0.68 }
    if (look.turn) {
      const { axis, rounds, from = 0, by = 0.85, even, on } = look.turn, past = !look.strikes && m.beat && m.beat !== firstOf(m.move.beats!), begun = on ? this.mid : 0
      const x = past ? 1 : clamp((S.u - from) / (by - from)), full = begun ? Math.sign(begun) * 2 * Math.PI - begun : 2 * Math.PI * (S.mirrored && axis !== 'x' ? -rounds : rounds)
      S.done = clamp((x - 0.85) / 0.15)
      // A full turn in a fifth of a second needs a flatter peak. Keep the ends at rest,
      // and give the join the derivative of the very same curve.
      const arc = x * (1 - x), fast = m.name === 'pound' && !even
      const turn = even ? x : x * x * (3 - 2 * x) + (fast ? arc * arc * (1 - 2 * x) : 0)
      const rate = even ? 1 : fast ? arc * (8 - 10 * arc) : 6 * arc
      S.over = begun + full * turn; S.spin = S.u >= from && x < 1 ? full * rate * S.pace / (by - from) : 0
    }
  }
  /** How far a recording has come that goes by the time of its move, by his way or by his flight, and how fast it goes on. */
  private goes(S: Source, T: Table, m: Showing, b: Showing | undefined, n: Showing, q: Cue, look: MoveLook, own: boolean) {
    const { gone, went } = this; S.x = this.through(T, m, look, q, gone - went * this.late / STEP); S.rate = 1 / T.dur
    // A move can switch both its clip and its clock, e.g. from strokes to treading
    // water. Subtracting times on different clips gives the join a fictitious speed.
    const switched = typeof look.clip === 'function' && !m.clip && !own && look.clip(this.c.cues.before) !== look.clip(this.c.cues.now)
    if (b && b.name === n.name && n.t > b.t && !switched) { let d = this.through(T, n, look, this.c.cues.now, gone) - this.through(T, b, look, this.c.cues.before, gone - went); if (T.loop) d -= Math.round(d); S.cut = look.by === 'rise' && cut(this.c.cues.before, this.c.cues.now); S.rate = S.cut ? 0 : d / STEP }
    // What he works on is higher or lower than it was in the recording.
    const { cut: parts, as } = look, { hit } = this.c.cues.now; if (m === q.job && (this.strikes = !!hit && !!as && !!parts && !Array.isArray(parts))) {
      const k = T.dur / as![1], hits = ((parts as Record<string, readonly [number, number]>).swing[1] - as![0]) * k + (T.hit ?? as![0] * k)
      this.strikes = (this.blow ??= new Blow(this.c, this.body)).reads(T, hits / T.dur, hit!, this.pose.at); if (this.strikes) this.blow.stops(S, m)
    }
  }
  /** What play() shows. A clip that his move shows already is left to the move, which knows its moments. */
  private plays(a: Action, q: Cue) {
    const T = this.clips.tables.get(a.clip.name), own = q.body.move.look.clip; if (!T || typeof own === 'string' && this.n > 1 && T === this.clips.get(own) && !(a.upper > 0)) return
    // Whoever waves while he runs goes on running: a clip that only stands leaves his legs to him.
    const S = this.next(a.upper > 0 || q.going && q.asked > 0.5 && this.v > 0.8 && stays(T, this.body.hip.y / this.body.unit) ? UPPER : ALL), t = a.t - this.late * a.speed; S.kind = PLAYS; S.table = T; S.owner = a; S.since = 0; S.x = a.loop ? this.round(t / T.dur, true) : clamp(t / T.dur); S.rate = a.speed / T.dur; S.comes = a.fadeIn === 0.1 ? 0 : a.fadeIn * 1.5 + 0.02; S.goes = a.fadeOut === 0.18 || a.fadeOut === 0.16 ? 0 : a.fadeOut * 1.5 + 0.02; S.palm = 'clip'
  }
  private round(x: number, loop: boolean) { return loop ? x - Math.floor(x) : clamp(x) }
  /** Where a move is in its clip, 0..1. gone: metres he has gone by then. */
  private through(T: Table, m: Showing, look: MoveLook, q: Cue, gone: number): number {
    const { cut, by } = look, all = !cut || Array.isArray(cut), part = all ? cut as [number, number] | undefined : (cut as Record<string, [number, number]>)[m.beat], W = look.as, k = W ? T.dur / W[1] : 1, late = W ? (T.hit ?? W[0] * k) - W[0] * k : 0, a = part ? part[0] * k + late : 0, b = part ? part[1] * k + late : T.dur; let u: number
    if (by === 'way') return this.round(gone / Math.max(0.05, (T.speed || 1) * T.dur * this.body.size.hip / 0.917), true)
    if (typeof by === 'function') u = clamp(by(q, this.body.size)); else if (by === 'rise') u = clamp(0.5 - q.vel.y / (2 * this.up))
    else if (isFinite(m.seconds)) u = all ? clamp(m.t / m.seconds) : m.u
    else { let t = m.t; if (!all) for (const k in m.move.beats) { if (k === m.beat) { if (isFinite(m.move.beats[k])) return (a + (b - a) * m.u) / T.dur; break } t -= m.move.beats[k] } return T.loop ? this.round((a + t % Math.max(0.05, b - a)) / T.dur, true) : Math.min(b, a + t) / T.dur }
    return (a + (b - a) * u) / T.dur
  }
  /** Parts whose source is not what it was, or does not go on from where it was. */
  private leaps(dt: number): number {
    let out = 0; for (let r = 0; r < 5; r++) { const s = this.top[r], l = this.last[r]; if (s.owner !== l.owner || s.beat !== l.beat || Math.abs(s.since - l.since) > 1 || (s.kind === GOES ? s.legs : s.table ?? s.stance) !== l.what || s.kind === GOES && Math.abs(s.rate - l.rate) > 0.18 * Math.max(s.rate, l.rate) /* all at once he takes other steps */ || this.borne(r) !== l.borne) out |= 1 << r; else if (s.kind !== STANDS) { let d = s.x - l.x - l.rate * dt; if (s.kind === GOES || s.table!.loop) d -= Math.round(d); if (Math.abs(d) * (s.kind === GOES ? 1 : s.table!.dur) > (dt && !(s.cut && Math.abs(d) > 0.02) ? 0.12 : 1e-4)) out |= 1 << r } } return out
  }
  /** A trunk on hips of another source is turned to make up for them: when his legs join it, or leave it, that ends or begins at once, and when those hips leap it leaps with them. */
  private borne(r: number) { const s = this.top[r]; return r === 1 && s.kind === PLAYS && !(s.mine & LEGS) }
  private keep(r: number) { const s = this.top[r], l = this.last[r]; l.borne = this.borne(r); l.owner = s.owner; l.since = s.since; l.beat = s.beat; l.what = s.kind === GOES ? s.legs : s.table ?? s.stance; l.x = s.x; l.rate = s.rate; l.goes = s.goes }

  // ---- the pose of it ----
  /** Lays every source over the parts that are its own, as it is now or was some seconds ago. True when the legs have changed from one way of going to another. */
  private lay(p: Pose, q: Cue, ago: number, speed = this.v, ready = readiness(q)): boolean {
    let turned = false; p.gait = undefined; for (let i = 0; i < this.n; i++) {
      const s = this.all[i], M = s.mine; if (!M) continue
      if (s.kind === GOES) { const hot = q.body.name === 'hot_foot' || q.body.name === 'ablaze' ? 0.13 * p.size.hip : 0; s.legs!.raise = this.wet || hot ? Math.min(0.36 * p.size.footL, 0.5 * this.wet + hot) : 0; turned = s.legs!.lay(p, speed, this.like, this.pace, (this.phase - ago * this.pace / 2 + 1) % 1, this.way, !!(M & UPPER), this.airs); continue }
      if (s.table) this.clip(p, s, M, ago)
      if (s.stance) {
        let u = clamp(s.u - s.pace * ago)
        // Let the hands get ahead of the head, then catch up by the end of this beat.
        if (this.rising && s === this.top[0]) u *= 0.65 + 0.35 * smooth(0.12, 1, u)
        else if (s.owner === 'land_roll' && s.stance === 'tumble' && s.beat === 'over') u -= 0.08 * u * (1 - smooth(0.12, 1, u))
        STANCES[s.stance](this.posture.begin(s.mirrored), p.size, q, u, this.c.height)
        if (s.much < 1) this.posture.share(s.much)
        strike(p, this.posture, !s.table && M === ALL)
      }
      if (M & LEGS && s.look) this.tilt(p, s, q, ago)
      if (M === ALL && q.seat?.turn && s.owner === 'lying' && q.body.beat === 'rest') this.restArms(p, q.seat)
    }
    if (q.water) {
      const { depth, bed } = q.water, { height } = this.c, swims = q.body.name === 'sink' || q.body.name === 'swim'
      // Bring the legs underneath while there is still time to find a foothold.
      if (swims || q.body.name === 'dive_in') {
        const k = Math.max(q.body.name === 'swim' ? this.shoals : 0, smooth(0.96, 0.55, depth / height) * smooth(0.52, 0.09, (q.pos.y - bed) / height))
        if (k) { const r = this.posture.begin(false); STANCES.ashore(r, p.size, q, 0, height); strike(p, r.share(k), false) }
      }
      if (swims) {
        const k = this.braces
        if (k) { const r = this.posture.begin(false); STANCES.brace_water(r, p.size, q, 0, height); strike(p, r.share(k), false) }
      }
    }
    if (q.on === 'air' && q.overhead && !q.job && !q.body.clip) {
      const r = this.posture.begin(false)
      STANCES.reach_bar(r, p.size, q, 0, this.c.height)
      strike(p, r.share(p.size.hip < 0.55 * p.size.shoulder ? q.overhead : smooth(0, 1, q.overhead)), false)
    }
    // Water at his hips lifts his arms, and a strong wind in his face one of them before his eyes, if they have nothing else to do.
    if (q.on === 'ground') { this.over(p, q, 'wade', smooth(0.16, 0.42, this.wet / this.c.height)); this.over(p, q, 'shield', this.gale); if (q.body.name === 'pull' && q.going) this.over(p, q, 'hauls', 1) }
    // A vault and a pound place their own feet. On other flights the next foot to come down goes ahead.
    const to = q.body.move.then?.land; if (q.on === 'air' && q.body.name !== 'vault' && q.body.name !== 'pound' && q.body.name !== 'tread' && ready > 0 && (!to || to === 'go') && this.c.habits.ready) {
      const r = this.posture.begin(q.phase < 0.5)
      STANCES.ready(r, p.size, q, 0, this.c.height)
      const near = ready * this.top[0].done
      strike(p, r.share(near), false)
      const speed = q.landing?.speed ?? 0
      if (!q.job && !q.body.clip && speed > 11 && q.vel.y < -7 && (q.body.move.like === 'jump' || q.body.move.like === 'fall')) {
        STANCES.brace_fall(r.begin(false), p.size, q, 0, this.c.height)
        strike(p, r.share(near * smooth(11, 14.4, speed) * 0.74), false)
      }
    }
    if (q.body.name === 'pound') {
      // Start down while opening the tuck. The kick catches up in the first part of the drop.
      const time = q.body.t - ago, down = smooth(0.12, 0.2, time), open = 1 - smooth(0.2, 0.24, time)
      const before = q.landing ? smooth(0, 0.022, q.landing.t + ago) : 1
      p.hip.y -= 0.295 * p.size.hip * down * Math.min(open, before)
    }
    if (q.body.name === 'go' && q.on === 'ground' && !q.job && !q.load) {
      const b = p.size, t = SLIDE_OUT - this.afterSlide - ago
      // Get the weight over a boot before trying to run again.
      if (this.afterSlide > 0 && t > 0 && t < 0.379) {
        const weight = smooth(0, 0.09, t) * (1 - smooth(0.166, 0.379, t)), r = this.posture.begin(false)
        r.hips(0, -0.216 * b.hip, 0.078 * b.hip).body(0.53).chest(0.79).head(0.07)
        r.armL(0.37, -0.59, 0.39).armR(-0.42, -0.68, 0.19).elbowL(1, -0.46, -0.7).elbowR(-1, -0.48, -0.5)
        strike(p, r.share(weight * (b.hip < 0.55 * b.shoulder ? 0.38 : 0.83)), false)
      }
      if (this.downhill > 0 && (p === this.pose || ago > 0)) {
        const r = this.posture.begin(false)
        r.hips(0, -0.145 * b.hip, 0).body(-0.21).chest(-0.104).head(0.075)
        r.armL(0.57, -0.11, 0.64).armR(-0.61, -0.17, 0.56).elbowL(0.8, -0.49, -1).elbowR(-0.8, -0.48, -1)
        r.footL(0.65 * b.wide, 0.103 * b.hip, 0.38 * b.footL).soleL(-0.27).kneeL(0.17, 0, 1)
        r.footR(-0.65 * b.wide, 0.103 * b.hip, 0.38 * b.footR).soleR(-0.24).kneeR(-0.17, 0, 1)
        strike(p, r.share(0.64 * smooth(0.19, 0.93, this.downhill)), false)
      }
    }
    if ((p === this.pose || ago > 0) && q.body.name === 'leap_off' && this.barOff !== undefined) {
      // At the end of the swing the hips travel ahead first. The rise
      // must wait for the back of the helmet to clear the last rung.
      const t = Math.max(0, q.body.t - ago), single = this.singleBar
      const tuck = single ? 1 - smooth(0.09, 0.275, t) : 1 - smooth(0.137, 0.35, t)
      const hold = single ? 1 - smooth(0.092, 0.29, t) : 1 - smooth(0.124, 0.37, t)
      if (hold || tuck) {
        const r = this.posture.begin(false)
        STANCES.under_bars(r, p.size, q, 0, this.c.height)
        r.armL(0.22, 0.53, 0.82).armR(-0.22, 0.53, 0.82).elbowL(0.6, -0.4, 0.2).elbowR(-0.6, -0.4, 0.2)
        strike(p, r.share(tuck), false)
        p.hip.y -= hold * ((single ? 0.91 : 1.04) * (q.pos.y - this.barOff) + 0.045 * p.size.shoulder)
        p.hip.z += (single ? 0.5 : 0.107) * p.size.shoulder * Math.sin(Math.PI * smooth(0, single ? 0.29 : 0.37, t))
      }
    }
    return turned
  }
  /** Lays so much of a stance for trunk and arms over somebody who only goes or stands. */
  private over(p: Pose, q: Cue, stance: string, share: number) { const s = this.top[2]; if (share < 0.01 || s.kind !== GOES && s.owner !== 'rest') return; const r = this.posture.begin(false); STANCES[stance](r, p.size, q, 0, this.c.height); strike(p, r.share(share), false) }
  private clip(p: Pose, s: Source, M: number, ago: number) {
    const T = s.table!, { body, under } = this
    // The toys borrow the final pose of a fall. Join to that pose directly.
    const rest = s.owner === 'lying' && this.at.body.beat === 'rest' && !T.loop && T === this.clips.get('die')
    const x = rest ? 1 : this.round(s.x - s.rate * ago, T.loop)
    for (let r = 0; r < 5; r++) if (M >> r & 1) { sample(T, x, 1 - s.share, p.q, PARTS[REGIONS[r]], true); if (s.share) sample(T, s.y, s.share, p.q, PARTS[REGIONS[r]], false); norm(p.q, PARTS[REGIONS[r]]) }
    if (M & LEGS) {
      sampleHip(T, x, body.unit * (1 - s.share), p.hip, true); if (s.share) sampleHip(T, s.y, body.unit * s.share, p.hip, false)
      // The crawl is recorded at standing height. Some rigs reuse an
      // ordinary stroke already at the waterline. Level it before banking.
      if (s.stance === 'swim' && T.hip[1] * body.unit > 0.5 * body.hip.y) p.hip.y -= 1.02 * body.hip.y
      const to = s.look?.hips
      if (to === 'level' || to === 'way') {
        p.hip.x = p.hip.z = 0
        const L = this.at.landing, end = T.hip[T.hip.length - 2], climbs = to === 'way' && (end - T.hip[1]) * body.unit > 0.4 * body.hip.y
        p.hip.y = body.hip.y * 0.98 + (climbs ? p.hip.y - end * body.unit + (L ? L.y - this.at.pos.y : 0) : 0)
        // An in-place climb has no rise of its own. Keep short-legged bodies
        // within reach while the arms press, with the chin clear of the lip.
        if (!climbs && to === 'way' && L && this.at.ledge && body.size.hip < 0.55 * body.size.shoulder) {
          const t = this.at.body.t, u = t / Math.max(0.01, t + L.t), brace = smooth(0.19, 0.45, u) * (1 - smooth(0.61, 0.86, u))
          p.hip.y -= 0.4 * body.hip.y * brace; p.hip.z -= 0.3 * body.hip.y * brace
          roll(p.q, B.neck, -0.3 * brace, 0)
        }
      } else if (typeof to === 'number') p.hip.y += to * body.hip.y / 0.932
      else if (to === 'seat') this.seat(p)
    } else if (M & TRUNK) { sample(T, x, 1, under, HIPS, true); norm(under, HIPS); bear(p, under) }
  }
  /** Hips on the seat that is there: as far down as the clip has him on the one it was recorded on, so far he is on this one. */
  private seat(p: Pose) {
    const { seat, body: move } = this.at, { body } = this
    if (!seat) return
    if (move.name === 'lying' && move.beat === 'rest') {
      const small = body.size.hip < 0.55 * body.size.shoulder, k = this.c.height / 1.78
      let x = seat.aside
      if (seat.pillow) {
        // Measure from hips to the middle of the head in the resting pose,
        // before turning it along the bed. Leave room for a broad helmet.
        p.stand()
        const center = body.headCenter(_v).applyQuaternion(_q.fromArray(p.G, B.head * 4))
        const reach = Math.max(0.16, p.hip.z - p.P[3 * B.head + 2] - center.z)
        const pitch = clamp(((seat.rise ?? 0) - 0.02) / reach, 0, 0.26)
        x = -Math.sign(seat.turn) * clamp(seat.pillow - (small ? 0.11 * k : 0) - reach, -0.33 * k, 0.57 * k)
        _r.fromArray(p.q, 0).premultiply(_q.setFromAxisAngle(AXES.x, pitch)).toArray(p.q, 0)
      }
      p.hip.set(x, seat.up + (small ? 0.15 : 0.015) * k, -seat.lies)
      return
    }
    const T = this.clips.get('sit_idle')
    if (!T) return
    const y = T.hip[1] * body.unit, z = T.hip[2] * body.unit
    if (y >= body.hip.y - 0.04) {
      // Short legs take him up onto the seat. Follow the timing of the
      // little hop in both directions, since the height can occur twice.
      const t = move.t, k = move.name === 'stand_up' ? 1 - smooth(0.02, 0.35, t) : smooth(0.16, 0.78, t)
      const floor = seat.floor ?? seat.up - 0.09 * this.c.height / 1.78
      const edge = seat.edge ?? seat.back - 0.33 * this.c.height / 1.78
      const back = Math.min(seat.back, edge + 0.43 * body.size.footL)
      p.hip.y += (floor + 0.12 * body.size.hip - y) * k + 0.21 * 4 * k * (1 - k)
      p.hip.z += (-back - z) * k
      return
    }
    const k = clamp((body.hip.y - p.hip.y) / Math.max(0.05, body.hip.y - y))
    p.hip.y += (seat.up - y) * k; p.hip.z += (-seat.back - z) * k
  }
  /** Leans and turns the whole of him about his middle, as his move says. Who rolls or lies does it along the slope. */
  private tilt(p: Pose, s: Source, q: Cue, ago: number) {
    const { look } = s, low = look!.feet === 'free' && (q.on === 'ground' || q.on === 'down') ? clamp((0.7 - (q.body.move.tall ?? q.tall) /* from its first moment on, so that a join leads over to it */) / 0.1) : 0
    if (low && this.lies.y < 0.999) { const n = this.lies, C = Math.cos(q.yaw), S = Math.sin(q.yaw); _q.setFromUnitVectors(UP, _v.set((n.x * C - n.z * S) * low, n.y, (n.x * S + n.z * C) * low).normalize()); _v.set(p.hip.x, p.hip.y, p.hip.z).applyQuaternion(_q); p.hip.x = _v.x; p.hip.y = _v.y; p.hip.z = _v.z; _r.fromArray(p.q, 0).premultiply(_q).toArray(p.q, 0) }
    const { tips } = this.posture, leans = !!s.stance && !!(tips.x || tips.z); if (!look!.tilt && !look!.turn && !leans) return; _t.x = _t.y = _t.z = _t.round = _t.up = 0; look!.tilt?.(q, _t, clamp(s.u - s.pace * ago)); if (leans) { _t.x += tips.x; _t.z += tips.z } const over = s.over - s.spin * ago, turn = look!.turn; _q.setFromAxisAngle(AXES.y, _t.y).multiply(_r.setFromAxisAngle(AXES.x, _t.x)).multiply(_r.setFromAxisAngle(AXES.z, _t.z)); if (turn) _q.multiply(_r.setFromAxisAngle(AXES[turn.axis], over)); if (_t.round) _q.multiply(_r.setFromAxisAngle(AXES.y, _t.round))
    // Keep a full flip close to the middle of the body, even when the
    // hips are very low under a large head.
    const normal = p.hip.y + 0.08 * p.size.hip
    if (look!.hips === 'seat') {
      // Turn about the hips where they are on the mattress.
      _r.fromArray(p.q, 0).premultiply(_q).toArray(p.q, 0)
      return
    }
    const y = look!.about !== undefined ? look!.about * this.c.height :
      s.stance === 'flip' && turn && Math.abs(turn.rounds) === 1 ? Math.max(normal, 0.415 * this.c.height) : normal
    _v.set(p.hip.x, p.hip.y - y, p.hip.z).applyQuaternion(_q); p.hip.x = _v.x; p.hip.y = _v.y + y + _t.up * this.body.hip.y; p.hip.z = _v.z; _r.fromArray(p.q, 0).premultiply(_q).toArray(p.q, 0)
  }
  /** The shape of a hand: around what it holds, as the clip has it, as his move says, or loose, and half closed at a run. */
  private palm(side: 0 | 1, dt: number) {
    const s = this.top[side ? 3 : 2], hold = this.limbs.all[side ? 'handR' : 'handL'].grip, T = s.palm === 'clip' && s.table?.fingers ? s.table : undefined
    const tucked = s.stance === 'tumble' && (s.beat !== 'over' || s.u > 0.78)
    const shape: Palm = hold ? hold.palm : this.c.holding(side ? 'right' : 'left') ? 'bar' : T ? 'clip' : !tucked && s.palm && s.palm !== 'clip' ? s.palm : 'loose'
    this.hands.shape(side, shape, shape === 'loose' && s.kind === GOES ? clamp((this.v - 2) / 4) * 0.7 : 0, dt, T, T && this.round(s.x, T.loop) /* a round that is cut may begin before its first moment */)
  }

  /** Thin lines on the air behind his hands and feet, while his move asks for them. */
  private streaks(limbs?: readonly LimbName[]) {
    if (limbs === this.drawing) return; this.drawing = limbs; const { c, lines } = this; for (const t of lines) t.stop(); lines.length = 0
    if (limbs) for (const l of limbs) { const o = this.body.bones[B[l]], at = new Vector3(); if (!o || !c.g.trail) continue; const t = c.g.trail(() => { if (!c.alive) t.stop(); o.updateWorldMatrix(true, false); return at.setFromMatrixPosition(o.matrixWorld) }, { kind: 'wind', width: 0.028 * c.height, seconds: 0.26, power: 0.7 }); lines.push(t) }
  }
  private drawing?: readonly LimbName[]; private readonly lines: { stop(): void }[] = []

  /** @internal A recording by itself, x of the way through it, in pose: tools show it. */
  record(T: Table, x: number) { const { pose: p } = this; sample(T, x, 1, p.q, EVERY, true); norm(p.q, EVERY); sampleHip(T, x, this.body.unit, p.hip, true); p.stand() }

  // ---- for rules ----
  /** Where a bone is by the record alone, without joins, springs and holds: the same on every machine, whoever draws him and how often. */
  plain(now: Cue, bone: string, out: Vector3): Vector3 {
    const { c, body } = this
    const slot = bone === 'handslot_l' ? 0 : bone === 'handslot_r' ? 1 : -1
    const i = this.old ? -1 : slot >= 0 ? (slot ? B.handR : B.handL) : body.bones.findIndex((b) => b?.name === bone)
    if (i < 0) {
      const b = c.anim.bones[c.rig.index.get(bone) ?? -1]
      return b ? b.getWorldPosition(out) : out.copy(c.pos)
    }
    // Nothing that frames have left behind may count here: not whether he was seen walking or running.
    this.posture.swift = this.swift[1]
    const p = this.was; this.falling(c.cues.before, now); this.find(c.cues.before, now, this.moment(c.cues.before, now, 1)); const L = this.all[0].legs, gait = L?.gait ?? 0; if (L) L.gait = 0; this.lay(p, this.at, 0); if (L) L.gait = gait
    p.stand()
    out.fromArray(p.P, i * 3)
    // On toys the socket is a child of the driven hand. Locate the
    // socket from the recorded pose, even if the model is off screen.
    if (slot >= 0) out.add(_v.copy(this.limbs.socket(slot ? 1 : 0)).applyQuaternion(_q.fromArray(p.G, i * 4)))
    return out.applyAxisAngle(UP, now.yaw).multiply(c.scale).add(_v.set(now.pos.x, now.pos.y, now.pos.z))
  }
}
function readiness(q: Cue) {
  return q.on === 'air' && q.landing ? smooth(0, 1, 1.1 - q.landing.t / 0.17) : 0
}
/** Flights in which his arms do nothing that counts. */
const FEET: readonly LimbName[] = ['footL', 'footR'], FLIES = new Set<unknown>(['jump', 'fall', 'air_jump', 'double', 'triple', 'long', 'wall_kick', 'kick_off', 'leap_off', 'let_go'])
/** How high his knees are, in the places of a pose. */
const KNEES = [(B.thighL + 1) * 3 + 1, (B.thighR + 1) * 3 + 1]
/** Each limb and its side. */
const AIMS = [B.spine, B.chest, B.head], TOES = [[B.toeL, 'footL'], [B.toeR, 'footR']] as const, LIMBS = [[B.armL, 1], [B.armR, -1], [B.thighL, 1], [B.thighR, -1]] as const
const standing = new WeakMap<Table, boolean>()
/** Is this a clip for somebody who stands: does he neither go in it, nor kneel, fall or turn over? high: how high the hips of this family are at rest, in the numbers of a table. */
function stays(T: Table, high: number): boolean {
  let is = standing.get(T); if (is !== undefined) return is; is = !T.speed; const H = T.hip; for (let i = 0; i < H.length; i += 3) { const x = H[i] - H[0], z = H[i + 2] - H[2]; if (H[i + 1] < 0.8 * high || x * x + z * z > 0.16 * high * high) { is = false; break } }
  standing.set(T, is); return is
}
/** The name of the first beat. */ const firstOf = (beats: Record<string, number>) => { for (const b in beats) return b }
/** Does a flight end on this step? Who hops down stairs in a run flies nowhere. */
/** Radians about his side that a move has turned him by, less the whole rounds, when so much of his flight is behind him. */
function midway(m: Showing, flown: number): number {
  const t = m.move.look.turn; if (!t || t.axis !== 'x') return 0; const { rounds, from = 0, by = 0.85, even } = t, u = m.beat ? m.beat === firstOf(m.move.beats!) ? m.u : 1 : m.seconds === Infinity ? Math.min(1, flown) : clamp(m.t / m.seconds), x = clamp((u - from) / (by - from)), all = rounds * (even ? x : x * x * (3 - 2 * x)), rest = all - Math.trunc(all + 1e-3 * Math.sign(all)); return Math.abs(rest) < 0.02 ? 0 : 2 * Math.PI * rest
}
const saying = (face: MoveLook['face'], c: Cue) => typeof face === 'function' ? face(c) : face
/** Work for which a tool lies in both hands, or along its cut. */ const BOTH_HANDS: Record<string, Works | undefined> = { sweep: 'sweep', saw: 'saw' }
/** Beats a second for who dances without music. */ const QUIET = 1.9
const lands = (b: Cue, n: Cue) => b.on === 'air' && (n.on === 'ground' || n.on === 'down') && stanceOf(b.body.move) === 'air' && b.body.t > 0.1
/** Has he let go of the button on this step, so that he no longer rises as he did? */
const cut = (b: Cue, n: Cue) => b.vel.y - n.vel.y > 1.5 && n.vel.y > 0
/** Has another move begun with this record, or the same one anew? */
const begins = (b: Cue, n: Cue) => n.body.name !== b.body.name || n.body.t < b.body.t
const between = (to: V3, a: V3, b: V3, k: number) => { to.x = a.x + (b.x - a.x) * k; to.y = a.y + (b.y - a.y) * k; to.z = a.z + (b.z - a.z) * k }
/** With wrist or ankle on its mark, the middle joint travels on a circle.
 * Take the nearer intersection with the floor. Choosing by the side of the
 * body can move the elbow across the whole circle when the arm rolls over. */
function lift(p: Pose, a: number, more: number, sx: number, sz: number) {
  const { P } = p, o = a * 3, start = _n.fromArray(P, o), axis = _w.fromArray(P, o + 6).sub(start).normalize(), v = _v.fromArray(P, o + 3).sub(start)
  v.addScaledVector(axis, -v.dot(axis))
  const u = _u.crossVectors(axis, v), h = v.y + sx * v.x + sz * v.z, k = u.y + sx * u.x + sz * u.z, high = Math.sqrt(h * h + k * k)
  if (high < 1e-5) return
  const top = Math.atan2(k, h), left = Math.acos(clamp((h + more) / high, -1, 1))
  turn(p, a, a + 1, _q.setFromAxisAngle(axis, top - Math.sign(top) * left), start)
}
/** What of a swimmer's trunk has to stay clear of the bed, and by how much, in heights of his hips: under these his legs have to have room to fold. */
const TRUNK_ = [[B.head, 0.16], [B.chest, 0.17], [B.hips, 0.3]] as const
/** How far a joint is under a floor that slopes, in metres. */
const below = (floor: number, sx: number, sz: number, P: Float32Array, o: number) => floor - sx * P[o] - sz * P[o + 2] - P[o + 1]
const LEGS_ = [[B.thighL, 'footL', 'footR', 1], [B.thighR, 'footR', 'footL', -1]] as const, planeOf = (h: Hold | null) => h?.grip.kind === 'plane' ? h.grip : undefined, _n = new Vector3(), _v = new Vector3(), _w = new Vector3(), _u = new Vector3(), _t = { x: 0, y: 0, z: 0, round: 0, up: 0 }, _q = new Quaternion(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), AXES = { x: new Vector3(1, 0, 0), y: UP, z: new Vector3(0, 0, 1) }, ONE: readonly (readonly Region[])[] = REGIONS.map((r) => [r]), PART: Record<string, number> = { all: ALL, upper: UPPER, arms: ARM_L | ARM_R, legs: LEGS, head: HEAD }
/** The ways to the camera of the eighteen nearest on this frame, nearest first, and up to where the last one gave everything, and a good deal. */
const ways = new Float64Array(18).fill(1e9); let previous = Infinity, all = 9, much = 20
/**
 * Who is drawn with how much care: with everything whom somebody plays and the six nearest, with a good deal twelve more, with little who is far.
 * far: the way to the camera in body heights. weak: a device that has to save. Characters are asked about in the order in which they were made.
 */
export const careFor = (c: Character, far: number, weak: boolean): Care => {
  if (c.id <= previous) { all = Math.min(9, ways[5]); much = Math.min(20, ways[17]); ways.fill(1e9) } previous = c.id; if (c.player) return 0
  if (far < ways[17]) { let i = 17; while (i && ways[i - 1] > far) { ways[i] = ways[i - 1]; i-- } ways[i] = far }
  return Math.min(3, (far <= all ? 0 : far <= much ? 1 : far < 35 ? 2 : 3) + +weak) as Care
}

const _cp = new Vector3(), _hp = new Vector3(), _probe = new Vector3(), _hit = new Vector3(), _surface = new Vector3(), _want = new Vector3(), _cn = new Vector3()
const _ch = new Vector3(), _cv = new Vector3(), _ca = new Vector3(), _cc = new Vector3(), _ct = new Vector3(), _hq = new Quaternion(), _hr = new Quaternion(), _hs = new Quaternion()
const TORSO = 0.2, CLEARANCE = 0.048

/** Smallest backward tilt that clears the surface, sharing some of the
 * motion with the spine. Rotate the normal once per trial, not the skin. */
function clearHead(points: Float32Array, neck: Vector3, head: Quaternion, axis: Vector3, n: Vector3, offset: number, through: number, limit: number) {
  const undo = _hs.copy(head).invert()
  const gap = (angle: number) => {
    const dir = _cc.copy(n).applyQuaternion(_hr.setFromAxisAngle(axis, -angle)).applyQuaternion(undo)
    const at = _ct.copy(neck).applyQuaternion(_hr.setFromAxisAngle(axis, angle * through))
    let min = Infinity
    for (let i = 0; i < points.length; i += 3) min = Math.min(min, dir.x * points[i] + dir.y * points[i + 1] + dir.z * points[i + 2])
    return min + offset + at.dot(n)
  }
  const space = gap(0)
  if (space >= CLEARANCE || gap(0.03) <= space) return 0
  let lo = 0, hi = limit
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2
    if (gap(mid) < CLEARANCE) lo = mid
    else hi = mid
  }
  return hi * smooth(0, 0.05, CLEARANCE - space)
}

/** A little body with a large helmet can have its centre of gravity
 * inside the bar's orbit. Follow the helmet, including the way down:
 * a player can release near the top and come back almost vertically. */
class Dismount {
  private readonly bar = new Vector3()
  private x = 0
  private z = 1
  private normal = 0
  private lifted = 0
  private side = 0
  private rise = 0
  private along = 0

  clear(p: BodyPose, body: Build, q: Cue, dt: number): boolean {
    const { P, G, at } = p, points = body.head, scale = Math.hypot(at[8], at[10])
    if (!points || scale < 1e-4) return false
    const hanging = q.body.name === 'high_bar' && q.holds.handL
    if (hanging) {
      gripDrawn(hanging.grip, this.bar)
      this.x = at[8] / scale; this.z = at[10] / scale
      this.along = this.rise = this.side = 0
    }
    // Work in the vertical plane perpendicular to the bar. The body
    // can turn about its own axis between release and landing.
    const { x, z, bar } = this
    const v = (at[0] * x + at[2] * z) / scale, w = (at[8] * x + at[10] * z) / scale
    const cy = (at[13] - bar.y) / scale, cz = ((at[12] - bar.x) * x + (at[14] - bar.z) * z) / scale
    const head = _hp.fromArray(P, 3 * B.head), rot = _hq.fromArray(G, 4 * B.head)
    const centre = body.headCenter(_cp).applyQuaternion(rot).add(head)
    const y = centre.y + cy, d = centre.x * v + centre.z * w + cz, h = p.size.shoulder
    if (hanging) {
      this.normal = Math.atan2(d, y)
      this.lifted = smooth(-0.12 * h, 0.48 * h, y)
      return true
    }
    const launch = q.body.name === 'leap_off'
    if (launch && !this.side) this.side = q.vel.x * x + q.vel.z * z > 0.5 * h * scale ? 1 : -1
    const ease = Math.max(0, 1 - 7.5 * dt * h / Math.max(1e-6, Math.hypot(this.along, this.rise)))
    let rise = this.rise * ease, along = this.along * ease
    if (launch) {
      // Go over if the helmet is up already. Otherwise go round on
      // the side of the jump. Limit the turn of the separating plane
      // so a small change of aim cannot take us back through the bar.
      const t = q.body.t, bias = 0.29 * h
      const front = bias * (1 - this.lifted) * this.side * smooth(0.01, 0.1, t) * smooth(1.32 * h, 0.53 * h, Math.hypot(y, d))
      const over = bias * this.lifted * smooth(0, 0.105, t) * smooth(0.38, 0.205, t)
      const goal = Math.atan2(d + 0.5 * this.along + front, y + 0.5 * this.rise + over)
      this.normal += clamp(wrapAngle(goal - this.normal), -16 * dt, 16 * dt)
      // The furthest point of the helmet in the direction of the bar.
      const up = Math.cos(this.normal), on = Math.sin(this.normal)
      const n = _ca.set(on * v, up, on * w).applyQuaternion(rot.invert())
      let edge = -Infinity
      for (let j = 0; j < points.length; j += 3) edge = Math.max(edge, -(n.x * points[j] + n.y * points[j + 1] + n.z * points[j + 2]))
      // The metal has a 24 mm radius. Leave 10 mm beyond it for
      // motion between samples, easing out of the correction.
      const need = edge + 0.034 / scale - (head.y + cy + rise) * up - (v * head.x + w * head.z + cz + along) * on
      const by = 0.5 * (need + Math.sqrt(need * need + 0.003 * h * h))
      rise += up * by; along += on * by
    }
    this.rise = rise; this.along = along
    if (!launch && !rise && !along) return false
    for (let j = 0; j < P.length; j += 3) { P[j] += along * v; P[j + 1] += rise; P[j + 2] += along * w }
    return true
  }
}
