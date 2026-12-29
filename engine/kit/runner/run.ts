// A run: whoever runs, the way before them and what becomes of them on it. Rules only, in fixed steps, alike on every machine; what is seen of it stands in show.ts.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { guard, warn } from '../../core/errors'
import { angleTo, clamp, damp, Rng, wrapAngle } from '../../core/math'
import type { Player } from '../../input/input'
import type { Prize } from './fair'
import { figure } from '../figure'
import type { Maker } from '../../render/sculpt'
import { going, takes, type Going } from './feet'
import { gives } from './gifts'
import { Chaser } from './chaser'
import { Layer, type Laid } from './lay'
import { AIR, DOWN, DUCK, Field, FEEL, floorAt, JUMP, LEFT, Legs, manner, newManner, NONE, OUT, RAIL, RIGHT, RUN, step, WALL, type Manner, type Solid } from './rules'
import type { GiftSpot, RunnerPiece, RunnerThing, TargetSpot, When } from './stretch'
import { RunnerPilot, type Wheel } from './pilot'
import { SEATS } from './rides'
import type { RunnerRide, RunnerSetup } from './setup'
import type { Show } from './show'
import { Way } from './way'

/** Words for what somebody does just now. */
const DOES = ['run', 'jump', 'slide', 'rail', 'wall', 'out'] as const
export type RunnerDoing = typeof DOES[number]
/** Seconds after a stumble in which nothing stops him, in which a second one ends it, and in which he has his speed back; and what is left of that at first. */
const SAFE = 0.85, CLOSE = 6, BACK = 1.3, LEFT_OVER = 0.6

/** One of those who run. Its events come from the body: hero.on('stumble', …). */
export class RunnerState {
  /** Metres so far. */ get metres() { return Math.max(0, Math.min(this.s, this.run.o.long || Infinity)) }
  /** Coins that he has. You may give or take some. */ coins = 0; /** Points: 1 for a metre, 5 for a coin, 10 for whoever gets away at the last moment, all of it times the multiplier. */ get score() { return Math.floor(this.points) } private points = 0
  /** m/s now. */ speed = 0; /** Hearts left, in a run with hearts. You may give or take some. */ hearts: number; /** Times that he stumbled. */ stumbles = 0
  /** Still running. */ alive = true; /** How it ended: 'front' 'fell' 'caught' 'finish'. */ end = ''
  /** 0: whoever chases him is far behind; 1: right behind him. See chase(). */ chased = 1
  /** Seconds in which nothing can stop him: whatever he runs into breaks. You may set it: run.of(hero).safe = 8. */ safe = 0
  /** @internal */ s = 0; /** @internal */ was = 0; /** @internal */ wasX = 0; /** @internal */ wasY = 0; /** @internal */ readonly legs = new Legs(); /** @internal */ readonly m: Manner; /** @internal */ readonly going: Going; /** @internal */ queue: number[] = []; private ox = 0; private oy = 0; private skip?: Solid; private skipped = 0; /** @internal Seconds since his last press, and what it was. */ pressed = 9; /** @internal */ last = NONE
  /** @internal Seconds since he stumbled last, and seconds until the chaser falls back. */ trip = 9; /** @internal */ near = 0; /** @internal */ lag = 0; /** @internal */ shy = 0; /** @internal Coins in a row, for the sound. */ row = 0; /** @internal */ rowAt = 0; /** Seconds for which wings still carry him. */ aloft = 0; private drop: () => void; private up = 0; private far = 0; /** So far he has been. */ private been = 0; /** It was said that something else moves him. */ private astray = false
  /** @internal His bit in what lies on the way for each of them. */ readonly bit: number; /** @internal What carries him. */ readonly ride?: RunnerSetup['ride']
  /** @internal Where he was so many metres back, for whoever comes after him. */ readonly trace = new Float32Array(256 * 2)
  constructor(/** @internal */ readonly run: RunnerGame, readonly who: Entity, /** @internal */ readonly index: number) {
    const o = run.o; this.bit = 1 << index; this.ride = o.options.ride === undefined && (who as { walker?: { o: { dives?: boolean } } }).walker?.o.dives ? undefined : o.ride /* a fish needs no raft */; this.hearts = o.hearts; this.m = newManner({ ...run.ground.m }); this.manner(0); const n = run.count, L = this.m.lanes, wide = L || Math.max(1, Math.floor(this.m.edge * 2 / (this.girth * 1.7))), row = Math.floor(index / wide), abreast = Math.min(wide, n - row * wide), apart = L && (L - abreast) % 2 && (abreast - 1) * 2 < L ? 2 : 1 /* two on three lanes leave the middle free */, side = (index - row * wide - (abreast - 1) / 2) * apart
    // Side by side; who finds no lane of his own begins a few steps behind.
    this.legs.stand(this.m, L ? clamp(Math.round((L - 1) / 2 + side), 0, L - 1) : 0, 0, this.m.rows >> 1); this.s = this.was = -row * (L ? 2.6 : 3.4); if (!L) this.legs.x = clamp(side * this.girth * 1.2, -this.m.edge, this.m.edge); this.chased = o.chaser ? 1 : 0; this.near = 0.5 /* it is there as he sets out, and soon behind whoever looks on */
    this.going = going(this.legs, o.wings ? 'wings' : this.ride ? 'ride' : 'feet', typeof this.ride === 'string' && this.ride in SEATS ? SEATS[this.ride as RunnerRide].stance : 'way_board')
    this.wasX = this.legs.x; this.wasY = this.legs.y; this.place(0); who.pos.copy(this.going.at); who.yaw = this.going.yaw; who._snap(); this.drop = takes(who, this.going); who.data.runner = this
  }
  /** @internal Metres that he takes up aside, with what carries him. */ get girth() { const { ride } = this; return !ride ? 0.95 : typeof ride === 'string' && ride in SEATS ? SEATS[ride as RunnerRide].wide : 1.5 }
  /** His height, for what he fits under. */ get height() { return (this.who as { height?: number }).height ?? 1.78 }
  get player(): Player | undefined { return (this.who as { player?: Player }).player ?? this.run.g.players.find((p) => p.entity === this.who) }
  /** What he does: 'run' 'jump' 'slide' 'rail' 'wall' 'out'. */ get doing(): RunnerDoing { return DOES[this.legs.mode] }
  /** The lane he is in: 0 is the middle. Where one steers freely, metres to the right of it. */ get lane() { return this.m.lanes ? this.legs.lane - (this.m.lanes >> 1) : this.legs.x }
  /** Hands him a gift at once, as if he had picked it up: run.of(hero).give('wings'). By its name, ours or one of your own. */ give(gift: string) { gives(this.run, this, gift) }
  /** Brings whoever chases him right behind him for so many seconds, as a stumble does: another stumble in that time and he is caught. 0: it falls back. */
  chase(seconds = CLOSE) { if (!this.run.o.chaser) { warn('run.of(…).chase: nobody comes after him in this run.', "Give the run a chaser: 'wolf', or leave out hearts and chaser: false."); return } this.near = Math.max(0, seconds) }

  /** @internal What he can do so far on, with what gifts make of it. */ manner(k: number, m = this.m) { manner(m, k, this.height); if (this.who.power('boots')) m.leap *= 1.28 }

  // ---- hands ----
  /** @internal The computer runs for him. */ pilot?: RunnerPilot; private readonly own: Hands = { move: { x: 0, y: 0 }, pointer: { tap: false }, _own: false, isForced: true, pressed: () => false, set(o) { this.move.x = o.move[0]; this.move.y = o.move[1] } }
  /** Lets the computer run for him, as well as somebody of that skill, 0 to 1; false: himself again. */
  drive(skill: number | false = 0.9) { if (skill === false) { this.pilot = undefined; const p = this.player; if (p && !p.bot) p.input.free() } else this.pilot = new RunnerPilot(this.run, this, skill) }
  /** What is pressed on this step, by whatever there is: a flick of the stick, a key, a button, a stroke of a finger. Three presses may wait. */
  private hands(i: Hands) {
    const { m, legs, queue } = this, { x, y } = i.move, has = (n: string) => this.run.g.inputs.index.has(n), push = (a: number) => { if (queue.length < 3) queue.push(a) }, own = i._own; i._own = true
    if (m.lanes) { const d = Math.abs(x) > 0.5 && Math.abs(x) > Math.abs(y) * 0.8 ? Math.sign(x) : Math.abs(x) < 0.3 ? 0 : this.ox; if (d && d !== this.ox) push(d < 0 ? LEFT : RIGHT); this.ox = d } else { legs.steer = Math.abs(x) < 0.08 ? 0 : x; legs.lift = Math.abs(y) < 0.08 ? 0 : y; const d = Math.abs(x) > 0.75 ? Math.sign(x) : Math.abs(x) < 0.4 ? 0 : this.ox; if (d && d !== this.ox && this.run.corner(this.s)) push(d < 0 ? LEFT : RIGHT); this.ox = d }
    if (m.lanes || !m.rows) { const d = Math.abs(y) > 0.55 && Math.abs(y) > Math.abs(x) * 0.8 ? Math.sign(y) : Math.abs(y) < 0.3 ? 0 : this.oy; if (d && d !== this.oy) push(d > 0 ? JUMP : DOWN); this.oy = d }
    for (const n of UPS) if (has(n) && i.pressed(n)) { push(JUMP); break } for (const n of DOWNS) if (has(n) && i.pressed(n)) { push(DOWN); break }
    if (this.run.o.tap && i.pointer.tap) push(JUMP); i._own = own
  }

  // ---- a step ----
  /** @internal */ tick(dt: number) {
    const { run, legs, going: w, who } = this, p = this.player, { g } = run; this.was = this.s; this.wasX = legs.x; this.wasY = legs.y; w.tripped += dt; this.trip += dt; this.pressed += dt; this.shy -= dt; if (this.safe > 0) this.safe -= dt; if (this.skipped > 0) this.skipped -= dt; w.on = !who.parent && who.alive
    if (!w.on) return; if (!this.astray && run.time > 0.5 && who.pos.distanceToSquared(w.at) > 4) { this.astray = true; warn(`g.runner: ${who.label} does not go along the way.`, 'Something else moves it on every step: leave its pos, vel and yaw alone while it runs, or let somebody else run.') } if (!this.alive) { this.ends(dt); return }
    const held = (who as { rooted?: number }).rooted ?? 0, wait = held > 0 || !!who._ice || run.waits; const i: Hands | undefined = p && !run.g.demo ? p.input : this.pilot && this.own; if (this.pilot && i && !wait) this.pilot.tick(i); if (i && !wait) this.hands(i)
    const k = run.share(this.s); this.manner(k); const back = Math.min(1, this.trip / BACK), top = run.speedAt(this.s) * (LEFT_OVER + (1 - LEFT_OVER) * back) * this.boost(); this.speed = wait ? 0 : this.speed < top ? Math.min(top, this.speed + Math.max(9, top * 0.9) * dt) : damp(this.speed, top, 6, dt); w.v = this.speed; this.s += this.speed * dt; this.points += this.speed * dt * run.times
    const act = wait ? NONE : this.queue.shift() ?? NONE, before = legs.mode, n = run.field.look(this.was - 1, this.s + 1), { near } = run.field, { lane, row, x } = legs; if (act) { this.pressed = 0; this.last = act }
    if (this.aloft > 0) this.sails(act, dt); else { step(legs, act, this.was, this.s, near, n, this.m, dt); if (legs.met) this.meets(legs.met, legs.how, x) }
    if (this.alive) this.told(before, lane, row, act); this.passes(near, n); this.comes(); /* what was to happen here comes before what is picked up a little farther on */ this.takes(); if (run.o.chaser) this.chases(dt); this.place(dt); if (run.o.long && this.s >= run.o.long) this.finish('finish')
  }
  /** What gifts make of his speed, all that his game does to it (who.mod), and being behind the others where all share one picture. */
  private boost() { return (this.aloft > 0 ? 1.5 : 1) * (1 + this.lag) * (this.shy > 0 ? 0.74 : 1) * this.who._slow }
  /** Up in the air with a gift: over everything, from side to side as he likes. */
  private sails(act: number, dt: number) {
    const { legs: r, m } = this; this.aloft = Math.max(0, this.aloft - dt); if (m.lanes) { if (act === LEFT || act === RIGHT) { const to = clamp(r.lane + (act === LEFT ? -1 : 1), 0, m.lanes - 1); if (to !== r.lane) { r.lane = to; r.from = r.x; r.k = 0 } } if (r.k < 1) { r.k = Math.min(1, r.k + dt / m.change); const q = 1 - r.k, to = (r.lane - (m.lanes - 1) / 2) * m.wide; r.x = to - (to - r.from) * q * q * (1 + 0.6 * r.k) } } else { r.u = damp(r.u, r.steer * m.aside, FEEL.nimble, dt); r.x = clamp(r.x + r.u * dt, -m.edge, m.edge) }
    r.mode = AIR; const to = ALOFT; r.vy = (damp(r.y, to, 3.4, dt) - r.y) / dt; r.y += r.vy * dt; r.off = 1; r.t += dt; r.wait = NONE; r.left = 0
    if (this.aloft > 0) return; const { run, s } = this, far = this.speed * 1.5; if (run.firm(s, far) > s) { this.aloft = dt; return } /* not over a hole */ r.vy = 0; this.safe = Math.max(this.safe, 1.1); run.clears(s, s + far)
  }
  /** Up he goes, for so many seconds. @internal */ soars(seconds: number) { this.aloft = seconds; this.legs.on = null; this.run.skyward(this, seconds) }
  /** He has run into something. */
  private meets(q: Solid, how: string, x: number) {
    const { run, legs: r, who } = this, thing = q.of as RunnerThing | undefined, firm = q.kind === 'corner' || q.kind === 'gap'
    if (q === this.skip && this.skipped > 0) return
    // Nothing stops him for a moment after a stumble, or with a shield: what is in his way breaks.
    if (this.safe > 0 && !firm) { if (how !== 'side') { run.breaks(q, this); this.praise('smash', 5) } return }
    const shield = who.power('shield'); if (shield && how !== 'side') { if (firm) this.rescue(q); else run.breaks(q, this); this.safe = 0.7; shield.end(); who.emit('saved', how); return }
    if (how === 'side') {
      // Against its flank: back to where he came from.
      this.skip = q; this.skipped = 0.5; if (this.m.lanes) { const to = clamp(r.lane + (x < (q.x0 + q.x1) / 2 ? -1 : 1), 0, this.m.lanes - 1); r.lane = to; r.from = r.x; r.k = 0 } else { r.u = Math.sign(r.x - (q.x0 + q.x1) / 2) * this.m.aside * 0.7; r.x += Math.sign(r.u) * 0.12 }
      this.going.over = this.m.lanes ? r.from < (q.x0 + q.x1) / 2 ? 'left' : 'right' : r.u < 0 ? 'left' : 'right'; this.stumble(how, thing); return
    }
    if (how === 'low' || how === 'high') { if (thing) thing.hit = true; run.breaks(q, this, true); this.stumble(how, thing); return }
    // Who flies goes through a wall once, if nobody is at his heels: in the air there are more of them than on the ground.
    if (run.o.wings && run.o.chaser && !(this.near > 0) && how === 'front') { run.breaks(q, this); this.stumble(how, thing); return }
    if (this.hearts > 1) { this.hearts--; if (firm) this.rescue(q); else run.breaks(q, this); this.safe = 1.6; this.trip = this.going.tripped = 0; this.going.over = 'high'; who.emit('stumble', how, who, thing); run.hurt(this); return }
    this.finish(how === 'fell' ? 'fell' : 'front')
  }
  /** Over a gap or round a corner although he has missed it. */
  private rescue(q: Solid) { const r = this.legs; if (q.kind === 'corner') { r.turned = q.s0; return } r.mode = AIR; r.y = Math.max(r.y, 0.2); r.vy = this.m.leap * 1.15; r.off = 1; r.t = 0; r.slam = false; r.met = null; this.run.clears(q.s1 - 0.1, q.s1 + this.speed * 0.8) }
  private stumble(how: string, thing?: RunnerThing) {
    const { who, run } = this; this.stumbles++; this.row = 0; if (how !== 'side') this.going.over = how === 'low' ? 'low' : 'high'; if (run.o.hearts) { if (--this.hearts <= 0) { this.finish('front'); return } } else if (run.o.chaser) { if (this.near > 0) { this.finish('caught'); return } this.near = CLOSE }
    this.trip = this.going.tripped = 0; this.safe = SAFE; who.emit('stumble', how, who, thing); run.hurt(this)
  }
  /** It is over for him, one way or the other. @internal */
  finish(why: string) {
    const { who, run, legs: r } = this; if (!this.alive) return; this.alive = false; this.end = why; this.going.why = why === 'finish' ? 'home' : why; this.going.ended = 0; this.up = why === 'fell' ? r.vy : 0; this.far = why === 'front' ? -this.speed * 0.32 : this.speed; r.mode = OUT; if (why === 'caught') this.chased = 1
    this.queue.length = 0; who.emit(why === 'finish' ? 'finish' : 'out', why); run.leaves(this)
  }
  /** What becomes of him when it is over: thrown back by a wall, down into a gap, or running out behind the finish. */
  private ends(dt: number) {
    const { legs: r, going: w } = this; w.ended += dt; const { why } = w; this.far = damp(this.far, 0, why === 'home' ? 0.9 : why === 'caught' ? 5 : 3.5, dt); this.speed = Math.abs(this.far); w.v = this.speed; this.s += this.far * dt
    if (why === 'fell') { this.up -= 26 * dt; r.y = Math.max(-60, r.y + this.up * dt) } else if (r.y > 0 && why !== 'home') { this.up -= 26 * dt; r.y = Math.max(this.run.floor(r, this.s, this.m), r.y + this.up * dt) } else if (why === 'home') r.y = damp(r.y, 0, 10, dt); this.place(dt)
  }
  /** On his feet again, with nothing near before him. @internal */
  again() {
    const { legs: r, m, run } = this; this.alive = true; this.end = ''; this.going.why = ''; this.going.ended = 0; const far = run.speedAt(this.s) * 2.6; this.s = Math.max(1, run.firm(this.s, far)); run.clears(this.s - 1, this.s + far); this.legs.stand(m, r.lane, 0, m.rows >> 1); if (this.hearts < 1) this.hearts = 1; this.safe = 1.8; this.near = 0; this.trip = 0.4; this.speed = 0; this.queue.length = 0; this.place(0); this.who._snap(); this.who.emit('again')
  }

  // ---- what comes of it ----
  /** Tells what he has begun to do, for sounds, effects and whoever listens. */
  private told(before: number, lane: number, row: number, act: number) {
    const { legs: r, who, going: w } = this, m = r.mode; if (m === AIR && before !== AIR && r.vy > 1) { w.leaps++; who.emit('jump', before === WALL ? 'wall' : before === RAIL ? 'rail' : act === JUMP || r.wait === NONE && this.last === JUMP && this.pressed < 0.3 ? 'ground' : 'ramp') } else if (m === DUCK && before !== DUCK) who.emit(before === AIR ? 'rollon' : 'duck'); else if (m === RAIL && before !== RAIL) who.emit('grind'); else if (m === WALL && before !== WALL) who.emit('wallrun'); else if ((m === RUN || m === DUCK) && before === AIR) who.emit('touchdown', Math.min(1, w.vel.y / -14)); if (r.lane !== lane) who.emit('lane', r.lane - (this.m.lanes >> 1)); if (r.row !== row) who.emit('row', r.row)
  }
  /** Out of the way of something at the last moment. */
  private passes(near: readonly Solid[], n: number) {
    if (this.aloft > 0) return; const { legs: r } = this
    for (let i = 0; i < n; i++) { const q = near[i]; if (q.off || !(this.was < q.s0 && this.s >= q.s0)) continue; const lanes = this.m.lanes > 0, inside = r.x > q.x0 && r.x < q.x1, wall = q.kind === 'wall' || q.kind === 'deck'
      // In lanes: whoever was still in its lane a moment ago, or left the ground just before it. Where one steers freely: a hand's breadth beside it, on his way past.
      const by = wall ? lanes ? r.k < 1 && r.from > q.x0 && r.from < q.x1 : !inside && Math.min(Math.abs(q.x0 - r.x), Math.abs(q.x1 - r.x)) < FEEL.half + 0.42 && Math.abs(r.u) > 2 : inside && this.pressed < 0.24 && (q.kind === 'low' && r.mode === AIR && r.t < 0.2 || q.kind === 'high' && r.mode === DUCK && r.t < 0.16); if (by) { this.praise('close', 10); return } }
  }
  /** Picks up the coins that he comes by; with a magnet all that are near. */
  private takes() {
    const { run, legs: r, who, s, was } = this, l = run.prizes, pulls = !!who.power('magnet'), reach = pulls ? 8 : 0.7, wide = pulls ? 9 : 0.95, up = this.height * 0.5; for (let i = run.first; i < l.length; i++) {
      const c = l[i]; if (c.s > s + reach) break; if (c.got! & this.bit) continue; if (c.gift) { if (Math.abs(c.s - s) < 1 && Math.abs(c.x - r.x) < 1.05 && Math.abs(c.y - r.y - up) < up + 0.7) { c.got = c.got! | this.bit; gives(run, this, (c.gift as GiftSpot).kind) } continue } if (c.s < was - 0.7 || Math.abs(c.x - r.x) > wide || Math.abs(c.y - r.y - up) > (pulls ? 6 : up + 0.55)) continue
      c.got = c.got! | this.bit; this.row = run.time - this.rowAt < 0.7 ? this.row + 1 : 1; this.rowAt = run.time; const n = who.power('double') ? 2 : 1; this.coins += n; this.points += 5 * n * run.times; run.show?.takes(c, this, pulls); who.emit('coin', n, { metres: c.s, lane: this.m.lanes ? Math.round(c.x / this.m.wide + (this.m.lanes - 1) / 2) - (this.m.lanes >> 1) : c.x })
    }
  }
  /** What waits for him where he is now. */
  private comes() { const { s, been } = this; if (s <= been) return; this.been = s; for (const w of this.run.whens) { if (w.s > s) break; if (w.s > been) guard('g.runner p.when', () => w.run(this.who, w.s)) } }
  /** Points beside the metres, and a word for it. @internal */
  praise(what: string, points: number) { this.points += points * this.run.times; this.who.emit('praise', what, this.who, points) }
  /** The chaser: near after a stumble, else far behind. */
  private chases(dt: number) { if (this.run.g.demo) { this.chased = 0.86; return } if (this.near > 0) this.near -= dt; this.chased = damp(this.chased, this.near > 0 ? 1 : 0, this.near > 0 ? 5 : 0.8, dt) }

  // ---- where he is ----
  /** @internal Metres that he is over the place that the rules have him at, and beside it: several in one lane go side by side. */ lift = 0; /** @internal */ by = 0; /** @internal */ aft = 0
  /** Through the air everybody goes with his middle in the middle of a row. What hovers does so a hand's breadth over the ground, and comes down where it makes itself small; whoever swims and has no raft lies in the water. */
  private lifts() { const { who, ride, run: { o } } = this, h = (who as { hover?: number }).hover ?? 0; return o.wings ? 0.4 - middle(who) : o.style.water && !ride ? -0.45 * this.height : Math.min(0.32, h) * (this.legs.mode === DUCK ? 0.1 : 1) + (!ride ? 0 : typeof ride === 'string' && ride in SEATS ? SEATS[ride as RunnerRide].up : 0.1) }
  private place(dt: number) {
    const { legs: r, going: w, run, s } = this, { way } = run, { at, vel } = w, x = at.x, y = at.y, z = at.z; this.lift = dt ? damp(this.lift, this.lifts(), 16, dt) : this.lifts(); if (dt && r.mode !== AIR && r.y > this.wasY + 0.25) this.lift -= r.y - this.wasY /* he scrambles up there and is not simply there */; way.place(s - this.aft, r.x + this.by, r.y + this.lift + (run.o.style.water ? Math.sin(run.time * 2.1 + s * 0.2) * 0.05 : 0), at); if (dt > 0) { vel.set((at.x - x) / dt, (at.y - y) / dt, (at.z - z) / dt); if (vel.lengthSq() > 4900) vel.set(0, 0, 0) } else vel.set(0, 0, 0)
    const yaw = way.yaw(s), g = way.rise(s), aside = r.mode === WALL ? 0 : clamp(-(this.m.lanes ? r.k < 1 ? Math.sign((r.lane - (this.m.lanes - 1) / 2) * this.m.wide - r.from) * (1 - r.k) * 1.5 : 0 : r.u / this.m.aside) * 0.42, -0.5, 0.5); const was = w.yaw; w.yaw = wrapAngle(yaw + aside); if (dt > 0) w.turn = damp(w.turn, angleTo(was, w.yaw) / dt, 12, dt)
    // Out of the ground under him: ramps tilt him as the way does.
    let tilt = g; if (r.mode === RUN || r.mode === DUCK) { const n = run.field.look(s, s); for (let i = 0; i < n; i++) { const q = run.field.near[i]; if (q.kind === 'ramp' && r.x > q.x0 && r.x < q.x1 && r.y > 0.02) tilt += (q.y1 - q.y0) / (q.s1 - q.s0) } } w.up.set(-Math.sin(yaw) * tilt, 1, -Math.cos(yaw) * tilt).normalize()
    w.soars = this.aloft > 0; const rail = r.mode === RAIL ? (r.on?.of as RunnerThing | undefined)?.look : undefined; w.trails = !this.alive ? '' : rail ? rail === 'poleRail' ? 'dust' : 'sparks' : r.mode === DUCK && !this.ride && !run.o.wings && this.speed > 5 ? run.o.style.surface === 'snow' ? 'skate' : 'dust' : ''
    // Where and when he comes down, so that he stretches his feet for it.
    if (r.mode === AIR && this.aloft <= 0) { const { m } = this, h = r.y - Math.max(r.floor, -3), v = r.vy, t = v > 0 ? v / m.up : 0, top = h + (v > 0 ? v * v / (2 * m.up) : 0), down = v > 0 ? 0 : -v; w.due = Math.max(0.02, t + (-down + Math.sqrt(down * down + 2 * m.fall * Math.max(0, top))) / m.fall); w.brim = way.level(s + this.speed * w.due) + Math.max(0, r.floor) } else w.due = 0
    for (let to = Math.floor(Math.max(0, s) * 2), k = Math.min(to, Math.floor(Math.max(0, this.was) * 2) + 1); k <= to; k++) { const i = (k & 255) * 2; this.trace[i] = r.x; this.trace[i + 1] = Math.max(0, r.y) }
  }
  /** Lets go of the body. @internal */ leave() { this.going.on = false; this.drop(); delete this.who.data.runner }
}
/** Metres from somebody's feet to his middle. */ const middle = (e: Entity) => { const x = e as { height?: number; mid?: Vector3 }; return x.height !== undefined ? x.height / 2 : x.mid?.y ?? 0.9 }
/** What a thing is called in the calls of a piece. */ const SAID: Record<string, string> = { low: 'p.low', high: 'p.high', wall: 'p.wall', gap: 'p.gap', deck: 'p.deck', ramp: 'p.ramp', rail: 'p.rail', side: 'p.side' }
/** Metres over the way for whoever sails there. */ const ALOFT = 5.2
/** Something beside the way that wants to be hit. Whoever's shot or throw breaks it gets the points. */
function aims(run: RunnerGame, x: TargetSpot): { s: number; e: Entity } {
  const { g } = run, pos = run.way.place(x.s, x.x, 0, new Vector3()), e = x.o.model !== undefined ? figure(g, x.o.model as never, 'g.runner target', { hp: 1 }) : g.model(disc).put({ pos: [pos.x, pos.y, pos.z], hp: 1, body: 'static' }); if (x.o.model !== undefined) e.pos.copy(pos); e.yaw = run.way.yaw(x.s) + Math.PI; e.addTag('target'); e._snap()
  e.on('death', (i: { from?: Entity }) => { const w = run.all.find((q) => q.who === i?.from) ?? run.all[0]; w.praise('hit', x.o.points ?? 50); g.sfx('bell', { at: e, volume: 0.5, pitch: 1.4 }); g.fx('stars', e, { sfx: false }) }); return { s: x.s, e }
}
const disc = (m: Maker) => { m.paint('#7a5a3a', 'wood'); m.box(0.1, 1.3, 0.1, 0.015).at(0, 0.65, 0); for (const [r, c] of [[0.5, '#e0432f'], [0.36, '#f6efe0'], [0.21, '#e0432f'], [0.08, '#f6efe0']] as const) { m.paint(c, 'paint'); m.cylinder(r, 0.08 + (0.5 - r) * 0.1, { sides: 24 }).turn(Math.PI / 2, 0, 0).at(0, 1.4, 0) } }
/** What is read of whoever plays, or of the computer that runs on a title. */ interface Hands extends Wheel { readonly move: { x: number; y: number }; readonly pointer: { tap: boolean }; _own: boolean; pressed(name: string): boolean }
const UPS = ['jump', 'up', 'rise'], DOWNS = ['slide', 'crouch', 'roll', 'down', 'dive']

/** What g.runner gives: the run that is on. */
export class RunnerGame {
  /** Those who run, in the order in which they were given. */ readonly all: RunnerState[]
  /** Seconds since it began. */ time = 0; /** It is over for everybody. */ over = false
  /** @internal */ readonly field = new Field(); /** @internal */ readonly way: Way; /** @internal */ readonly layer: Layer; /** @internal What is not shown yet. */ readonly laid: Laid[] = []; /** @internal */ readonly count: number; /** Everybody waits, until it is false again. */ waits = false; /** @internal For whoever shows it. */ readonly rng: Rng
  /** What every metre and coin is worth: grows with the goals that were reached. */ times = 1
  /** @internal */ show?: Show; /** Whom each part of the screen shows: one of them, or all who share it. @internal */ readonly views: RunnerState[][]
  /** Coins and gifts that lie on the way, in the order in which one comes to them. @internal */ readonly prizes: Prize[] = []; /** The first of them that somebody may still get. @internal */ first = 0
  constructor(readonly g: Game, who: readonly Entity[], /** @internal */ readonly o: RunnerSetup) {
    const first = who[0]; this.count = who.length; this.rng = new Rng(`runner/${o.seed}/looks`); this.way = new Way({ ...o.bends }, first.pos, first.yaw); this.way.straight(-10, o.clear + 4); if (o.long) this.way.straight(o.long - 12, o.long + 60) /* so that one sees the finish from afar, and what stands behind it stands level */; this.way.grow(o.clear)
    const tall = who.map((e) => (e as { height?: number }).height ?? 1.78), most = Math.max(...tall), least = Math.min(...tall), to = (x: number) => Math.round(x * 20) / 20
    // What hangs does so low enough that the smallest of them has to slide, and high enough that the largest can; what is low can be jumped by the smallest.
    o.ground.under = to(Math.max(FEEL.low * most * 1.28, Math.min(1.12, least * 0.62))); o.ground.hop = to(Math.min(1.05, 0.62 * FEEL.rise * Math.sqrt(least / 1.78)))
    // He is over it for a part of his jump only, and the slower he is the fewer metres that makes.
    const v = o.speed[0], rise = FEEL.rise * Math.sqrt(least / 1.78); let thick = o.ground.hop; while (thick > 0.3 && thick > rise * (1 - (((thick + 0.47 + 0.17 * v) / v + 0.06) / FEEL.air[0]) ** 2) - 0.15) thick -= 0.05; o.ground.rolls = to(thick)
    this.layer = new Layer({ field: this.field, way: this.way, ground: o.ground, speed: (s) => this.speedAt(s), share: (s) => this.share(s), height: most, has: o.has, plans: o.plans, phrases: o.phrases, corners: o.corners, coins: o.options.coins !== false, gifts: o.options.gifts === false ? 0 : 13, seed: o.seed, clear: o.clear, long: o.long || Infinity })
    this.all = who.map((e, i) => new RunnerState(this, e, i)); const here = this.all.filter((w) => w.player?.local), people = here.filter((w) => !w.player!.bot); this.views = o.options.split && people.length > 1 ? people.slice(0, 4).map((w) => [w]) : [people.length ? people : [here[0] ?? this.all[0]]]
    this.grows(AHEAD); if (o.chaser) this.chaser = new Chaser(g, this, o.chaser)
  }
  /** Who comes after them. */ readonly chaser?: Chaser
  /** Lays out the way as far as that, by so many beats of its proof at most. */
  private grows(until: number, beats?: number) { const { layer } = this; layer.go(until, beats); for (const p of layer.missed.splice(0)) warn(`g.runner: the piece "${p.name}" never came: no piece of the way began between ${p.from} and ${p.to} m.`, `A piece begins where the one before it ends. Say at: ${Math.max(p.from, this.o.clear)} and it begins exactly there, or leave a hundred metres or more between from and to.`); for (const [name, x] of layer.thinned) if (x.tell) { x.tell = false; warn(`g.runner: nobody could get through the piece "${name}" from every lane, so ${SAID[x.kind] ?? x.kind} at ${x.at} m of it was left out.`, 'Give it more room: a second or so from thing to thing (9 m at the first speed), always one lane open, and nothing low right behind something high.') } for (const l of layer.fresh.splice(0)) { this.strews([...l.coins, ...l.gifts].sort((a, b) => a.s - b.s)); if (this.show) this.show.adds(l); else this.laid.push(l); for (const x of l.piece.targets) this.targets.push(aims(this, x)); this.whens.push(...l.piece.whens.sort((a, b) => a.s - b.s)) } }
  /** What can be hit beside the way. */ private readonly targets: { s: number; e: Entity }[] = []
  /** What happens when somebody gets there, in the order in which one does. @internal */ readonly whens: When[] = []
  /** More to pick up, in the order in which one comes to it. */
  private strews(list: Prize[]) { const { prizes } = this, out = prizes.length > this.first && list.length > 0 && list[0].s < prizes[prizes.length - 1].s; prizes.push(...list); if (out) prizes.push(...prizes.splice(this.first).sort((a, b) => a.s - b.s)) }
  /** Coins for somebody who sails above everything, from side to side. @internal */
  skyward(w: RunnerState, seconds: number) {
    const { m } = w, v = this.speedAt(w.s) * 1.5, to = w.s + (seconds - 0.7) * v, list: Prize[] = [], { rng } = this; if (this.o.options.coins === false) return; let lane = w.legs.lane, x = w.legs.x, turn = w.s + 1.6 * v; for (let s = w.s + 0.9 * v; s < to; s += v * 0.085) { if (s > turn) { turn = s + v * rng.range(0.7, 1.2); if (m.lanes) lane = clamp(lane + (lane === 0 ? 1 : lane === m.lanes - 1 ? -1 : rng.pick([-1, 1])), 0, m.lanes - 1); else x = rng.range(-0.8, 0.8) * m.edge } const at = m.lanes ? (lane - (m.lanes - 1) / 2) * m.wide : x, was = list[list.length - 1]?.x ?? at; list.push({ s, x: was + (at - was) * 0.4, y: ALOFT + w.height * 0.5, worth: 1 }) }
    this.strews(list); this.show?.strews(list)
  }
  /** @internal */ get ground() { return this.o.ground }
  /** How far the run has got towards its last speed at a place, 0 to 1. @internal */
  share(s: number) { const { o } = this; return o.long ? clamp(s / o.long) : 1 - Math.exp(-Math.max(0, s) / 900) }
  /** m/s at so many metres. */ speedAt(s: number) { const [a, b] = this.o.speed; return a + (b - a) * this.share(s) }
  /** How somebody is doing: run.of(hero).coins. Without a name the first of them. */
  of(who?: Entity): RunnerState { return this.all.find((w) => w.who === who) ?? this.all[0] }
  /** Metres of whoever is ahead. */ get metres() { let m = 0; for (const w of this.all) m = Math.max(m, w.metres); return m }
  get coins() { let n = 0; for (const w of this.all) n += w.coins; return n } get score() { let n = 0; for (const w of this.all) n = Math.max(n, w.score); return n }
  /** @internal Ahead of this place there is a corner to be turned now. */ corner(s: number) { const n = this.field.look(s, s + 1); for (let i = 0; i < n; i++) if (this.field.near[i].kind === 'corner') return true; return false }
  /** How high it is under somebody at a place. @internal */ floor(r: Legs, s: number, m: Manner) { const n = this.field.look(s - 1, s + 1); return Math.max(-60, floorAt(r, s, this.field.near, n, m)) }
  /** The next place from here on where for so many metres there is ground in every lane, and no corner. @internal */ firm(s: number, far: number) { for (let k = 0; k < 12; k++) { const n = this.field.look(s - 1.5, s + far); let to = s; for (let i = 0; i < n; i++) { const q = this.field.near[i]; if (q.kind === 'gap' || q.kind === 'corner') to = Math.max(to, q.s1 + 1.6) } if (to === s) return s; s = to } return s }
  /** Something in the way of somebody goes: he breaks it, or knocks it over. @internal */
  breaks(q: Solid, by: RunnerState, tips = false) { const t = q.of as RunnerThing | undefined; if (t) { for (const x of t.solids) x.off = true; t.hit = true } else q.off = true; this.show?.breaks(t, by, tips); by.who.emit('knock', t, by.who) }
  /** Nothing is left that could stop anybody between two places, nor of the pieces that lie there: what is left of a piece without its ramp nobody could pass. @internal */
  clears(from: number, to: number) { const n = this.field.look(from, to), pieces = new Set<RunnerPiece>(); for (let i = 0; i < n; i++) { const q = this.field.near[i]; if (q.kind !== 'corner') pieces.add((q.of as RunnerThing).piece!) } for (const p of pieces) for (const t of p.things) if (!t.hit && t.s + t.long > from) { for (const x of t.solids) x.off = true; t.hit = true; this.show?.clears(t) } }
  /** @internal */ hurt(w: RunnerState) { this.show?.hurt(w) }
  /** Somebody runs no more. @internal */ leaves(w: RunnerState) { this.left = w; this.show?.leaves(w) }
  /** Who was the last to run no more, and seconds since then. */ private left?: RunnerState; private since = 0
  /** @internal One step, before bodies move. */
  tick(dt: number) {
    this.time += dt; let front = 0, back = Infinity; const live = this.all.filter((w) => w.alive); for (const w of live.length ? live : this.all /* somebody may yet go on */) { front = Math.max(front, w.s); back = Math.min(back, w.s) }
    for (const w of this.all) { w.lag = this.o.together && live.length > 1 ? clamp((front - w.s - 1.5) * 0.035, 0, 0.45) : 0; w.tick(dt) }
    if (this.count > 1) this.parts(dt); this.chaser?.tick(dt); while (this.whens.length && this.whens[0].s < back) this.whens.shift(); while (this.targets.length && this.targets[0].s < back - 12) { const { e } = this.targets.shift()!; if (e.alive) e.remove() }
    const { prizes } = this; while (this.first < prizes.length && prizes[this.first].s < back - 2) this.first++; if (this.first > 200) { prizes.splice(0, this.first); this.first = 0 }
    this.grows(front + AHEAD, 5); this.field.forget(back - 30)
    // Once no person runs any more, nobody waits for the computers.
    const people = this.all.filter((w) => w.player && !w.player.bot), gone = !live.length || people.length > 0 && people.every((w) => !w.alive); if (!this.over && gone && (this.since += dt) >= 0 && this.o.ends(this, this.left ?? this.all[0], this.since)) this.over = true; if (!gone) this.since = 0
  }
  /** Nobody runs inside another. In one lane they go two and two, side by side, where the picture has them; where they steer to any place they push each other aside. */
  private parts(dt: number) {
    const { all } = this; if (!this.o.ground.m.lanes) { for (const a of all) for (const b of all) if (b.index > a.index && a.alive && b.alive && Math.abs(a.s - b.s) < Math.max(LONG, a.girth * 1.4) && Math.abs(a.legs.y - b.legs.y) < 1.3) this.bumps(a, b); return }
    for (const w of all) {
      const nth = this.nth(w); let mate: RunnerState | undefined, first = w.s; for (const o of all) if (o !== w && beside(w, o)) { first = Math.max(first, o.s); if (this.nth(o) === (nth ^ 1)) mate = o } const d = mate ? w.legs.x + w.by - mate.legs.x - mate.by || w.index - mate.index : 0
      w.by = damp(w.by, Math.sign(d) * 0.48, 9, dt); w.aft = damp(w.aft, nth > 1 ? Math.max(0, w.s - first + 1.35 * (nth >> 1)) : 0, 6, dt)
    }
  }
  /** How many of those in his lane are before him. */ private nth(w: RunnerState) { let n = 0; for (const o of this.all) if (o !== w && beside(w, o) && (o.s > w.s + 0.01 || o.s > w.s - 0.01 && o.index < w.index)) n++; return n }
  /** Two that want the same place: the one that is behind falls back a little, and until he has, both give way, unless something stands where one of them would have to go. */
  private bumps(a: RunnerState, b: RunnerState) {
    const { m } = a, wide = (a.girth + b.girth) / 2, d = b.legs.x - a.legs.x, over = wide - Math.abs(d); if (over <= 0) return; (a.s < b.s ? a : b).shy = 0.25; const side = d > 0 || d === 0 ? 1 : -1, can = (w: RunnerState, to: number) => { if (Math.abs(to) > m.edge) return false; const n = this.field.look(w.s - 1, w.s + w.speed * 0.9); for (let i = 0; i < n; i++) { const q = this.field.near[i], x = w.legs.x; if ((q.kind === 'wall' || q.kind === 'low' || q.kind === 'high' || q.kind === 'gap') && to > q.x0 - 0.5 && to < q.x1 + 0.5 && !(x > q.x0 - 0.5 && x < q.x1 + 0.5)) return false } return true }
    const l = can(a, a.legs.x - side * over), r = can(b, b.legs.x + side * over); if (!l && !r) return; const hard = (a.legs.u - b.legs.u) * side; a.pilot?.anew(); b.pilot?.anew()
    if (l) a.legs.x -= side * over * (r ? 0.5 : 1); if (r) b.legs.x += side * over * (l ? 0.5 : 1); if (hard <= 0) return; const u = (a.legs.u + b.legs.u) / 2; if (l) a.legs.u = u - side * hard * 0.35; if (r) b.legs.u = u + side * hard * 0.35; if (hard > 3) { a.who.emit('bump', b.who, hard); b.who.emit('bump', a.who, hard) }
  }
  /** Ends it and takes it all away: the way, what stands on it, whoever comes after them, the display. Whoever ran walks on his own feet again: put him where your game goes on. */
  stop() { this.over = true; for (const w of this.all) w.leave(); this.chaser?.stop(); for (const { e } of this.targets.splice(0)) if (e.alive) e.remove(); this.o.stops() }
}
/** Metres that are ready before anybody comes there. */ const AHEAD = 175
/** So near along the way two of them are beside each other. */ const LONG = 1.8, beside = (a: RunnerState, b: RunnerState) => a.alive && b.alive && Math.abs(a.s - b.s) < LONG && Math.abs(a.legs.x - b.legs.x) < 0.7 && Math.abs(a.legs.y - b.legs.y) < 1.3
