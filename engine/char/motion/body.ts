// What stands behind Moving: one body, with everything that its moves may ask of it and do with it. Moves see as much of it as move.ts
// tells. Those that came over from the skills of before use more: what he keeps until he lands, and what his hands are on.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { STEP } from '../../core/time'
import type { Bar, Climbable, Nimble, Track } from '../skills'
import { Senses } from './around'
import type { Cues, Hold } from './cue'
import { Grasp } from './holding'
import { DRIVE, leggy, slide, travel } from './drive'
import { stanceOf, type Grip, type HeroJob, type HeroMove, type LimbName, type Moving, type Side, type Stance, type V3 } from './move'
import { Pad } from './wishes'
import type { Rider } from '../borne'
import type { Burden } from '../carry'
import type { Toy } from '../toys'
import type { Ail } from './ills'
import type { Pair, Sent } from './pairs'
import type { Work } from './work'

/** A move as somebody has it: with his numbers, and with its moments counted from its beginning. */
export interface Entry { readonly name: string; readonly m: HeroMove; readonly n: Record<string, number>; readonly beats: readonly string[]; readonly ends: readonly number[]; /** The move with each of its looks. */ readonly looks: readonly HeroMove[] }
export function entry(name: string, m: HeroMove, given?: unknown): Entry {
  const n = { ...m.nums }, first = Object.keys(n)[0], beats = Object.keys(m.beats ?? {}); let at = 0
  if (typeof given === 'number' && first) n[first] = given; else if (given && typeof given === 'object') Object.assign(n, given)
  return Object.freeze({ name, m, n, beats, ends: beats.map((b) => at += m.beats![b]), looks: [m, ...(m.look.also ?? []).map((l) => ({ ...m, look: { ...m.look, ...l } }))] })
}
const NOTHING = entry('', { of: 'go', say: '', like: 'stand', look: {} })
export const handsOf = (m: HeroMove) => m.hands ?? 0

/** A move while it lasts: that of the whole body, or that of the hands. */
export class Lane {
  x = NOTHING; t = 0; u = 0; /** Its moment, by number, and whether that has begun on this step. */ i = 0; struck = false
  /** The foot, the hand, the side of the wall or of the turn it goes by. */ side: Side = 0; /** The way he went as it began, in radians in the world. */ way = 0
  /** Which of its looks he shows. The move may choose another one as it begins. */ take = 0
  /** How much longer than written it takes: a pull over a low edge is quicker than over a high one. */ stretch = 1; private fresh = true
  /** Seconds that a move of the hands counts for itself. Counters and places of Body belong to that of the body, which goes on beside it. */ own = 0
  /** Of the hands' own moves: what each limb is on. The body keeps its hands off that when it goes over to another move. */ readonly has: Record<LimbName, Grip | null> = { handL: null, handR: null, footL: null, footR: null }
  get name() { return this.x.name }
  /** It, as he shows it now. */ get shown(): HeroMove { return this.x.looks[this.take] ?? this.x.m }
  get beat() { return this.x.beats[this.i] ?? '' }
  /** Seconds in all, Infinity when something else ends it. */ get seconds() { const { ends } = this.x; return ends.length ? ends[ends.length - 1] * this.stretch : Infinity }
  set(x: Entry) { this.x = x; this.t = this.u = this.i = this.own = this.take = 0; this.struck = false; this.fresh = true; this.stretch = 1 }
  /** Time goes on. True when its last moment is over. */
  tick(dt: number) {
    const { ends } = this.x, k = this.stretch, t = this.t += dt; let i = 0; while (i < ends.length && t >= ends[i] * k) i++
    const over = i > 0 && i === ends.length; if (over) i--; this.struck = this.fresh || i !== this.i; this.fresh = false; this.i = i
    if (ends.length) { const from = i ? ends[i - 1] * k : 0, last = ends[i] * k - from; this.u = last === Infinity ? 0 : Math.min(1, (t - from) / last) } return over
  }
  /** Has this moment begun? A name, or seconds. */
  past(from: string | number) { return typeof from === 'number' ? this.t >= from : this.i >= this.x.beats.indexOf(from) }
}

/** Where a foot came down. on('step', (surface, who, print) => …) hands it on, for tracks in snow and for those who follow them. It is filled in again with every step: copy what you keep. */
export interface Print { /** 0 the left, 1 the right. */ foot: Side; x: number; y: number; z: number; /** The way he looks. */ yaw: number }
/** What each kind of body has in a way of its own: people (people.ts), and those with a Walker (creature-walk.ts). */
export interface Ways {
  /** Goes, falls and swims by today's numbers, for one step. */ crisp(b: Body, share: number, air: number): void
  /** Do today's numbers rule now, whatever his handling: in deep water, thrown, in a dash? */ bound(b: Body): boolean
  /** The numbers of 'flow' have moved him on this step. */ flow?(b: Body): void; /** A move has begun in which he neither walks nor falls. */ seized?(b: Body): void
  /** Just after a leap he goes on without the stick: at a run, or at his walk. */ readonly eager?: boolean
  /** Deep water carries him. */ afloat(b: Body): boolean; /** Shares of his run in it, without and with sprint. Left out: as on foot. */ readonly swim?: readonly [number, number]; /** Swims by the numbers of sets/water.ts, also under water. */ readonly dives?: boolean
  /** He wades: what the current does to him. */ streams?(b: Body): void; /** Has a flight or a fall that asks for no water ended in it? */ douses?(b: Body): boolean
  /** Is he thrown about, so that nothing begins? Does he still recover from a roll? */ held?(b: Body): boolean; tired?(b: Body): boolean
  /** Back on the ground at this speed, after so many seconds in the air. */ landed(b: Body, hard: number, flew: number): void
  /** His head has met a ceiling at so many m/s. */ bumps?(b: Body, speed: number): void; /** And he a wall, running straight into it. */ meets?(b: Body, speed: number): void
  /** A foot has come down: b.print. */ trod(b: Body): void
  /** A knock that is only seen. */ jolt(b: Body, kind: string, power: number, x: number, y: number, z: number): void
  /** Rolls by today's numbers. */ roll(b: Body): void
  /** What is seen and heard of a stop at so many m/s, of a roll, of a jump in the air, of a crash. */ brakes?(b: Body, speed: number): void; rolls?(b: Body): void; /** One move on the ground has led to the next in time, so many in one go. */ links?(b: Body, n: number): void; again?(b: Body): void; slam?(b: Body): void
  /** Its own legs jump, by today's numbers; what is heard of a jump of its own. */ jump?(b: Body): void; leapt?(b: Body): void
  /** Other buttons of its player, after the presses of moves. busy: a move has its body. */ acts?(b: Body, busy: boolean): void
}
/** Where he goes by himself: the last steps to a thing that he uses. */
export interface Lead {
  /** The place, and which way he looks there. */ x: number; z: number; yaw: number; /** Seconds that he tries. */ t: number
  /** He goes there though the stick is still pushed, as long as that does not point away. */ sure?: boolean
  /** The stick is held, and was held that way as he pressed: only another push of it calls him off. */ way?: V3; /** Seconds that it has been pushed another way. */ other?: number
  /** And he stops there. */ stops?: boolean; /** He only bends his way so far to one side: which. */ bends?: number; /** He is about to run past it: he brakes and turns back. */ back?: boolean
  /** The place moves with this, which was there on the step before. */ on?: Entity; was?: V3; /** Hand in hand with somebody: always as fast as he is. */ along?: { readonly vel: V3 }
  /** The nearest that he has come to it, and seconds since then. */ least?: number; idle?: number
  /** The ground ends before it: he goes no further than that. */ ends?: boolean
  /** Something stands in his way: on which side he goes round it, 0 if there is no way round; and seconds that he has done so. */ round?: number; rounds?: number
}
const NEVER = -1e9, LIMBS: readonly LimbName[] = ['handL', 'handR', 'footL', 'footR']

export class Body implements Moving {
  readonly pad = new Pad(this); readonly around = new Senses(this)
  /** What his body does, what his hands do beside it, and the one of the two whose turn it is. */ readonly body = new Lane(); readonly job = new Lane(); now = this.body
  grip?: Grip
  constructor(readonly e: Nimble, readonly ways: Ways) {}

  // ---- what moves see ----
  get m() { return this.e.mover! }
  get pos() { return this.e.pos } get vel() { return this.e.vel }
  get yaw() { return this.e.yaw } set yaw(v: number) { this.e.yaw = v }
  get h() { return this.e.height } get r() { return this.e.radius } /** Metres that he is thicker ahead of him than people usually are. */ get stout() { return this.e._stout ?? 0 }
  get leggy() { return leggy(this.e) }
  /** How high his shoulders are, in metres, as far as rules know: toys have them at half their height. */ get shoulder() { return this.e._reach * this.h - this.arm }
  /** @internal A low shoulder and short reach relative to the full height, as on the toy rigs. */
  get shortArms() { return this.e._reach <= 0.9 }
  /** From there to the middle of a palm that is stretched out: short for toys. */ get arm() { return (this.e._arm ?? (this.shortArms ? 0.225 : 0.365)) * this.h }
  /** Metres from his feet to his hips when he stands, as far as rules know. */ get hips() { return (this.shortArms ? 0.18 : 0.52) * this.full }
  /** How high they really are: a giant whom nobody plays has a mover no higher than a door. */ get waist() { const w = this.e._girth; return w ? w.hips * this.h : this.hips }
  /** Metres from his middle to where he ends, ahead with his chest or his belly, and behind him. */ get fore() { const { h, stout } = this, w = this.e._girth; return Math.max((w?.chest ?? 0.073) * h, stout && 0.082 * h + stout) } get aft() { return (this.e._girth?.back ?? 0.073) * this.h }
  /** His head is a ball, as far as rules know: so wide, its middle so high over his feet and so far ahead of him. */ get skull() { return (this.e._girth?.head ?? 0.066) * this.h } get crown() { return (this.e._girth?.crown ?? 0.93) * this.h } get pokes() { return (this.e._girth?.pokes ?? 0) * this.h } get snout() { return (this.e._girth?.snout ?? 0) * this.h }
  get on(): Stance { const s = stanceOf(this.body.x.m); return s === 'ground' || s === 'air' ? this.m.grounded ? 'ground' : 'air' : s }
  /** What mud, haste and cold leave of his speed. */ private get share() { return this.e.pace * this.e._slow }
  get walk() { return this.e.walkSpeed * this.share } get run() { return this.e.speed * this.share } get sprint() { return this.e.sprintSpeed * this.share }
  get speed() { return Math.hypot(this.e.vel.x, this.e.vel.z) }
  /** The way he goes, in radians; where he looks while he stands. */ get course() { const v = this.e.vel; return v.x * v.x + v.z * v.z > 0.04 ? Math.atan2(v.x, v.z) : this.e.yaw }
  get t() { return this.now.t } get beat() { return this.now.beat } get u() { return this.now.u }
  /** While a move is only asked whether it may begin, its own numbers. */ asking?: Entry
  get n() { return (this.asking ?? this.now.x).n }
  get free() { return Math.max(0, 2 - handsOf(this.body.x.m) - (this.job.x === NOTHING ? 0 : handsOf(this.job.x.m)) - (this.load?.limbs.length ?? 0)) }
  at(beat: string) { return this.now.struck && this.now.beat === beat }
  /** The step on which a move began and ended the last time, and on which he last stood or held on to something. */ private readonly begun = new Map<string, number>(); private readonly ended = new Map<string, number>(); touched = 0
  since(move: string) { return this.body.name === move || this.job.name === move ? 0 : (this.e.g.clock.tick - (this.ended.get(move) ?? NEVER)) * STEP }
  once(name = (this.asking ?? this.now.x).name) { return (this.begun.get(name) ?? NEVER) < this.touched }
  /** How often he has made a move that has several looks: they come by turns. */ private readonly made = new Map<string, number>()
  turnOf({ name, looks }: { readonly name: string; readonly looks: readonly unknown[] }) { if (looks.length < 2) return 0; const n = this.made.get(name) ?? 0; this.made.set(name, n + 1); return n % looks.length }
  noted(name: string, end: boolean) { (end ? this.ended : this.begun).set(name, this.e.g.clock.tick) }

  // ---- how he is steered on this step ----
  get plane() { return this.e.skills.plane }
  /** By the stick of a player. */ steered = false; /** With the sprint button. */ sprints = false; /** The crouch that is still held down has had what it was for. */ spent = false; /** Something held him when the step began: a blow, a stun. */ locked = false; /** Orders of code: to run, not to walk. */ runs = true
  /** Gathers speed, turns in arcs, skids. Otherwise today's numbers rule. */ flows = false
  /** Its numbers: those of DRIVE, and what the game said over them. */ hand: typeof DRIVE = DRIVE
  /** m/s with the stick pushed all the way, and with the stick as it is. */ top = 0; asked = 0; /** No faster than this where it is too low to walk, and how low that is: metres over his feet. */ crawl = Infinity; roof = Infinity

  /** Metres that his feet are under water, or in mud. */ sunk = 0; /** The deep water that he is in: how high it stands in the world, without the waves that somebody has made, and how deep it is there. */ readonly sea = { top: 0, still: 0, depth: 0 }

  // ---- what is left of what he did: seconds that run out ----
  /** His hands take hold of nothing: now, and as it was before this step; what a move that ends adds to it. */ again = 0; still = 0; credit = 0
  /** Just after a leap the way he goes counts more than the stick. */ lock = 0
  /** Until the next dash. */ cool = 0; /** Slides on after a push. */ slip = 0; /** When a blow met him that did not make him stagger. */ hitAt = -9; /** Has just leapt out of the water. */ dry = 0

  // ---- what he has until he lands ----
  /** Jumps, dashes and seconds under a cloth; and how many heads he has trodden on. */ jumps = 0; dashes = 1; sailed = 0; trod = 0; /** Seconds that he has climbed. */ toil = 0
  /** The jump button still holds him up. */ rising = false; /** He is on a leap that is as high as it is, whatever the button does. */ whole = false; /** It was pressed in the air. */ armed = false; /** The press of it that a Walker has been told of: that keeps it for the ground, and as long as nobody has used it up it counts at a wall too. */ told = -1
  /** Seconds since he stood, fastest fall so far (below 0), and how hard he landed on the step before: 1 puts a hand to the ground. */ off = 0; fell = 0; hard = 0; /** The step on which he came down last, and how many leaps in one go have come just then. */ down = NEVER; prompt = 0
  /** The top of his leap is a round one. */ get held() { return this.rising || this.whole }
  /** Out of the wall he kicked off last, out of the one he slid along last, and when that was. */ readonly same = new Vector3(); readonly beside = new Vector3(); besideAt = -9; /** Out of the wall that he has run along on this flight: no wall twice. */ readonly ran = new Vector3()

  /** The corner that he was in last: out of the one wall, out of the other, and where he stood in it. */ readonly nook = { a: new Vector3(), b: new Vector3(), at: new Vector3(Infinity) }

  // ---- what he holds on to ----
  /** Out of the wall, where he comes from and where he goes over an edge, the way along a rail or of a dash. */ readonly out = new Vector3(); readonly from = new Vector3(); readonly to = new Vector3(); readonly along = new Vector3()
  /** What it belongs to, and where that was. */ host?: Entity; readonly hostAt = new Vector3(); hostYaw = 0; /** Where he is on it, with hands and feet. */ readonly grasp = new Grasp()
  /** The last step on which whoever lets go of what he swings on flies furthest. */ ripe = NEVER; /** Metres along it, or how high it is; seconds the stick asks for something; seconds until the next dust. */ mark = 0; stick = 0; dust = 0; /** The last step on which the ground was not too steep for him. */ level = 0; /** Seconds that he has leant on something loose. */ leans = 0
  /** Seconds that a pull up takes, how high the edge is over which he goes, and seconds until he is over it: above 0 the picture knows of it. */ span = 0; brim = 0; due = 0; climbs?: Climbable; rail?: Track; bar?: Bar; /** What he did before this move, in today's words: 'wall', 'hang' …. */ clung = ''
  /** Limbs that hold, for the cue; and those of the move before, while the next begins: what goes on holding is no new hold. */ readonly holds: Record<LimbName, Hold | null> = { handL: null, handR: null, footL: null, footR: null }; readonly kept: Record<LimbName, Hold | null> = { handL: null, handR: null, footL: null, footR: null }

  /** What a move has found when it was asked, for its begin: never look for a thing twice. */ found?: unknown
  /** What hero.do was given with the move that he makes: the bench to sit on. */ target?: Entity
  /** Where he sits or lies, seen from the place of his feet: see Cue.seat; yaw: the way he looks there, in the world. */ readonly seat = { up: 0.5, back: 0.24, aside: 0, lies: 0.24, turn: 0, yaw: 0, edge: 0.2, floor: 0.41, rise: 0, pillow: 0 }
  /** What his hands work on, and what they carry. */ work?: Work; load?: Burden; /** How somebody else carries him. */ rider?: Rider; /** With whom he makes a move that takes two; and since he was last asked for something, has such a move been given up before it was done? */ pair?: Pair; undone = false
  /** Thrown up by a friend, he is on his way to where he will stand; and whom he has thrown up himself. */ sent?: Sent; threw?: Sent
  /** Where he is led. */ lead?: Lead; /** What ails him. */ ail?: Ail; /** What he stands or sits on to get along. */ toy?: Toy

  /** Seconds that he still keeps his speed because one move led to the next, how many have in one go, and what he did last on the ground or in the air, with the step on which that ended. */ linked = 0; links = 0; readonly last = { name: '', at: NEVER }

  // ---- his feet ----
  /** The speed by which they go, m/s: hurry() in drive.ts. */ quick = 0; /** He has let go of the stick. */ stops = true
  /** How steep it is where he goes, also on stairs; the length of a tread there, the way he goes, and how many of them he takes with one step, 0 where there are none; and of the flight that he is on the stairs so far, the metres from the first to the last of them, and those since. */ grade = 0; tread = 0; treads = 0; /** How much he limps, 0..1. */ limp = 0; /** Seconds that he has fought for his balance at the edge of a beam. */ wavers = 0; /** Seconds that something else than the stick has been turning him: a wall, say. */ taken = 0; readonly flight = { n: 0, long: 0, since: 9, rise: 0 }
  /** Goes on them; through two steps: 0 the left foot comes down, .5 the right; and how many have come down. */ going = false; phase = 0; steps = 0; /** Where the last one is. */ readonly print: Print = { foot: 0, x: 0, y: 0, z: 0, yaw: 0 }

  // ---- what moves do ----
  /** Goes over to another move in the middle of a step. The runner says how. */ becomes: (move: string) => void = () => {}
  /** He has gone his way on this step, on his own feet or in free flight, and met a wall at so many m/s. */ moved = false; carried = false; met = 0; /** Why he left the ground: what on('jump') hears. */ how = ''
  /** Leaves the ground by a move of his own, not because somebody asks for it from outside. */ leaping = false
  leap(rise: number, speed?: number, yaw?: number) { this.soars(this.e.jumpHeight * rise * (this.load?.springs ?? 1), speed, yaw) }
  /** The same, so many metres high. */
  soars(height: number, speed?: number, yaw?: number) {
    this.leaping = true; this.e.jumpUp(height, this.how || 'ground'); this.leaping = false
    if (speed !== undefined) { const a = yaw ?? this.course, v = this.e.vel; v.x = Math.sin(a) * speed; v.z = Math.cos(a) * speed }
  }
  go(share = 1) { travel(this, share, 1) }
  glide(grip: number, steer = 0) { slide(this, grip, steer) }
  fly(steer: number) { travel(this, 1, steer) }
  stay(to: V3, u = 1) {
    const p = this.e.pos, m = this.m; p.x += (to.x - p.x) * u; p.y += (to.y - p.y) * u; p.z += (to.z - p.z) * u; this.e.vel.set(0, 0, 0); this.clings(); m.lift *= Math.exp(-14 * STEP)
  }
  /** Another part of him counts as his place from now on, so many metres higher: he himself is where he was, also in the picture, which begins at the last step. */
  shifts(up: number) { const { e } = this; e.pos.y += up; e._p0.y += up; const last = (e as { cues?: Cues }).cues?.now; if (last) last.pos.y += up }
  /** Neither stands nor falls: he holds on to something. */ clings() { this.m.grounded = false; this.m.air = 0.2; this.moved = true }
  /** Goes by his speed, once a step, through Mover. */
  shift() { const { m } = this, v = this.e.vel, x = v.x, z = v.z; m.move(STEP); this.moved = true; this.met = m.wall ? -(x * m.wallNormal.x + z * m.wallNormal.z) : 0 }
  /** Height, half width and highest step of the mover when he stands upright, while he does not. */ private upright = 0; private wide = 0; private over = 0
  /** Makes himself small, or stands up again if there is room for it. Returns whether he is small. */
  duck(share: number): boolean {
    const s = this.m.s, full = this.upright || s.height; if (this.flows) { this.fit(share); return this.small } if (share >= 1) { if (this.upright && !this.around.low()) this.stand(); return !!this.upright }
    const to = Math.max(s.radius * 2.02, full * share); if (to > s.height + 1e-6 && this.around.low(to)) return true; this.shrinks(); s.height = to; return true
  }
  private shrinks() { const s = this.m.s; if (this.upright) return; this.upright = s.height; this.wide = s.radius; this.over = s.step }
  /** Takes up this share of his height, if there is room to be so tall. Down on his belly he is narrower too, and climbs only lower steps; whoever gets up close to a wall is pushed off it by what he was narrower. */
  fit(share: number) {
    const s = this.m.s; if (share >= 1 && !this.upright) return; this.shrinks(); const to = this.upright * share, r = Math.min(this.wide, to / 2.02); if (to > s.height + 1e-6 && !this.around.room(to, Math.min(r, s.radius))) return
    if (share >= 1) this.stand(); else { s.height = to; s.radius = r; s.step = share > 0.45 /* bent or rolled up, but on his feet: he goes up what he goes up else */ ? this.over : Math.min(this.over, to * 0.45) }
  }
  /** As narrow as that, and as tall as he is: sideways through a gap, or with his back to a wall. duck(1) ends it. */ thin(r: number) { this.shrinks(); this.m.s.radius = Math.min(this.wide, r) }
  /** Half his width as he usually goes. */ get broad() { return this.upright ? this.wide : this.m.s.radius }
  stand() { const s = this.m.s; if (this.upright) { s.height = this.upright; s.radius = this.wide; s.step = this.over } this.upright = 0 }
  get small() { return this.upright > 0 }
  get full() { return this.upright || this.m.s.height }
  /** How tall he stands there. The mover of whoever is not played is no higher than a door, but a giant is: his shoulders say so. */ get grown() { return Math.max(this.full, Math.min(this.h, 1.2 * this.shoulder)) }
  tall(share: number) { this.duck(share) }
  safe(seconds: number) { this.e.safe = Math.max(this.e.safe, seconds) }
  hold(limb: LimbName | 'hands' | 'near', at: Grip, seconds: number) {
    const from = this.e.g.clock.tick, hold = (l: LimbName) => { const was = this.holds[l] ?? this.kept[l]; this.holds[l] = was?.grip === at ? was : { grip: at, from, way: seconds }; if (this.now === this.job) this.job.has[l] = at }
    if (limb === 'hands') { hold('handL'); hold('handR') } else hold(limb === 'near' ? this.nearer(at) ? 'handR' : 'handL' : limb)
  }
  private nearer(g: Grip): Side { const p = this.around.placeOf(g), e = this.e; return (p.x - e.pos.x) * Math.cos(e.yaw) - (p.z - e.pos.z) * Math.sin(e.yaw) < 0 ? 1 : 0 }
  /** Each of his two moves lets go only of what is its own. */
  drop(limb?: LimbName | 'hands') { const by = this.now === this.job; for (const l of LIMBS) if ((!limb || limb === l || limb === 'hands' && l.startsWith('hand')) && this.works(l) === by) { this.holds[l] = null; if (by) this.job.has[l] = null } }
  /** Is this limb on something for the sake of what his hands do? */ works(l: LimbName) { const g = this.job.has[l]; return !!g && this.holds[l]?.grip === g }
  jolt(kind: string, power: number, from?: V3) { this.ways.jolt(this, kind, power, from?.x ?? 0, from?.y ?? 0, from?.z ?? 0) }
  tell(event: string, x?: unknown, y?: unknown) { this.e.emit(event, x, y) }
  /** Turns to a direction, the quicker the higher the rate. */ face(x: number, z: number, rate?: number) { this.e.skills.turn(x, z, STEP, rate) }
  /** Share of his speed that hands leave to the legs. */ get legs() { return this.job.x === NOTHING ? 1 : this.work?.legs ?? (this.job.x.m as HeroJob).legs }
  /** Do his hands do something beside it? */ get busy() { return this.job.x !== NOTHING }
  idle() { this.job.set(NOTHING) }
}
