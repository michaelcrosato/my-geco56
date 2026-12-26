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
import { AT_ONCE, copy, Note, show, type Cue, type Hold, type Showing } from './cue'
import { limpOf, paceOf } from './drive'
import { Legs, rowsFor, WAYS } from './gaits'
import { Habits } from './habits'
import { Hair } from './hair'
import type { Care, Look } from './halves'
import { Climb, Fall, Join, roundIn } from './join'
import { gripOn } from './knobs'
import { HELP } from './law'
import { gripDrawn, Limbs, palmsOf, turn, wayDrawn } from './limbs'
import { allMoves, stanceOf, type Grip, type LimbName, type MoveLook, type Palm, type V3 } from './move'
import { B, bear, Build, flatten, norm, PARTS, Pose, reach, sample, sampleHip, type Region, THICK } from './pose'
import type { Runner } from './runner'
import { ShowToday } from './show-today'
import { Springs } from './springs'
import { Hands, Posture, STANCES, strike } from './stances'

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
const GOES = 0, PLAYS = 1, STANDS = 2, HIPS = [0], EVERY = Array.from({ length: 22 }, (_, i) => i)
/** Something that drives parts of the body on this frame. */
class Source {
  kind = GOES; /** The parts it would take, and those that nobody after it took. */ parts = 0; mine = 0
  legs: Legs | null = null; table: Table | null = null; look: MoveLook | null = null; stance = ''; mirrored = false
  /** How far through the clip it is, 0..1, and how fast that goes on, in shares a second. */ x = 0; rate = 0; /** The same of its beat, or of his flight, for what goes by formula. */ u = 0; pace = 0
  /** Whole turns by formula, in radians, and how fast; and whether they are done, 0..1. */ over = 0; spin = 0; done = 1; /** How much of a stance shows over the clip, 0..1. */ much = 1
  /** Whose it is, since which step, and the beat of a pose by hand: while these and the clip stay, nothing leaps. */ owner: unknown = null; since = 0; beat = ''; /** Its clip goes on from another moment: he let go of the button and rises no longer as he did. */ cut = false
  /** Seconds that its join takes, coming and going; 0: by the way the joints have to go. */ comes = 0; goes = 0; palm: Palm | undefined
}

export class Poser implements Look {
  readonly seen: Seen = { slip: 0, under: 0, short: 0, held: { handL: false, handR: false, footL: false, footR: false }, leap: 0 }
  readonly clips: Repertoire; readonly body: Build; readonly pose: Pose; readonly join: Join; readonly climb: Climb; readonly fall = new Fall(); readonly springs: Springs; readonly limbs: Limbs; /** What he does by himself, once somebody has seen him from near by. */ habits?: Habits; /** Hair that swings, if he has some. */ private hair?: Hair | null
  /** Whoever has no such body, or no clips for it (four legs, toys, realistic creatures with nerves of their own), is drawn as before. */ private readonly old?: ShowToday
  private readonly was: Pose; private readonly hands: Hands; private readonly posture = new Posture(); private readonly under = new Float32Array(4)
  /** The record at the moment that is drawn, and how many seconds that is before the end of its step. */ private readonly at = new Note([]); private late = 0; private phase = 0; private pace = 2; private v = 0; private way = 0; /** The speed by whose rows he goes, now and by the end of the step before; and that by which he carries himself: his trunk and arms take a quarter of a second for what his legs do at once. */ private like = 0; private liked = 0; private airs = 0; private aired = 0; /** How fast he went when he let go of the stick, and how hard he brakes, 0..1. */ private fast = 0; private brakes = 0
  /** Going or standing, his move, the work of his hands, and what is played over them. */ private readonly all = [0, 1, 2, 3, 4].map(() => new Source()); private n = 0; private readonly top: Source[] = []
  /** What drove each part on the last frame. */ private readonly last = REGIONS.map(() => ({ owner: null as unknown, since: 0, beat: '', what: null as unknown, x: 0, rate: 0, goes: 0, borne: false }))
  private readonly ways = new Map<string, Legs>(); private readonly named: unknown[] = []; /** Clips to be unpacked. */ private readonly soon: string[] = []
  /** How hurt and how out of breath he is, 0..1, seconds since he went, and whether he stands bent to get his breath back: counted in steps too, for rules may ask where his hands are. */ private hurt = 0; private tired = 0; private rests = 0; private winded = false; /** Seconds since he came down from a trick. */ private proud = 9
  /** Seconds he has been there and metres he has gone, counted in steps: what turns round by itself goes by them. */ private age = 0; private gone = 0; private went = 0; private readonly from = new Vector3()
  /** Speed upwards at which his move began, counted in steps too. */ private rose = 1; /** That of what is drawn. */ private up = 1; /** The share of his flight that is behind him, counted in steps, and at the moment that is drawn; and how much of it goes by in a second. */ private flown = 0; private share = 0; private passes = 0; private still = -1; /** When he was drawn last, in seconds of the game. */ private drawn = 0; private perch_?: Perch
  /** Metres of water or mud over his feet, and how strongly a wind blows in his face, 0..1: both come and go by and by. */ private wet = 0; private gale = 0
  /** Metres that he may still be lower than the ground says, from going down it, when he lies or slides on it. */ private sags = 0.02
  /** Out of the ground as somebody lies or slides on it: where that bends he comes round by and by. */ private readonly lies = new Vector3(0, 1, 0)
  /** He is still falling in the picture, though the rules have him on the ground. */ private falls = false; /** Radians that he aims down. */ private pitch = 0; /** Metres from the joint of his head to the top of it. */ private readonly crown: number
  /** Where the joint of his chest is when he stands. */ private readonly breast: Vector3
  /** Where he was drawn last, in the world; the move he was in, the step on which that began, and what his face says to it. */ private readonly root = new Vector3(); private shown = ''; private began = -1; private says?: string; /** Metres a second that he was moved then beyond his own speed. */ private readonly drift = new Vector3()
  /** Radians that rules turned him by at once, which no picture has shown yet; and the last step that was asked. */ private spun = 0; private asked = -1

  constructor(readonly c: Character) { this.springs = new Springs(c.id);
    const { anim, rig } = c; this.clips = new Repertoire(c); this.body = new Build(rig, (i) => anim.bones[i], c.pivot, c.radius, c.g.assets.model(c.modelName).root); this.pose = new Pose(this.body); this.was = new Pose(this.body); this.join = new Join(this.body); this.climb = new Climb(this.body.size.hip / 0.932); this.hands = new Hands(FINGERS, (n) => { const i = rig.index.get(n); return i === undefined ? undefined : anim.bones[i] }, c.pivot)
    this.limbs = new Limbs(this.body, (at, up, down, g) => { const P = c.g.physics, h = P.ground(at.x, at.z, at.y + up, c); if (!h || h.y < at.y - down) return false; const on = gripOn(h.entity, 'point', 'flat', _v.set(at.x, h.y, at.z), h.normal); g.host = on.host; copy(g.at, on.at); copy(g.out, on.out); return true }, palmsOf(c.pivot, c.g.assets.meta('model', c.modelName)?.sockets, [this.body.bones[B.handL], this.body.bones[B.handR]], (n) => { const i = rig.index.get(n); return i === undefined ? undefined : anim.bones[i] }))
    const breast = this.breast = this.body.hip.clone(); for (const i of [B.spine, B.middle, B.chest]) { breast.x += this.body.off[i * 3]; breast.y += this.body.off[i * 3 + 1]; breast.z += this.body.off[i * 3 + 2] }
    let neck = this.body.hip.y; for (const i of [B.spine, B.middle, B.chest, B.neck, B.head]) neck += this.body.off[i * 3 + 1]; this.crown = (this.springs.upright = c.mover.s.height) - neck
    this.age = c.id * 1.37 % 7; const pose = anim.pose.bind(anim); if (c.nerves || !this.body.whole || !this.clips.get('idle') || !this.clips.get('walk')) this.old = new ShowToday(c)
    // Whoever puts him into a move by hand and calls pose() of the animator, a photographer say, sees him as things stand at that moment. Loops of the animator are its own business.
    else anim.pose = () => { if (anim.base.length) pose(); else { const { before, now } = c.cues; this.snap(); this.frame(before, now, c.g.alpha, 0, 0) } }
  }
  /** They stay ordinary three.js objects for all who read them. */ get bones(): readonly Object3D[] { return this.c.anim.bones }
  get rig(): Rig { return this.c.rig }
  get perch(): Look['perch'] { return this.old?.perch ?? this.perch_ }
  /** Has his game, or his model, something of its own in place of this move? */
  private readonly own = (move: string) => { const T = this.clips.get(move); return !!T && T !== this.clips.tables.get(move) }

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
    const x = c.pos.x - from.x, y = c.pos.y - from.y, z = c.pos.z - from.z, flat = Math.sqrt(x * x + z * z); from.copy(c.pos); this.went = flat + Math.abs(y) > 1 ? 0 : c.cues.now.on === 'hold' && Math.abs(y) > flat ? y : flat; this.gone += this.went; const { before, now } = c.cues; this.falling(before, now); this.rose = this.rise(before, now); this.flown = this.flight(before, now); this.aired = this.carry(before, now); this.liked = this.gather(before, now); this.stops(now); this.climb.pull = c.mover.pull(-1, false); this.climb.count(before, now)
    { const { swift } = this, { vel: v } = c.cues.now; swift[0] = swift[1]; swift[1] = Math.max(Math.sqrt(v.x * v.x + v.z * v.z), swift[1] - 0.4) }
    this.hurt += (limpOf(c) - this.hurt) * 0.07; const pace = this.went / STEP / (6 * Math.sqrt(this.body.size.hip / 0.932)); this.tired = damp(this.tired, now.on === 'ground' ? clamp(pace * pace) : this.tired, 1 / 6, dt)
    if (lands(before, now)) this.proud = before.body.move.look.turn && before.vel.y < -6 ? 0 : 9; else this.proud += dt
    this.rests = now.going || now.body.name !== 'go' || now.floor.host?.actor ? 0 : this.rests + dt; this.winded = this.rests > 0.05 && c.habits.breath && this.tired > (this.winded ? 0.5 : 0.72) && !c.anim.actions.length
  }
  private falling(b: Cue, n: Cue) { if (lands(b, n)) this.fall.see(b, n, this.c.mover.pull(-1, false)) }
  /** Radians by which this step turned him at once, as at the end of a skid: rules that turn him by and by do no more than 22 in a second. */
  private spins(b: Cue, n: Cue): number { const a = angleTo(b.yaw, n.yaw), by = Math.abs(a) > AT_ONCE ? a : 0; if (n.tick !== this.asked) { this.asked = n.tick; this.spun += by } return by }
  /** Metres a second upwards with which the move of a record began. */
  private rise(b: Cue, n: Cue) { return begins(b, n) ? Math.max(1, n.vel.y) : this.rose }
  /** His speed over the ground at the last two steps, as far as his arms and legs know of it (Posture.swift): counted in steps, for rules may ask where his hands are. */ private readonly swift: [number, number] = [0, 0]
  /** The share of his flight that is behind him at the end of a step. What is left of it goes by evenly in the time that is left: until the ground is there, or until he is as low as he began. So whoever turns over does it at the pace of his leap, quicker if something comes up to meet him, and never backwards. 2: he falls on, further than he had leapt. */
  private flight(b: Cue, n: Cue) {
    if (n.on !== 'air') return 0; const { mover: m } = this.c, was = begins(b, n) ? 0 : this.flown, v = n.vel.y; if (was >= 1) return was > 1 || !(n.landing && n.landing.t < 0.3) ? 2 : 1; const g = m.pull(9, false), G = m.pull(-9, false), fall = this.rise(b, n) / Math.sqrt(g * G), left = Math.max(0, Math.min(v > 0 ? v / g + fall : fall + v / G, n.landing ? n.landing.t : Infinity)); return clamp(was + (1 - was) * STEP / (left + STEP))
  }
  /** The speed whose steps he takes: who gathers speed for a run runs from the first step on, with short steps, and who stops from a run does not tiptoe at the end of it. */
  private gather(b: Cue, n: Cue) { const v = Math.sqrt(n.vel.x * n.vel.x + n.vel.z * n.vel.z), to = Math.max(v, n.asked), was = this.liked; return !b.going || !n.going ? to : was < to ? Math.min(to, was + 0.5) : Math.max(to, was - (n.asked > 0.3 ? 0.43 : 0.13)) }
  /** Who lets go of the stick at a run leans back and brakes on his heels, the more the faster he was. */
  private stops(n: Cue) { const v = Math.sqrt(n.vel.x * n.vel.x + n.vel.z * n.vel.z) / Math.sqrt(this.body.size.hip / 0.932), on = n.going && n.asked < 0.1; this.fast = on ? Math.max(this.fast, v) : 0; this.brakes = n.going ? this.brakes + ((on ? clamp((this.fast - 2.2) / 5) : 0) - this.brakes) * 0.2 : 0 }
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
  private hung = 0; private high = 0; private readonly rope = new Vector3(0, 1, 0)
  snap() { if (this.old) return; this.spun = 0; this.streaks(); this.join.clear(); this.springs.clear(); this.limbs.clear(); this.habits?.clear(); this.hair?.clear() }

  frame(before: Cue, now: Cue, alpha: number, dt: number, care: Care) {
    if (this.old) { this.old.frame(before, now, alpha, dt); return }
    if (now.still && now.tick !== this.still) { this.still = now.tick; this.snap() }
    this.posture.swift = this.swift[0] + (this.swift[1] - this.swift[0]) * alpha
    this.falling(before, now)
    // Whoever goes gives at the knees where the ground bends up; whoever slides on his seat cannot sink into it.
    const lift = this.climb.at(before, now, alpha), free = now.body.move.look.feet === 'free' && now.on !== 'air'; this.c.pivot.position.y = (free ? Math.max(-this.sags, lift) : lift) + this.fall.over(before, now, alpha) + this.high
    // Seconds of the game, not of the screen: in slow motion his joins and springs are slow too. Who has not been drawn for a while begins anew.
    const t = (now.tick + alpha) * STEP; dt = t - this.drawn; if (dt > 0.2) this.snap()
    this.sags = free ? 0.02 + (this.sags - 0.02) * Math.exp(-12 * dt) : Math.max(0.02, -lift)
    const { c, pose: p, was, join, springs, limbs, body } = this, q = this.moment(before, now, alpha); this.find(before, now, q, this.lifted())
    // Where no time has passed nothing has changed, unless a hand has set the moment of a move: that is shown at once.
    if (dt < 1e-6 && !join.fresh) { if (!this.leaps(0)) return; this.snap() } this.drawn = t; if (join.fresh) dt = STEP
    // A heading that leaps is there at once, and his body comes round to it the shorter way.
    if (this.spins(before, now)) { const o = c._ob.quaternion; c.pivot.rotation.y = angleTo(Math.atan2(2 * (o.x * o.z + o.w * o.y), 1 - 2 * (o.x * o.x + o.y * o.y)), now.yaw) } const { spun } = this; if (spun) { this.spun = 0; join.round.turned(spun, roundIn(wrapAngle(spun - join.round.off), clamp(now.asked / c.speed))); springs.turned(spun) }
    this.wet = damp(this.wet, now.wet, 9, dt); this.gale = damp(this.gale, now.wet > 0.1 /* that is a stream */ ? 0 : clamp((-(now.wind.x * Math.sin(now.yaw) + now.wind.z * Math.cos(now.yaw)) - HELP.brace[1] + 0.8) / 1.6), 5, dt); if (this.wet < 1e-3) this.wet = 0
    { const n = q.floor.out, { lies } = this, f = q.floor; if (join.fresh || q.on === 'air') lies.set(n.x, n.y, n.z); else lies.lerp(n as Vector3, 1 - Math.exp(-13 * dt)).normalize(); if (now.body.move.look.feet === 'free') f.grade = -(lies.x * Math.sin(q.yaw) + lies.z * Math.cos(q.yaw)) / Math.max(0.2, lies.y) }
    c.pivot.updateWorldMatrix(true, false); c.pivot.matrixWorld.toArray(p.at); const turned = this.lay(p, q, 0); let leapt = this.leaps(dt) | (turned ? this.all[0].mine : 0) | this.placed(p, before, now, dt) | this.shoved(q, dt); if (leapt & LEGS && this.borne(1)) leapt |= TRUNK
    if (leapt && !join.fresh) { this.lay(was, q, dt); for (let r = 0; r < 5; r++) if (leapt >> r & 1) { const s = this.top[r], l = this.last[r]; join.cut(ONE[r], p, was, dt, s.comes || l.goes || this.ease(s, now, r)) } } for (let r = 0; r < 5; r++) this.keep(r)
    // What begins with a landing begins at the moment he is down, however long ago the last picture was.
    const since = this.falls ? Infinity : Math.max(0, this.fall.since(now, alpha)) /* he may have leapt again before he was down */; join.apply(p, leapt && since < dt ? since : dt); p.stand(); this.behave(p, q, dt, care)
    if (this.hurt && now.on === 'ground') springs.laid.bend += 0.14 * this.hurt; springs.breathes = c.habits.breath; springs.lives = care > 0 || !c.habits.idle; springs.apply(p, now, dt, care, q.on, since, -join.round.off); if (care < 1) { const { eyes } = c.mood, { glance } = springs; eyes.left = glance.left; eyes.down = glance.down } if (care < 2) springs.stoop(p, now.roof, this.crown, this.v, dt); this.aim(p, dt); now.load?.bear(p, this.breast, alpha); limbs.solve(p, now, dt, care, alpha, q.on); if (care < 2) { this.clear(p, q); this.beside(p, q) } body.write(p); if (care < 1) { this.palm(0, dt); this.palm(1, dt); if (c.player) this.streaks(q.body.move.look.wind); (this.hair === undefined ? this.hair = Hair.of(c.model) : this.hair)?.frame(now.vel, body.size.hip / 0.932, now.on === 'ground' ? c._ob.matrixWorld.elements[13] : -Infinity, dt) } else this.hair?.clear()
    if (c.anim.extra.size) for (const [i, turn] of c.anim.extra) c.anim.bones[i].quaternion.premultiply(turn)
    const S = this.seen, L = limbs.all, l = limbs.seen; S.leap = join.speed; S.slip = l.slip; S.under = l.under; S.short = l.short; S.held.handL = L.handL.held; S.held.handR = L.handR.held; S.held.footL = L.footL.held; S.held.footR = L.footR.held
  }

  /** Seconds in which a part takes up how he goes or stands now: nothing hurries whoever hardly moves, but his legs have to be there for the first step. Nothing: as far as it has to go. */
  private ease(s: Source, n: Cue, part: number) { const slow = s.kind === GOES || s.owner === 'rest' ? 1 - Math.max(n.asked, this.v) / (3.6 * Math.sqrt(this.body.size.hip / 0.932)) : 0; return slow > (part ? 0 : 0.6) ? (0.16 + 0.24 * slow) * (part ? 1 : 0.6) : undefined }
  /** A move may begin by putting him somewhere at once: on an edge, a ladder, a rail. He is drawn on his way there. Says that his hips and legs have leapt. */
  private placed(p: Pose, b: Cue, n: Cue, dt: number): number {
    if (this.shown !== n.body.name) { this.shown = n.body.name; this.began = n.tick; const { mood } = this.c, says = n.body.move.look.face; if (says) mood.show(says, 0); else if (this.says) mood.show(mood.usual, 0); this.says = says }
    // What neither his speed before nor that after it explains.
    const { at } = p, { root } = this, u = b.vel, v = n.vel, dx = (v.x - u.x) * dt, dy = (v.y - u.y) * dt, dz = (v.z - u.z) * dt; let x = at[12] - root.x - u.x * dt, y = at[13] - root.y - u.y * dt, z = at[14] - root.z - u.z * dt; root.set(at[12], at[13], at[14]); if (n.tick - this.fall.tick < 3) return 0 // the rest of his fall lay before the floor stopped him
    const k = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1)); x -= dx * k; y -= dy * k; z -= dz * k
    // Nor what carried him along before: a train, a lift.
    const { drift } = this; if (n.tick - this.began > 1) { drift.set(x, y, z).divideScalar(dt); return 0 } x -= drift.x * dt; y -= drift.y * dt; z -= drift.z * dt
    const s = at[0] * at[0] + at[1] * at[1] + at[2] * at[2], far = x * x + y * y + z * z; if (this.join.fresh || far < 0.01 * s || far > 9 * s) return 0
    this.join.moved((x * at[0] + y * at[1] + z * at[2]) / s, (x * at[4] + y * at[5] + z * at[6]) / s, (x * at[8] + y * at[9] + z * at[10]) / s); return LEGS
  }
  /** Near the camera he has habits, as far as his arms are his own: not busy with his move, his hands or a play(), and empty. */
  private behave(p: Pose, q: Cue, dt: number, care: Care) {
    const { c, body } = this, b = (c._rules as Runner).b; if (care || !b || !c.alive) { this.habits?.clear(); return }
    let arms = 0, waved = 0; for (let s = 0; s < 2; s++) { const a = this.top[s + 2]; if (q.holds[s ? 'handR' : 'handL'] || c.holding(s ? 'right' : 'left')) continue; if (a.kind === GOES || a.owner === 'rest') arms |= 1 << s; else if (FLIES.has(a.owner)) waved |= 1 << s }
    (this.habits ??= new Habits(c, b, this.limbs, this.springs, body.size)).frame(p, q, dt, c.strafe ? 0 : arms, waved)
  }
  /** A blow has changed his speed since the last picture as no legs can: whatever goes by that comes over to it by and by. */
  private shoved(q: Cue, dt: number): number { const { x, z } = q.vel, w = this.rode, d = Math.sqrt((x - w.x) ** 2 + (z - w.z) ** 2), S = this.all[0], goes = q.going && S.kind === GOES; w.set(x, 0, z); const was = this.trod; this.trod = goes; return goes && was && d > 2 + 30 * dt ? S.mine : 0 }
  /** His speed on the last picture, and whether he went on his feet. */ private readonly rode = new Vector3(); private trod = false
  /** Who aims over his shoulder bends up and down with the view. */
  private aim(p: Pose, dt: number) {
    const { c } = this, to = c.strafe && c.player && !this.at.look ? clamp(c.player.input.pitch, -0.9, 0.9) : 0; this.pitch = damp(this.pitch, to, 10, dt); if (Math.abs(this.pitch) < 1e-3) return
    for (const i of AIMS) { const a = this.pitch / 6; p.turn(i, Math.sin(a), 0, 0, Math.cos(a)) }
  }
  /** Where he rolls, dives, lies or kneels, nothing of him is under the floor: his trunk is lifted, then hands, elbows, feet and knees come up onto it, and fingers and toes lie on it. In the air the floor is that on which he will come down, once he is over it: before that he is still in front of its edge. */
  private clear(p: Pose, q: Cue) {
    const { G, P } = p, { size, toe } = this.body, h = size.hip, n = q.floor.out, c = Math.cos(q.yaw), s = Math.sin(q.yaw), lies = q.on === 'ground' || q.on === 'down', nx = lies ? n.x * c - n.z * s : 0, ny = lies ? n.y : 1, nz = lies ? n.x * s + n.z * c : 0
    if (q.on === 'ground') for (const [i, f] of TOES) flatten(G, i, nx, ny, nz, this.limbs.all[f].held ? 0 : (P[i * 3 + 1] - toe) / (0.1 * h))
    const floor = q.on === 'air' ? q.landing && q.landing.y < q.pos.y + 0.02 ? q.landing.y - q.pos.y : -9 : lies ? 0 : -9, sx = nx / ny, sz = nz / ny; if (floor < -h) return
    let up = 0; for (const i of THICK) up = Math.max(up, below(floor, sx, sz, P, i * 3) + this.body.thick(G, i, -nx, -ny, -nz)); if (up > 0) for (let i = 1; i < P.length; i += 3) P[i] += up
    else if (Math.min(P[10], P[16] - 0.1 * h) > floor + 0.5 * h && (q.going || Math.min(P[KNEES[0]], P[KNEES[1]]) > floor + 0.2 * h)) return
    let deep = 0; for (const [a, r, aside] of LIMBS) {
      const j = (a + 1) * 3, e = (a + 2) * 3, arm = a < B.thighL, ball = arm ? -h : below(floor, sx, sz, P, e + 3) + toe /* heel up, that is the lowest */, short = Math.max(below(floor, sx, sz, P, e) + r * h, (ball + Math.sqrt(ball * ball + 2.5e-3 * h * h)) / 2 - 0.01 * h), sag = below(floor, sx, sz, P, j) + 0.05 * h
      if (short > 0 || sag > 0) { const o = a * 3, up = Math.max(0, short); if (sag > 0) lift(P, o, j, e, up, sag, Math.sign(aside)); else _v.set(P[j] - P[o], P[j + 1] - P[o + 1], P[j + 2] - P[o + 2]); reach(p, a, P[e], P[e + 1] + up, P[e + 2], _v.x, _v.y, _v.z, true); if (!arm) p.hang(a + 3) }
      flatten(G, arm ? a + 2 : a + 3, nx, ny, nz, -below(floor, sx, sz, P, arm ? e : e + 3) / ((arm ? 0.2 : 0.1) * h), arm ? Math.sign(aside) : 0); if (!arm) deep = Math.max(deep, below(floor, sx, sz, P, e + 3) + toe)
    } if (lies) this.limbs.seen.under = deep * this.c.scale.y
  }

  /** Where a hand or a foot is on a wall, no knee and no foot of his goes into it: a foot that is free is led out before it, and a knee goes round outwards until it only touches. */
  private beside(p: Pose, q: Cue) {
    const { P, at: e } = p, h = q.holds, size = this.body.size.hip, hand = planeOf(h.handL) ?? planeOf(h.handR); let g: Grip | undefined, nx = 0, ny = 0, nz = 0, far = 0
    for (const [a, foot, other, side] of LEGS_) {
      // Round a corner each leg has the wall that its own foot is on.
      const on = planeOf(h[foot]) ?? hand ?? planeOf(h[other]); if (!on) continue
      if (on !== g) { // Out of the wall and how far it is, as the model has it.
        g = on; const n = wayDrawn(on, on.out, _n); let off = on.at.x; if (on.along) { gripDrawn(on, _v); off = n.x * (e[12] - _v.x) + n.y * (e[13] - _v.y) + n.z * (e[14] - _v.z) }
        const k = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], x = (n.x * e[0] + n.y * e[1] + n.z * e[2]) / k, y = (n.x * e[4] + n.y * e[5] + n.z * e[6]) / k, z = (n.x * e[8] + n.y * e[9] + n.z * e[10]) / k, l = Math.sqrt(x * x + y * y + z * z) || 1; nx = x / l; ny = y / l; nz = z / l; far = off / Math.sqrt(k)
      }
      const o = a * 3, j = o + 3, c = o + 6, deep = this.limbs.all[foot].grip ? 0 : Math.max(0, 0.09 * size - far - nx * P[c] - ny * P[c + 1] - nz * P[c + 2], 0.05 * size - far - nx * P[c + 3] - ny * P[c + 4] - nz * P[c + 5])
      if (deep > 0) { reach(p, a, P[c] + nx * deep, P[c + 1] + ny * deep, P[c + 2] + nz * deep, P[j] - (P[o] + P[c]) / 2, P[j + 1] - (P[o + 1] + P[c + 1]) / 2, P[j + 2] - (P[o + 2] + P[c + 2]) / 2, true); p.hang(a + 3) }
      // The knee goes on a circle about the line from hip to foot. u: where it is on that, v: where it would be a quarter of the way on.
      const at = _v.set(P[o], P[o + 1], P[o + 2]), d = _n.set(P[c], P[c + 1], P[c + 2]).sub(at).normalize(), u = _w.set(P[j], P[j + 1], P[j + 2]).sub(at), t = u.dot(d), v = _u.crossVectors(d, u.addScaledVector(d, -t)), mid = 0.07 * size - far - nx * (at.x + d.x * t) - ny * (at.y + d.y * t) - nz * (at.z + d.z * t)
      const A = nx * u.x + ny * u.y + nz * u.z, B = nx * v.x + ny * v.y + nz * v.z, S = Math.sqrt(A * A + B * B); if (mid <= A || S < 1e-4) continue
      let way = Math.atan2(B, A); if (Math.abs(way) > 2.6 && way * v.x * side < 0) way -= 2 * Math.PI * Math.sign(way); turn(p, a, a + 1, _q.setFromAxisAngle(d, way - Math.sign(way) * Math.acos(clamp(mid / S, -1, 1))), at)
    }
  }

  // ---- the moment that is drawn ----
  private moment(b: Cue, n: Cue, alpha: number): Note {
    const { at: q, c } = this, k = n.still ? 1 : alpha, late = this.late = (1 - k) * STEP
    // On the ground a flight goes on until it is over.
    const { fall } = this, falls = this.falls = !n.still && (n.on === 'ground' || n.on === 'down') && fall.since(n, k) < 0; q.tick = n.tick; q.still = n.still; q.on = falls || this.climb.drops && n.on === 'ground' ? 'air' : n.on; q.going = n.going && !falls; q.steps = n.steps; between(q.pos, b.pos, n.pos, k); between(q.vel, b.vel, n.vel, k); between(q.push, b.push, n.push, k); const turn = angleTo(b.yaw, n.yaw); q.yaw = Math.abs(turn) > AT_ONCE ? n.yaw : b.yaw + turn * k; q.turn = lerp(b.turn, n.turn, k); q.asked = lerp(b.asked, n.asked, k); q.tall = lerp(b.tall, n.tall, k); q.roof = n.roof
    q.floor.host = n.floor.host; between(q.floor.out, b.floor.out, n.floor.out, k); between(q.floor.push, b.floor.push, n.floor.push, k); q.floor.grade = lerp(b.floor.grade, n.floor.grade, k); q.plays = n.plays; q.holds = n.holds; q.look = n.look
    const L = n.landing; if (L || falls) { q.landing = q.end; q.end.t = falls ? -fall.since(n, k) : L!.t + late; q.end.y = falls ? n.pos.y : L!.y; q.end.speed = falls ? fall.speed : L!.speed } else q.landing = null
    // A leap begins with all of its speed, a tap ends it at once, and so does the first step of a walk begin: nothing of him is on the way from the one to the other.
    if (falls) q.vel.y = -fall.speed; else if (begins(b, n) || cut(b, n)) q.vel.y = n.vel.y; if (n.going && !b.going) { q.vel.x = n.vel.x; q.vel.z = n.vel.z } const like = this.gather(b, n); const airs = this.carry(b, n), goes = b.going && n.going; this.like = goes ? lerp(this.liked, like, k) : like; this.airs = goes ? lerp(this.aired, airs, k) : airs
    { const from = falls || !begins(b, n) ? this.flown : 0, to = falls ? 1 : this.flight(b, n); this.share = falls ? 1 : from + (to - from) * k; this.passes = falls ? 0 : (Math.min(1, to) - Math.min(1, from)) / STEP }
    if (falls) { const s = fall.flew; show(q.body, s.name, s.move, s.t + fall.gone(n, k), s.seconds, s.side); q.body.clip = s.clip; q.body.loop = s.loop; q.body.way = s.way } else this.earlier(q.body, n.body); q.job = n.job && this.earlier(q.hands, n.job); const v = this.v = Math.sqrt(q.vel.x * q.vel.x + q.vel.z * q.vel.z); this.way = v > 0.2 ? wrapAngle(yawOf(q.vel.x, q.vel.z) - q.yaw) : 0
    // How fast his feet go round is told by the rules. Where they set the round anew it is worked out.
    const own = paceOf(n.body.move.stride, v, c.height), d = b.going && n.going ? (n.phase - b.phase + 1) % 1 * 120 : 0; this.pace = d > 0.1 && d < Math.max(6, 2 * own) ? d : own; q.phase = this.phase = falls ? fall.phase : (n.phase - late * this.pace / 2 + 1) % 1; return q
  }
  private earlier(to: Showing, s: Showing) { show(to, s.name, s.move, Math.max(0, s.t - this.late), s.seconds, s.side); to.clip = s.clip; to.loop = s.loop; to.way = s.way; return to }

  // ---- what drives which part ----
  private find(before: Cue, now: Cue, q: Cue, lifted?: 'stand' | 'hang') {
    const { c, all } = this, m = q.body, look = m.move.look, own = !!(m.clip || look.clip || look.stance) && !(q.going && WAYS[m.name]); this.n = 0; if (!this.falls) this.up = this.rise(before, now); const S = this.next(ALL)
    if (lifted) { this.stands(S); const T = lifted === 'hang' && this.clips.get('ledge_hang'); if (T) { S.table = T; S.owner = lifted; S.x = this.round((this.age - this.late) / T.dur, T.loop); S.rate = 1 / T.dur; S.palm = 'hook' } } else
    if (q.going && (!own || look.part && look.part !== 'all')) { S.kind = GOES; S.legs = this.legs = this.legsFor(WAYS[m.name] ? m.name : 'go'); S.owner = S.legs; S.since = 0; S.x = this.phase; S.rate = this.pace / 2 } else this.stands(S)
    if (own && !lifted) this.moves(this.next(PART[look.part ?? 'all'] || (m.side ? ARM_R : ARM_L)), m, this.falls ? this.fall.flew : before.body, this.falls ? this.fall.flew : now.body, q)
    if (q.job && (q.job.move.look.clip || q.job.move.look.stance || q.job.clip)) this.moves(this.next((PART[q.job.move.look.part ?? 'arms'] || (q.job.side ? ARM_R : ARM_L)) & (q.going ? ~LEGS : ALL)), q.job, before.job, now.job!, q)
    for (const a of q.plays) if (!a.ending && this.n < all.length) this.plays(a, q)
    // A stance over some parts says little of them: what is under it lies there as well.
    let left = ALL, open = ALL; for (let i = this.n - 1; i >= 0; i--) { const s = all[i], M = s.parts & left; s.mine = M; if (s.kind !== STANDS || M === ALL) left &= ~s.parts; for (let r = 0; r < 5; r++) if (M & open & 1 << r) this.top[r] = s; open &= ~s.parts }
  }
  /** Whom a game moves by hand stands on what is close below, or hangs from an edge beside him (perch.ts), though by the rules he falls. */
  private lifted(): 'stand' | 'hang' | undefined { const { c, perch_: p } = this; return c.lifted > 9 && p && p.kind !== 'air' && !c.skills.state ? p.kind : undefined }
  private next(parts: number) { const s = this.all[this.n++]; s.parts = parts; s.stance = s.beat = ''; s.cut = false; s.look = null; s.table = null; s.mirrored = false; s.over = s.spin = s.pace = 0; s.done = s.much = 1; s.comes = s.goes = 0; s.palm = undefined; return s }
  private legsFor(name: string): Legs {
    // A game may give him other moves while he goes.
    const N = this.named, w = this.clips.get('walk'), r = this.clips.get('run'), s = this.clips.get('sprint'); if (N[0] !== w || N[1] !== r || N[2] !== s) { N[0] = w; N[1] = r; N[2] = s; this.ways.clear() }
    let L = this.ways.get(name); if (!L) this.ways.set(name, L = new Legs(this.body, (n) => this.clips.get(n), name === 'go' ? rowsFor(this.own) : WAYS[name])); L.hurt = this.hurt; L.brake = this.brakes; return L
  }
  /** The legs he went on last. */ private legs?: Legs
  /** At ease, or as the game has him stand. Who then goes on slowly walks, though he has run before. */
  private stands(S: Source) { if (this.legs) this.legs.gait = 0; const { c, clips } = this, m = this.at.body, rest = m.clip ?? c.rest, T = rest === 'idle' && !c.holding('right') && !this.own('idle') && clips.get('idle_calm') || clips.get(rest) || clips.get('idle')!; S.kind = PLAYS; S.table = T; S.owner = 'rest'; S.since = 0; S.x = this.round((this.age - this.late) / T.dur, T.loop); S.rate = 1 / T.dur; if (rest !== 'idle') return; if (this.winded || this.hurt > 0.3 && !c.holding('right')) { S.stance = S.owner = this.winded ? 'winded' : 'sore'; if (!this.winded) S.much = this.hurt; S.comes = 0.5 } else if (this.proud > 0.06 && this.proud < 0.75) { S.stance = S.owner = 'proud'; S.comes = 0.26; S.goes = 0.4 } }
  /** A move by its look. */
  private moves(S: Source, m: Showing, b: Showing | undefined, n: Showing, q: Cue) {
    const falls = this.share > 1 && m.move.like === 'jump', look = falls ? FALLS : m.move.look, own = !m.clip && look.instead && this.own(look.instead) ? look.instead : undefined, name = m.clip ?? own ?? (typeof look.clip === 'function' ? look.clip(q) : look.clip), since = Math.round(this.falls ? this.fall.tick - 1 - n.t / STEP : q.tick - n.t / STEP); S.look = look; S.owner = m.name; S.since = since; if (look.stance) S.beat = m.beat; S.stance = look.stance && !own && STANCES[look.stance] ? look.stance : ''; S.palm = look.palm; S.comes = S.goes = look.join ?? 0; const lasts = m.beat ? m.move.beats![m.beat] : m.seconds, flies = !m.beat && lasts === Infinity; S.u = m.beat ? m.u : flies ? Math.min(1, this.share) : clamp(m.t / lasts); S.pace = flies ? this.passes : S.u < 1 ? 1 / lasts : 0
    S.mirrored = !!look.side && m.side !== (name && LEFT.has(name) ? 0 : 1); S.table = name ? this.clips.get(name, S.mirrored) : null; S.kind = S.table ? PLAYS : STANDS; if (!S.table && !S.stance) { if (name) S.table = this.clips.get(q.on === 'air' ? 'fall' : 'idle'); if (!S.table) { this.stands(S); return } S.kind = PLAYS }
    if (S.table) {
      const { gone, went } = this; S.x = this.through(S.table, m, look, q, gone - went * this.late / STEP); S.rate = 1 / S.table.dur
      if (b && b.name === n.name && n.t > b.t) { let d = this.through(S.table, n, look, this.c.cues.now, gone) - this.through(S.table, b, look, this.c.cues.before, gone - went); if (S.table.loop) d -= Math.round(d); S.cut = look.by === 'rise' && cut(this.c.cues.before, this.c.cues.now); S.rate = S.cut ? 0 : d / STEP }
    }
    if (look.turn) { const { axis, rounds, from = 0, by = 0.85, even } = look.turn, past = m.beat && m.beat !== firstOf(m.move.beats!), x = past ? 1 : clamp((S.u - from) / (by - from)), full = 2 * Math.PI * (S.mirrored && axis !== 'x' ? -rounds : rounds); S.done = clamp((x - 0.85) / 0.15); S.over = full * (even ? x : x * x * (3 - 2 * x)); S.spin = x > 0 && x < 1 ? full * (even ? 1 : 6 * x * (1 - x)) * S.pace / (by - from) : 0 }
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
    let out = 0; for (let r = 0; r < 5; r++) { const s = this.top[r], l = this.last[r]; if (s.owner !== l.owner || s.beat !== l.beat || Math.abs(s.since - l.since) > 1 || (s.kind === GOES ? s.legs : s.table ?? s.stance) !== l.what || s.kind === GOES && Math.abs(s.rate - l.rate) > 0.3 * Math.max(s.rate, l.rate) /* all at once he takes other steps */ || this.borne(r) !== l.borne) out |= 1 << r; else if (s.kind !== STANDS) { let d = s.x - l.x - l.rate * dt; if (s.kind === GOES || s.table!.loop) d -= Math.round(d); if (Math.abs(d) * (s.kind === GOES ? 1 : s.table!.dur) > (dt && !(s.cut && Math.abs(d) > 0.02) ? 0.12 : 1e-4)) out |= 1 << r } } return out
  }
  /** A trunk on hips of another source is turned to make up for them: when his legs join it, or leave it, that ends or begins at once, and when those hips leap it leaps with them. */
  private borne(r: number) { const s = this.top[r]; return r === 1 && s.kind === PLAYS && !(s.mine & LEGS) }
  private keep(r: number) { const s = this.top[r], l = this.last[r]; l.borne = this.borne(r); l.owner = s.owner; l.since = s.since; l.beat = s.beat; l.what = s.kind === GOES ? s.legs : s.table ?? s.stance; l.x = s.x; l.rate = s.rate; l.goes = s.goes }

  // ---- the pose of it ----
  /** Lays every source over the parts that are its own, as it is now or was some seconds ago. True when the legs have changed from one way of going to another. */
  private lay(p: Pose, q: Cue, ago: number): boolean {
    let turned = false; p.gait = undefined; for (let i = 0; i < this.n; i++) {
      const s = this.all[i], M = s.mine; if (!M) continue
      if (s.kind === GOES) { const hot = q.body.name === 'hot_foot' || q.body.name === 'ablaze' ? 0.13 * p.size.hip : 0; s.legs!.raise = this.wet || hot ? Math.min(0.36 * p.size.footL, 0.5 * this.wet + hot) : 0; turned = s.legs!.lay(p, this.v, this.like, this.pace, (this.phase - ago * this.pace / 2 + 1) % 1, this.way, !!(M & UPPER), this.airs); continue }
      if (s.table) this.clip(p, s, M, ago); if (s.stance) { STANCES[s.stance](this.posture.begin(s.mirrored), p.size, q, clamp(s.u - s.pace * ago), this.c.height); if (s.much < 1) this.posture.share(s.much); strike(p, this.posture, !s.table && M === ALL) }
      if (M & LEGS && s.look) this.tilt(p, s, q, ago)
    }
    // Water at his hips lifts his arms, and a strong wind in his face one of them before his eyes, if they have nothing else to do.
    if (q.on === 'ground') { this.over(p, q, 'wade', smooth(0.16, 0.42, this.wet / this.c.height)); this.over(p, q, 'shield', this.gale) }
    // Every flight that ends on his feet: the next foot that comes down goes ahead.
    const to = q.body.move.then?.land; if (q.on === 'air' && q.landing && q.landing.t < 0.2 && (!to || to === 'go') && this.c.habits.ready) { const r = this.posture.begin(q.phase < 0.5); STANCES.ready(r, p.size, q, 0, this.c.height); strike(p, r.share(r.part * this.top[0].done), false) }
    return turned
  }
  /** Lays so much of a stance for trunk and arms over somebody who only goes or stands. */
  private over(p: Pose, q: Cue, stance: string, share: number) { const s = this.top[2]; if (share < 0.01 || s.kind !== GOES && s.owner !== 'rest') return; const r = this.posture.begin(false); STANCES[stance](r, p.size, q, 0, this.c.height); strike(p, r.share(share), false) }
  private clip(p: Pose, s: Source, M: number, ago: number) {
    const T = s.table!, { body, under } = this, x = this.round(s.x - s.rate * ago, T.loop); for (let r = 0; r < 5; r++) if (M >> r & 1) { sample(T, x, 1, p.q, PARTS[REGIONS[r]], true); norm(p.q, PARTS[REGIONS[r]]) }
    if (M & LEGS) { sampleHip(T, x, body.unit, p.hip, true); const to = s.look?.hips; if (to === 'level' || to === 'way') { p.hip.x = p.hip.z = 0; const L = this.at.landing, end = T.hip[T.hip.length - 2], climbs = to === 'way' && (end - T.hip[1]) * body.unit > 0.4 * body.hip.y /* a toy's has no way up in it */; p.hip.y = body.hip.y * 0.98 + (climbs ? p.hip.y - end * body.unit + (L ? L.y - this.at.pos.y : 0) : 0) } else if (typeof to === 'number') p.hip.y += to * body.hip.y / 0.932; else if (to === 'seat') this.seat(p) } else if (M & TRUNK) { sample(T, x, 1, under, HIPS, true); norm(under, HIPS); bear(p, under) }
  }
  /** Hips on the seat that is there: as far down as the clip has him on the one it was recorded on, so far he is on this one. */
  private seat(p: Pose) {
    const S = this.c.cues.now.seat, { body } = this, T = this.clips.get('sit_idle'); if (!S || !T) return; const y = T.hip[1] * body.unit, z = T.hip[2] * body.unit, lies = p.hip.y < 0.6 * y; if (lies) { p.hip.x = S.aside; p.hip.y = S.up; p.hip.z = -S.lies; return }
    const k = clamp((body.hip.y - p.hip.y) / Math.max(0.05, body.hip.y - y)); p.hip.y += (S.up - y) * k; p.hip.z += (-S.back - z) * k
  }
  /** Leans and turns the whole of him about his middle, as his move says. Who rolls or lies does it along the slope. */
  private tilt(p: Pose, s: Source, q: Cue, ago: number) {
    const { look } = s, low = look!.feet === 'free' && (q.on === 'ground' || q.on === 'down') ? clamp((0.7 - (q.body.move.tall ?? q.tall) /* from its first moment on, so that a join leads over to it */) / 0.1) : 0
    if (low && this.lies.y < 0.999) { const n = this.lies, C = Math.cos(q.yaw), S = Math.sin(q.yaw); _q.setFromUnitVectors(UP, _v.set((n.x * C - n.z * S) * low, n.y, (n.x * S + n.z * C) * low).normalize()); _v.set(p.hip.x, p.hip.y, p.hip.z).applyQuaternion(_q); p.hip.x = _v.x; p.hip.y = _v.y; p.hip.z = _v.z; _r.fromArray(p.q, 0).premultiply(_q).toArray(p.q, 0) }
    const { tips } = this.posture, leans = !!s.stance && !!(tips.x || tips.z); if (!look!.tilt && !look!.turn && !leans) return; _t.x = _t.y = _t.z = _t.round = _t.up = 0; look!.tilt?.(q, _t, clamp(s.u - s.pace * ago)); if (leans) { _t.x += tips.x; _t.z += tips.z } const over = s.over - s.spin * ago, turn = look!.turn; _q.setFromAxisAngle(AXES.y, _t.y).multiply(_r.setFromAxisAngle(AXES.x, _t.x)).multiply(_r.setFromAxisAngle(AXES.z, _t.z)); if (turn) _q.multiply(_r.setFromAxisAngle(AXES[turn.axis], over)); if (_t.round) _q.multiply(_r.setFromAxisAngle(AXES.y, _t.round))
    const y = look!.about !== undefined ? look!.about * this.c.height : p.hip.y + 0.08 * this.body.hip.y; _v.set(p.hip.x, p.hip.y - y, p.hip.z).applyQuaternion(_q); p.hip.x = _v.x; p.hip.y = _v.y + y + _t.up * this.body.hip.y; p.hip.z = _v.z; _r.fromArray(p.q, 0).premultiply(_q).toArray(p.q, 0)
  }
  /** The shape of a hand: around what it holds, as the clip has it, as his move says, or loose, and half closed at a run. */
  private palm(side: 0 | 1, dt: number) {
    const s = this.top[side ? 3 : 2], hold = this.limbs.all[side ? 'handR' : 'handL'].grip, T = s.palm === 'clip' && s.table?.fingers ? s.table : undefined, shape: Palm = hold ? hold.palm : this.c.holding(side ? 'right' : 'left') ? 'bar' : T ? 'clip' : s.palm && s.palm !== 'clip' ? s.palm : 'loose'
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
    const { c } = this, i = this.old ? -1 : this.body.bones.findIndex((b) => b?.name === bone); if (i < 0) { const b = c.anim.bones[c.rig.index.get(bone) ?? -1]; return b ? b.getWorldPosition(out) : out.copy(c.pos) }
    // Nothing that frames have left behind may count here: not whether he was seen walking or running.
    const p = this.was; this.falling(c.cues.before, now); this.find(c.cues.before, now, this.moment(c.cues.before, now, 1)); const L = this.all[0].legs, gait = L?.gait ?? 0; if (L) L.gait = 0; this.lay(p, this.at, 0); if (L) L.gait = gait
    p.stand(); return out.fromArray(p.P, i * 3).applyAxisAngle(UP, now.yaw).multiply(c.scale).add(_v.set(now.pos.x, now.pos.y, now.pos.z))
  }
}
/** Flights in which his arms do nothing that counts. */
const FLIES = new Set<unknown>(['jump', 'fall', 'air_jump', 'double', 'triple', 'long', 'wall_kick', 'kick_off', 'leap_off', 'let_go'])
/** How high his knees are, in the places of a pose. */
const KNEES = [(B.thighL + 1) * 3 + 1, (B.thighR + 1) * 3 + 1]
/** The limbs with their sides: how thick each is, in heights of the hips. */
const AIMS = [B.spine, B.chest, B.head], TOES = [[B.toeL, 'footL'], [B.toeR, 'footR']] as const, LIMBS = [[B.armL, 0.035, 1], [B.armR, 0.035, -1], [B.thighL, 0.075, 0.5], [B.thighR, 0.075, -0.5]] as const
const standing = new WeakMap<Table, boolean>()
/** Is this a clip for somebody who stands: does he neither go in it, nor kneel, fall or turn over? high: how high the hips of this family are at rest, in the numbers of a table. */
function stays(T: Table, high: number): boolean {
  let is = standing.get(T); if (is !== undefined) return is; is = !T.speed; const H = T.hip; for (let i = 0; i < H.length; i += 3) { const x = H[i] - H[0], z = H[i + 2] - H[2]; if (H[i + 1] < 0.8 * high || x * x + z * z > 0.16 * high * high) { is = false; break } }
  standing.set(T, is); return is
}
/** The name of the first beat. */ const firstOf = (beats: Record<string, number>) => { for (const b in beats) return b }
/** Does a flight end on this step? Who hops down stairs in a run flies nowhere. */
const lands = (b: Cue, n: Cue) => b.on === 'air' && (n.on === 'ground' || n.on === 'down') && stanceOf(b.body.move) === 'air' && b.body.t > 0.1
/** Has he let go of the button on this step, so that he no longer rises as he did? */
const cut = (b: Cue, n: Cue) => b.vel.y - n.vel.y > 1.5 && n.vel.y > 0
/** Has another move begun with this record, or the same one anew? */
const begins = (b: Cue, n: Cue) => n.body.name !== b.body.name || n.body.t < b.body.t
const between = (to: V3, a: V3, b: V3, k: number) => { to.x = a.x + (b.x - a.x) * k; to.y = a.y + (b.y - a.y) * k; to.z = a.z + (b.z - a.z) * k }
/** Which way an elbow or a knee has to point so that it is so much higher: it goes outwards round the line from the first joint of the limb to its last one, no further than that takes. up: how much higher that one gets. aside: 1 on his left. */
function lift(P: Float32Array, first: number, mid: number, last: number, up: number, more: number, aside: number) {
  _w.set(P[last] - P[first], P[last + 1] + up - P[first + 1], P[last + 2] - P[first + 2]).normalize(); _v.set(P[mid] - P[first], P[mid + 1] - P[first + 1], P[mid + 2] - P[first + 2]); const along = _v.dot(_w); _v.addScaledVector(_w, -along); _u.crossVectors(_w, _v)
  const high = Math.sqrt(_v.y * _v.y + _u.y * _u.y); if (high < 1e-4) { _v.addScaledVector(_w, along); return } const top = Math.atan2(_u.y, _v.y), left = Math.acos(clamp((_v.y + more) / high, -1, 1)), way = _u.x * aside < 0 ? -1 : 1, full = 2 * Math.PI, turn = way * Math.min((way * (top - left) + 2 * full) % full, (way * (top + left) + 2 * full) % full), c = Math.cos(turn), s = Math.sin(turn); _v.multiplyScalar(c).addScaledVector(_u, s).addScaledVector(_w, along)
}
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
