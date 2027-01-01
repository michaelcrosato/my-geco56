// The runner: the only place that eats a press and that starts, cuts and ends moves, by the law (law.ts). One for each body that walks:
// people, creatures, heroes of a game's own. A step: his wishes; presses, then the world, in the order of the law; the move goes on, through
// Mover once; what has come of it (landed, left the ground, met a wall); feet. When everybody has moved, the cue is written.
import type { Vector3 } from 'three'
import type { Entity, Hurt } from '../../core/entity'
import { fail, suggest, warn } from '../../core/errors'
import { angleTo, clamp } from '../../core/math'
import { STEP } from '../../core/time'
import type { Gate } from '../../physics/gates'
import type { Character } from '../character'
import { PRESSED, type Doing, type HandlingOptions, type Maker, type Nimble } from '../skills'
import { prompt } from './airs'
import { Body, entry, handsOf, type Entry, type Lane, type Lead, type Ways } from './body'
import { AT_ONCE, copy, show, type Note } from './cue'
import { ask, DRIVE, hurry, LAME, limpOf, onTreads, paceOf, pushFor, tuned } from './drive'
import type { Dash, Rules } from './halves'
import { ailOf, astray } from './ills'
import { seenOf } from './knobs'
import { ASKED, HELP, LAW, NAMES } from './law'
import { allMoves, moveNamed, movesToCome, stanceOf, type Act, type End, type HeroMove, type LimbName, type Side, type Stance, type V3 } from './move'
import { able, bodyOf, crosses, joins, sinks, type Sent } from './pairs'
import { dashed, PEOPLE, struck, thrown } from './people'
import './sets'
import { barAhead } from './sets/climb'
import { before, crate } from './sets/crates'
import { CARRIED, CRISP } from './sets/go'
import { LEAP } from './sets/low'
import { toyOf } from './sets/toys'
import { climbsTo } from './sets/two'
import { CROUCH_FIRST, PRESSES } from './wishes'
import { gains, PATIENT, round, Work, type Use } from './work'

/** What may begin, for each press and place, in the order in which it is asked. Made once for all who can do the same. */
interface Lists { on: Record<Act, Record<Stance, readonly Entry[]>>; by: Map<string, Entry> }
const made = new Map<string, Lists>(), PLACES: readonly Stance[] = ['ground', 'air', 'hold', 'water', 'down'], LIMBS: readonly LimbName[] = ['handL', 'handR', 'footL', 'footR']
/** Today's words for what is more than walking, jumping and falling: hero.skills.state, and the event that says so. */
const STATES: Partial<Record<Doing, true>> = { dash: true, wall: true, hang: true, pull: true, climb: true, rope: true, rail: true, zip: true, hook: true, swing: true, glide: true, pound: true, slide: true }
/** Moves that say it themselves when they begin, with more to it. */ const SAID = new Set(['jump', 'stomp', 'dash', 'fish'])
/** What he rests on while he makes no move. */
const RESTS = new Set(['go', 'crouch', 'fall', 'swim']), /** Face to face with somebody. */ FACED = new Set(['fives', 'fived', 'shakes', 'shaken', 'hugs', 'hugged'])
/** What leads to one another at a sprint: flights, what comes of them by itself, and what a press begins. */
const LEAPS = new Set(['jump', 'double', 'triple', 'long', 'spin_jump']), LINKS = new Set(['dash', 'slide', 'roll', 'dive', ...LEAPS]), LED = new Set([...LINKS, 'belly', 'roll_on', 'roll_out', 'land_roll', 'air_jump'])
/** The flight that begins when somebody else throws him up, and what on('jump') hears of moves that have another name there. */
const FLIGHTS: Record<string, string> = { air: 'air_jump', wall: 'wall_kick', slide: 'long', rail: 'leap_off', rope: 'leap_off', ladder: 'leap_off', stomp: 'stomp' }, HOW: Record<string, string> = { jump: 'ground', pound_jump: 'ground', air_jump: 'air' }
/** The sound of a jump goes up with each one of a chain. */ const CHIRP: Record<string, number> = { double: 1.26, triple: 1.5, sideflip: 1.34, backflip: 1.2, spin_jump: 1.2, pound_jump: 1.12, long: 0.9, roll_out: 1.12 }
const plain = (like: Doing, more: Partial<HeroMove> = {}): HeroMove => ({ of: 'go', say: '', like, look: {}, ...more }), DEAD = plain('dead', { on: 'down', look: { feet: 'free' } }), SEATED = plain('stand', { on: 'hold' }), GUARD = plain('stand', { look: { clip: 'block', part: 'arms' } })
/** With a board under his feet he jumps and falls standing on it. */ const RIDES_ON = plain('jump', { on: 'air', look: { stance: 'rides', side: 'foot', palm: 'loose', feet: 'free', about: 0 } })
/** Where it is too low to walk: on hands and knees, and on his belly. */ const FOURS = plain('crouch', { stride: 0.36, look: { stance: 'on_knees', palm: 'flat', feet: 'free' } }), BELLY = plain('crouch', { stride: 0.34, look: { clip: 'crawl', by: 'way', palm: 'flat', feet: 'free' } })
/** Jumps that a Walker makes by itself: always, and where today's numbers rule. */ const WET = new Set(['leap_out']), LEGS = new Set(['pound_jump', 'jump', 'air_jump'])
/** Of an order: there is no move left to make for it. */ const NONE = entry('', plain('stand'))
const ROLLS = entry('roll', CARRIED.roll), DASHES = entry('dash', CARRIED.dash), AFTER = 'only right after another move'
/** Runs into a wall at this share of his run: that ends a dive, and hurts. */ const HEAD_ON = 1.27
/** How hard a blow has to be to loosen a hand of his, to make him stagger, and to knock him down: shares of all his health. */ const SHAKE = 0.08, STAGGER = 0.45, DOWN = 0.85
/** The rope of a hook has him. */ const ROPED = new Set<string>(['hook', 'swing'])
/** With all of his body he only waits in these, for somebody who may never come. */ const QUITS = new Set(['cups', 'reaches_down', 'cower']); /** And these he only plays: they would be over by themselves, but not soon. */ const PLAYED = new Set(['dizzy', 'drunk', 'sick'])
/** From these he gets up, when that is asked for by name. */ const LYING = new Set(['asleep', 'downed'])
/** Has it no end of its own? */ const endless = (x: Entry) => x.ends[x.ends.length - 1] === Infinity
/** Moves made by name that a hand before his eyes can show. What he uses shows itself (kit/combat.ts). */ const GESTURES = new Set(['wave', 'beckon', 'point', 'give', 'fives', 'fived', 'shakes', 'shaken'])
/** He goes up to somebody first: if nothing comes of that he has not done it. */ const MEETS = new Set(['high_five', 'handshake', 'hug', 'pet', 'help_up', 'carry', 'shoulder', 'lead', 'leg_up', 'boost', 'throw', 'tackle', 'hand_up', 'take_hand'])
/** Moves that only lead to what was asked for: to which one, and whether it was done if they end without that. */ const WAITS: Record<string, readonly [next: string, done: boolean]> = { reaches_down: ['pulls_up', false], wakes: ['helps_up', true] }
interface Order { /** What he was asked for, and at which move of that he is. */ move: string; x: Entry; at?: Entity; done(ok: boolean): void; on: boolean; /** His half of it is over, and somebody is still in the air. */ waits?: Sent }
const UP = { x: 0, y: 1, z: 0 }

export class Runner implements Rules, Maker {
  readonly b: Body; private lists!: Lists; private readonly both: (Lists | undefined)[] = [undefined, undefined]; private version = -1
  spun = 0; private readonly born: number; private order?: Order; /** Why the last thing that he was asked for could not be, or was not finished. */ private refused?: { move: string; no: string }; private blow = 0; private kicked?: Entity; private readonly from = { x: 0, y: 0, z: 0 }; /** Where he was when the last step ended. */ private readonly at = { x: 0, y: 0, z: 0 }
  constructor(readonly c: Nimble, readonly ways: Ways = PEOPLE, private readonly handling: 'flow' | 'crisp' | HandlingOptions | undefined = (c as Character).opts?.handling) {
    this.born = c.g.clock.tick; const b = this.b = new Body(c, ways); b.becomes = (name) => { const x = this.find(name); if (x && 'legs' in x.m) { this.passes(x); this.puts(x) } else this.to(x) }; if (handling && typeof handling === 'object') b.hand = tuned(handling)
    c.skills.by = this; this.sort(); b.body.set(this.find('go')!); b.m.spares = (e, mass) => b.flows && !!c.skills.hands && mass >= EASY && crate(e); c.on('touch', (e: Entity) => { if (e) this.kicks(e) })
  }

  /** What is light flies off before whoever runs into it, for as long as he touches it: it never comes under his feet. */
  private kicks(e: Entity) {
    const { b } = this, { body, vel: v } = e; this.kicked = undefined; if (!b.flows || !b.m.strength || body?.kind !== 'dynamic' || body.rb.mass() > KICKS[0] || !b.e.g.physics.isTouching(b.e, e)) return; this.kicked = e
    const x = e.pos.x - b.pos.x, z = e.pos.z - b.pos.z, d = Math.hypot(x, z) || 1, s = KICKS[1] * (b.vel.x * x + b.vel.z * z) / d, more = s - (v.x * x + v.z * z) / d; if (s < 2 || more <= 0) return
    v.x += x / d * more; v.z += z / d * more; v.y = Math.max(v.y, 0.1 * s)
  }

  // ---- which moves he has ----
  /** By which numbers he goes on this step, and what is switched on. */
  private sort() {
    const { b, c, handling } = this, S = c.skills, p = c.player; if (this.version !== S.version) { this.version = S.version; this.both[0] = this.both[1] = undefined }
    b.steered = !!p && c.steers !== false && c.alive; b.flows = handling ? handling !== 'crisp' : b.steered && !p!.bot && p!.input.view === 'third' && !c.strafe && !b.plane
    b.m.skims = b.flows; const lists = this.both[b.flows ? 1 : 0] ??= this.make(b.flows); if (lists === this.lists) return; this.lists = lists; const l = b.body; if (RESTS.has(l.name)) l.x = this.find(l.name)!
  }
  private make(flows: boolean): Lists {
    const S = this.c.skills, names = [...new Set([...S.own, ...NAMES, ...allMoves().keys()])], moves = new Map<string, HeroMove>()
    for (const n of names) { const m = !flows && n in CRISP ? CRISP[n] : moveNamed(n); if (m) moves.set(n, m) }
    // Whoever has no tricks still leaps out of a slide.
    const long = moves.get('long'); if (!flows || !long || !S.tells('long', long.of)) moves.set('long', LEAP)
    const key = JSON.stringify([flows, !!this.ways.jump, S.own, [...moves].map(([n, m]) => [n, m.of, S.tells(n, m.of, flows)])]), known = made.get(key); if (known) return known
    const by = new Map([...moves].map(([n, m]) => [n, entry(n, m, S.tells(n, m.of, flows))])), on = {} as Lists['on']
    // Whoever slides down walls takes hold of the edges he passes there, and gets off them again.
    const legs = !!this.ways.jump, has = (x: Entry, act: Act) => legs && (WET.has(x.name) || !flows && LEGS.has(x.name)) ? false : S.tells(x.name, x.m.of, flows) || act !== 'world' && x.m.of === 'ledge' && S.wall
    for (const act of Object.keys(LAW) as Act[]) { on[act] = {} as any; for (const s of PLACES) on[act][s] = [...S.own, ...(LAW[act][s] ?? []).filter((n) => !S.own.includes(n))].map((n) => by.get(n)!).filter((x) => x && has(x, act) && [x.m.starts?.[act]].flat().includes(s)) }
    const lists = { on, by }; made.set(key, lists); return lists
  }
  private find(name: string) { return this.lists.by.get(name) }

  // ---- one step ----
  step() {
    const { b, c } = this, m = b.m, S = c.skills, now = c.g.clock.tick; if (c.parent) { if (S.state) this.to(undefined, true); if (b.busy) this.puts(); return }
    if ((c as any)._route && c.alive) { m.grounded = true; m.air = 0; this.clocks(); return }
    m.strength = b.work?.past ? 0 : 90; if (c._ice && m.grounded) { c.vel.set(0, 0, 0); if (c.rooted > 0) c.rooted -= STEP; return }
    if (this.kicked) this.kicks(this.kicked)
    // Whoever was put somewhere else holds on to nothing there, and may take hold of what is; and a move that takes him from one place to another, over a fence say, is over. However deep he fell before, he does not land from it. Who is carried stays on whoever carries him, wherever that one is put or goes through an opening.
    if (!b.rider && Math.abs(c.pos.x - this.at.x) + Math.abs(c.pos.y - this.at.y) + Math.abs(c.pos.z - this.at.z) > Math.max(2, c.height)) { if (b.on === 'hold' || b.flows && !b.carried && S.state !== 'glide') this.to(undefined, true); b.lead = undefined; if (!this.gone) b.toy?.leaves(this.at); if (b.work) { b.work.called = true; this.puts() } if (b.flows) { b.again = 0; b.fell = Math.min(0, c.vel.y) } } this.gone = false
    this.sort(); const { yaw } = c; b.moved = false; b.locked = c.rooted > 0 || b.flows && !!this.ways.held?.(b); this.wishes(); this.blows(); this.orders(); if (b.sent) this.flown(b.sent); const sent = this.order?.waits; if (sent?.up !== undefined) this.finish(sent.up, undefined, sent.no)
    // A rope comes before everything else: it hears its buttons, and does what it does while it has not got hold of him.
    const { tow } = S; if (tow && c.alive && !S.floats) { if (b.steered && tow.read(c.player!)) b.pad.eat('crouch'); if (!ROPED.has(S.state)) tow.step(STEP) }
    const air = !m.grounded && (m.air > 0.1 || m.free > 0), held = !b.locked || S.state !== ''
    // Whom nobody plays does not walk on by himself when a move that has led him somewhere needs him there no more.
    if (b.lead) this.leads(b.lead); else if (this.led && !b.steered) c.wish.set(0, 0, 0); this.led = !!b.lead
    if (b.steered || b.pad.told) {
      const free = !S.state, wet = this.ways.afloat(b), began = this.presses(held, free && b.steered && (held || S.floats && !(c.rooted > 9) /* a ball leaps whatever happens to it, unless it is held, as in the countdown of a match */) && (!b.flows || S.floats || wet)); if (held && !wet && b.steered && (S.state ? S.state === 'glide' : free)) this.lets(air)
      if (b.steered) this.ways.acts?.(b, !free || began || S.state !== '')
    }
    if (!c.alive) c.wish.set(0, 0, 0); if (c.rooted > 0 && this.ways === PEOPLE) c.rooted -= STEP
    const { late } = this; if (late) { const gone = !late.at.alive || !!b.load || late.at.place.distanceToSquared(c.pos) > 9, over = now > late.until; if (gone || over || this.reaches(late.x, late.at, late.o)) this.late = undefined; if (over && !gone) late.o.run!() /* his hands find no way to do it, helping up somebody who stands: what the game wants happens all the same */ }
    const over = b.body.tick(STEP); this.settle(now); this.live(over); this.hands(); this.clocks(); this.feet(); copy(this.at, c.pos); const turn = angleTo(yaw, c.yaw); if (b.flows && Math.abs(turn) > AT_ONCE) this.spun += turn
  }
  private led = false
  private wishes() {
    const { b, c } = this, p = b.pad, w = b.flows && b.steered && b.m.grounded ? b.around.water() : null; b.sunk = w ? w.top - c.pos.y : b.flows && b.m.grounded && b.m.grip > 1.2 ? 0.07 * c.height : 0; if (b.sunk > 0.2 * b.h) this.ways.streams?.(b); b.ail = ailOf(b); if (!b.steered) { b.sprints = !!c.sprinting; p.read(); this.strays(); ask(b); return }
    const i = c.player!.input; if (c.strafe) c.yaw = i.yaw; p.read(i); this.strays(); if (c.crouching !== undefined) { const down = c.g.inputs.index.has('crouch') && i.down('crouch'); b.spent &&= down; c.crouching = down && !b.spent }
    b.runs = p.push > 0.55; b.sprints = p.sprint > 0 && p.push > DRIVE.sprint[0] && !c.crouching; if (c.sprinting !== undefined) c.sprinting = b.sprints; ask(b)
  }
  /** Whose head swims does not go where he wants to. */
  private strays() { const { b } = this, a = b.ail ? astray(b) : 0, w = this.c.wish; if (!a || w.x * w.x + w.z * w.z < 0.01) return; const s = Math.sin(a), c = Math.cos(a), { x } = w; w.x = x * c + w.z * s; w.z = w.z * c - x * s; b.pad.aim() }
  /** How far the ground goes that way, a hand's breadth less, if it ends before that and is deep there. */
  private edge(x: number, z: number, far: number): number | undefined {
    const { b } = this, { pos: p, g } = b.e, floor = (k: number) => b.around.floor(p.x + x * k, p.y, p.z + z * k) !== undefined; if (floor(far)) return
    const X = p.x + x * far, Z = p.z + z * far; if (!(g.water?.depth(X, Z) > 0.5 * b.h) && b.around.cast(X, p.y + 0.55, Z, 0, -1, 0, 0.55 + 1.3 * b.h, true)) return
    let on = 0, off = far; for (let i = 0; i < 6; i++) { const k = (on + off) / 2; if (floor(k)) on = k; else off = k } return Math.max(0, on - 0.1)
  }
  /** The last steps to a thing he goes by himself, until the stick is pushed, or pushed another way than it was as he pressed. Before his hand is there that has to last a moment: he has only just asked for it. */
  private leads(L: Lead) {
    const { b, c } = this, W = b.flows && b.work?.spot ? b.work : undefined; let went = 0; if (L.on) { const p = L.on.place, q = L.was ??= { x: p.x, y: p.y, z: p.z }; L.x += p.x - q.x; L.z += p.z - q.z; went = Math.hypot(p.x - q.x, p.z - q.z) / STEP; copy(q, p) } const x = L.x - c.pos.x, z = L.z - c.pos.z, d = Math.hypot(x, z)
    const { push, way } = b.pad, other = b.steered && push > 0.15 && !(L.way ? way.x * L.way.x + way.z * L.way.z > 0.7 : L.sure && way.x * x + way.z * z > -0.2 * d); L.other = other ? (L.other ?? 0) + STEP : 0
    const off = other && (!W || W.over || L.other > PATIENT); if (off || (L.t -= STEP) <= 0 || b.on !== 'ground' || c.rooted > 0) { b.lead = undefined; if (off && W) W.called = true; if (!b.steered) c.wish.set(0, 0, 0); return }
    if (L.along) {
      const { vel: v } = L.along, X = v.x + 5 * x, Z = v.z + 5 * z, s = Math.hypot(X, Z), k = s < 0.15 ? 0 : pushFor(s, c.speed, c.walkSpeed) / s; c.wish.set(X * k, 0, Z * k); b.pad.aim(); b.runs = true; b.sprints = s > 1.05 * c.speed; ask(b); return
    }
    // Nobody is led over an edge, into deep water or down a height: he goes as far as the ground does, whatever moves on beyond it.
    if (W && !L.way && !L.ends && d > 0.05) { const far = this.edge(x / d, z / d, Math.min(d, 0.3 + 0.14 * b.speed)); if (far !== undefined) { L.ends = true; L.on = undefined; L.x = c.pos.x + x / d * far; L.z = c.pos.z + z / d * far; return this.leads(L) } }
    // Enough to the side to have it at arm's length: from here his own way will do, and whoever only walks goes that in haste too.
    if (L.bends && L.way) {
      const by = x * L.way.z - z * L.way.x, on = x * L.way.x + z * L.way.z
      if (by * L.bends < 0.03 || on < 0.1) { if (on < 0.1 || b.speed > 0.75 * c.speed) { b.lead = undefined; return } L.bends = undefined; L.x = c.pos.x + L.way.x * on; L.z = c.pos.z + L.way.z * on; return this.leads(L) }
    }
    // What he should lift still rolls on before him: he stays behind it until it lies still.
    const there = (d < (b.flows && b.m.wall ? 0.12 /* the post stands a hand's breadth into his place */ : 0.03) || d < b.speed * STEP && !(W?.past && b.speed > 0.8) && !(L.back && b.speed > 1.5)) && !(W?.past && went > 0.3)
    if (there || b.flows && !L.bends && !gains(b, L, x, z, d, went > 0.06)) {
      // Who pulls something open waits there until it is out of his way, though the stick says on.
      if (W?.pulling && L.way) { c.vel.x = c.vel.z = 0; c.wish.set(0, 0, 0); b.pad.aim(); ask(b); return }
      b.lead = undefined
      if (!b.work?.onWall && !L.way) c.yaw = L.yaw
      if (L.stops && b.speed < 2.6) c.vel.x = c.vel.z = 0; if (W?.how === 'lift') W.legs = 0 // he bends down now, wherever the stick points
      if (!b.steered) c.wish.set(0, 0, 0)
      return
    }
    // Brake in the space that is left. A pull towards him may need a
    // quicker step back, still subject to the same stick and stop checks.
    const v = b.work?.backing
      ? Math.min(4.4, Math.sqrt(32 * d), b.work.backing.retreat)
      : L.way && !L.stops ? Math.max(b.speed, 0.7 * c.speed) /* he makes haste */
      : W ? Math.min(Math.max(3.2 + 1.8 * clamp(d - 0.4, 0, 1.4), b.speed), (W.onWall ? 0.76 : 0.5) + Math.sqrt((W.onWall ? 15 : 26) * d))
      : Math.min(Math.max(1.9 + 1.4 * clamp(d - 0.6), b.speed), (b.work?.onWall ? 0.76 : 0.4) + Math.sqrt(9 * d))
    const k = pushFor(v, c.speed, c.walkSpeed) / Math.max(d, 1e-3), by = b.flows && !L.bends ? round(b, L, x, z, d) : undefined
    if (by) c.wish.set(by.x * k * d, 0, by.z * k * d); else c.wish.set(x * k, 0, z * k)
    b.pad.aim(); b.runs = true; if (W && v < c.speed) { b.pad.sprint = 0; b.sprints = false } ask(b)
  }
  /** What a blow does to his moves: a light one is only seen, a hard one makes him stagger or knocks him down. */
  private blows() {
    const w = this.blow, l = this.b.body; this.blow = 0; const holds = this.b.flows && this.b.on === 'hold'; if (!(w > STAGGER) || !holds && w <= DOWN && this.b.off > 0.05 /* in the air there is nothing to stagger on */) { if (w > SHAKE) this.b.hitAt = this.c.g.time; return } if (this.b.busy && this.open(this.b.job, 'hit')) this.puts(undefined, true); const x = this.find(holds ? 'let_go' : w > DOWN ? 'knockdown' : 'stagger'); if (!x || !holds && !this.c.skills.tells(x.name, x.m.of) || l.x.m.cut?.hit !== undefined && !this.open(l, 'hit')) return
    copy(this.b.from, this.from); this.to(x, true)
  }
  /** hero.do: a move that is asked for by name begins with the next step, as if every button were pressed just now. */
  private orders() {
    // The same work once more, on another thing: what he found the last time is over, and so is the move he is still in, but not this order.
    const o = this.order; if (!o || o.on) return; const { b } = this; b.target = o.at; b.found = undefined; b.undone = false; b.pad.willing = true; const no = this.against(o.x), waits = !!no && this.c.g.clock.tick - this.born < 30 /* asked as he comes into the world: he finds his feet first, and so does the other one */; if (!no) { if ('legs' in o.x.m && b.busy && b.job.x === o.x) { const { found } = b; this.puts(undefined, true); b.found = found } o.on = true; this.begins(o.x); if (this.order === o && 'legs' in o.x.m && endless(o.x)) this.finish(true) /* nobody waits for the end of a dance */ } b.pad.willing = false; b.found = undefined /* the next press of [use] is about something else */; if (waits) return; this.refused = no ? { move: o.move, no } : undefined; if (no) this.finish(false)
  }
  private finish(ok: boolean, by?: Entry, no?: string) {
    const o = this.order; this.order = this.b.target = undefined; if (!o) return; if (!ok && o.on) this.refused = { move: o.move, no: no ? no : by && !RESTS.has(by.name) && by !== o.x ? `it began, and '${by.name}' came in between` : o.x.m.beats && 'come' in o.x.m.beats ? 'he set out for it and did not get there' : 'it began, and he did not get to the end of it' }
    if (this.c.g._alone) return /* this step is only foreseen: he is answered when the world comes to it */; this.c.g.clock.woke = true; o.done(ok)
  }
  /** Whoever looks through his own eyes sees a hand do it. */
  private gesture(name: string) { const { b, c } = this; if (b.steered && c.player!.input.view === 'first' && GESTURES.has(name)) (c as unknown as { reach?(at: Entity | Vector3, how?: string): void }).reach?.(b.pair?.other(b).e ?? b.target ?? c, seenOf(name)) }
  /** One thing that his hands were asked for leads to the next: that one was meant. If it has no end of its own, he has done it as soon as he is at it. */
  private passes(x: Entry) { const o = this.order; if (!o?.on || o.x !== this.b.job.x) return; if (endless(x)) this.finish(true); else o.x = x }
  /** A friend has thrown him up. Whether he has got over the edge is known when he stands again: up there or behind it, or before that wall as he was. */
  private flown(S: Sent) {
    const { b } = this, { pos: p, m: M, on } = b, { face: F } = S, lost = !this.c.alive || on === 'water' || (S.t += STEP) > 6; if (!lost && !(M.grounded && on === 'ground' && S.t > 0.1)) return
    b.sent = undefined; S.up = !lost && (!F || (p.x - F.x) * F.ox + (p.z - F.z) * F.oz < 0 || p.y - S.from > 0.8 * (S.top ?? Infinity) /* on its very edge */); if (!S.up) S.no = S.top === undefined ? 'he came down again, and there was no edge that he could get hold of' : S.top === Infinity ? `the wall is higher than ${this.climbs(S.by).toFixed(1)} m, which is as high as he gets with that help` : `he came down again: the edge is ${S.top.toFixed(1)} m high`
  }
  /** The move that was asked for is over: did it run to its end? Whoever has gone up to somebody and now makes a move with him that has an end is done with that one. */
  private done(x: Entry, ok: boolean, next?: Entry) {
    const o = this.order, l = this.b.body; if (!o?.on || o.x !== x) return; ok &&= !this.b.undone; const waits = WAITS[x.name]
    // The one is in the air now, the other one looks after him: whether that was a leg up is still to come.
    if (x.name === 'climbs' || x.name === 'boosts') { o.waits = ok ? x.name === 'climbs' ? this.b.sent : this.b.threw : undefined; if (o.waits) o.x = NONE; else this.finish(false, next ?? l.x); return }
    if (waits) { if (next?.name === waits[0]) o.x = next; else this.finish(ok && waits[1], next ?? l.x); return }
    if (ok && 'legs' in x.m && !l.t && (isFinite(l.seconds) || l.name in WAITS) && !RESTS.has(l.name)) o.x = l.x; else this.finish(ok && !(MEETS.has(x.name) && (RESTS.has(l.name) || l.t)), next ?? l.x)
  }
  /** With the whole body, or with the hands while the legs go on. */
  private begins(x: Entry) { if ('legs' in x.m) this.puts(x); else this.to(x, true) }

  /** Each press that waits, in the order of the law: the first move that is switched on, has its hands and gives no reason against it begins, and eats it. held: nothing keeps him from it; legs: those that jump by themselves may. */
  private presses(held: boolean, legs: boolean) {
    const { b } = this, p = b.pad, S = this.c.skills; let began = false
    for (const act of b.flows || S.state ? PRESSES : CROUCH_FIRST) {
      let taken = false
      if (!S.floats && p.waits(act)) {
        if (held && this.open(b.body, act)) { for (const x of this.lists.on[act][b.on]) if (!this.against(x)) { p.eat(act); this.begins(x); began = !('legs' in x.m) && !RESTS.has(x.name); taken = true; break } if (!taken) p.spare(act) } else p.shuts(act)
      }
      if (act === 'jump' && legs && !taken) this.ways.jump?.(b) // a walker by itself
      // Crouch and jump pressed together are one wish: no crash follows.
      if (began) { if (act === 'jump') p.eat('crouch'); break }
    }
    // By today's numbers a press counts for a step longer at a wall than anywhere else.
    if (!began && held && !b.flows && b.on === 'air' && p.waits('jump', HELP.wall[0] + STEP) && this.open(b.body, 'jump')) for (const x of this.lists.on.jump.air) if (x.name === 'wall_kick' && !this.against(x)) { p.eat('jump'); this.to(x, true); began = true }
    return began
  }
  /** Lets go of the jump early: it ends lower. Pressed anew in the air and held it opens the cloth, as soon as he falls; let go, that is folded. */
  private lets(air: boolean) {
    const { b, c } = this, p = b.pad, x = b.body.x.name, fresh = !b.body.t; if (x === 'glide') { if (!p.down('jump')) this.to(undefined); return } if (air && p.since('jump') < 1.5 * STEP && !(fresh && x === 'wall_kick')) b.armed = true
    // Whoever has held it since he left the ground sails as well, if the fall is a long one.
    if (b.flows && !b.armed && x !== 'dive' && c.vel.y < -10 && p.down('jump') && b.around.deep() > 3.5) b.armed = true
    if (b.rising && !p.down('jump') && !(fresh && (x === 'wall_kick' || x === 'long'))) { b.rising = false; c.vel.y = Math.min(c.vel.y, b.m.rise(c.jumpHeight) * DRIVE.tap) }
  }
  /** May this press, the world, the stick or a blow cut in now? From the moment that says so; else as soon as the move is open: a flight at once, others at their end. */
  private open(l: Lane, who: Act | 'stick' | 'hit') { const m = l.x.m, from = m.cut?.[who]; return from !== undefined ? from !== false && l.past(from) : m.open !== undefined ? l.past(m.open) : RESTS.has(l.name) || stanceOf(m) === 'air' }
  /** What is against a move now; nothing: it may begin. */
  private against(x: Entry): string | undefined {
    const { b } = this, m = x.m, need = handsOf(m); if (!this.c.alive) return 'he is dead'
    // What his hands do in passing they leave at once for something else; what they carry they do not.
    const full = (b.busy && !this.open(b.job, 'world') ? handsOf(b.job.x.m) : 0) + (b.load?.limbs.length ?? 0); let no: string | void = need > 2 - full - ('legs' in m ? handsOf(b.body.x.m) : 0) ? 'his hands are full' : undefined
    if (!no && m.after && !b.pad.willing) { no = AFTER; for (const k in m.after) if (b.body.name === k ? b.body.t <= m.after[k][0] : b.since(k) <= m.after[k][1]) no = undefined }
    if (!no) { b.asking = x; no = m.when?.(b); b.asking = undefined } return no || undefined
  }

  /** Time goes on in what is left of his last moves, he makes himself small or stands up, and the world is asked. */
  private settle(now: number) {
    const { b, c } = this, S = c.skills, m = b.m; b.still = b.again; b.cool -= STEP; b.again -= STEP; b.lock -= STEP; if ((b.linked -= STEP) <= 0) b.linked = b.links = 0; b.dry -= STEP; if (S.plane !== m.plane) m.plane = S.plane
    const wet = this.ways.afloat(b); if (!c.alive || wet || S.floats) { if (S.state) this.to(undefined, true); b.stand(); b.touched = now; if (wet && b.flows && !S.floats && c.alive) this.world(); return }
    if (m.grounded) { b.dashes = S.dashes; b.sailed = b.trod = b.toil = 0; b.armed = false; b.same.set(0, 0, 0); b.ran.set(0, 0, 0); b.touched = now }
    if (S.state && S.state !== 'dash' && S.state !== 'pull' && c.rooted > 0.3 && c.player) this.to(undefined, true)
    if (!S.state) {
      const low = c.crouching; if (b.flows) { if (b.body.x.m.tall === undefined) this.bends() } else if (low) { if (!b.duck(0.52)) c.crouching = false } else if (b.small && b.duck(1)) c.crouching = true; if (c.crouching !== low) ask(b); if (b.body.name === (c.crouching ? 'go' : 'crouch')) this.to(undefined)
      // Just after a leap the way he goes counts more than the stick.
      if (!m.grounded && b.lock > 0 && c.player) { const f = clamp(1 - b.lock / 0.27) ** 5, k = (1 - f) / Math.max(c.speed, 0.1), w = c.wish; w.multiplyScalar(f); w.x += c.vel.x * k; w.z += c.vel.z * k; if (b.flows) b.pad.aim() }
    }
    this.world()
  }
  /** As low as the roof and the button want him. He ducks by himself and goes on at full pace; down on his hands and knees or his belly only if crouch is held, or if he is in there already. */
  private bends() {
    const { b, c } = this, R = HELP.roof, duck = R[1], knees = R[2], belly = R[3], held = !!c.crouching, people = this.ways === PEOPLE, down = held || b.small && b.m.s.height < b.full * (duck - 0.02), asks = people && b.m.grounded && (held || b.small || b.pad.push > 0.1 || b.speed > 0.1), roof = asks ? b.around.roof() : Infinity, room = roof / b.h - 0.02
    let to = room >= 1 ? 1 : room >= duck ? room : room >= knees ? knees : room >= belly ? belly : 1; if (to < (!down ? duck : c.skills.low ? belly : 0.52)) to = 1; b.roof = to < 1 ? roof : Infinity; if (held) to = Math.min(to, 0.52)
    b.fit(to); const is = b.m.s.height / b.full; b.crawl = b.m.grounded && is < 0.5 ? (is < knees - 0.01 ? 0.9 : 1.1) * c.speed / 5.5 : Infinity; if (people) c.crouching = held || is < duck - 0.02
  }
  /** Nobody pressed anything: does the world begin a move? */
  private world() {
    const { b } = this, l = b.body, on = b.on; if (!this.open(l, 'world')) return
    for (const x of this.lists.on.world[on]) { if (RESTS.has(x.name)) break; if (x !== l.x && !this.against(x)) { this.to(x, true); return } }
    if (on === 'air' && b.armed && b.pad.down('jump')) { const x = this.find('glide'); if (x && this.c.skills.glide && x !== l.x && !this.against(x)) { this.to(x, true); if (b.flows) b.pad.eat('jump') } }
  }

  /** The move goes on. One that is over before it has moved him hands the step to the next: nothing is lost where moves meet. */
  private live(over: boolean) {
    const { b, c } = this, l = b.body, S = c.skills, held = S.state; b.hard = 0; b.carried = false; if (!held) S.t += STEP; else b.crawl = b.roof = Infinity
    for (let i = 0; i < 5 && !b.moved; i++) {
      if (!l.t) over = l.tick(STEP); if (S.state) S.t = l.t; const m = l.x.m, safe = m.safe; if (safe && l.t >= safe[0] && l.t < safe[1]) b.safe(1.5 * STEP)
      const next = m.step ? m.step(b, STEP) : this.usual(m); if (next !== undefined) { this.to(next && !RESTS.has(next) ? this.find(next) : undefined); continue }
      if (!b.moved) this.usual(m); this.facts(over); break
    }
    // Whoever hung, climbed or sailed falls from there anew, and no dash carries him on.
    if (!b.carried) { c.burst = undefined; b.fell = 0; b.off = b.m.grounded ? 0 : 1 } else if (held && !S.state && b.m.grounded) b.jolt('rise', 0.4)
  }
  /** How a move goes on that does not say it. */
  private usual(m: HeroMove) { const { b } = this; switch (stanceOf(m)) { case 'air': b.fly(m.air ?? 1); break; case 'hold': b.stay(b.pos); break; case 'down': b.glide(12); break; default: b.go() } }
  /** What has come of the step, and what follows from it. */
  private facts(over: boolean) {
    const { b, c } = this, l = b.body, m = l.x.m, T = m.then, on = stanceOf(m), M = b.m; let why: End | undefined
    if ((on === 'water') !== (this.ways.afloat(b) || (on === 'air' || on === 'down') && b.flows && !!this.ways.douses?.(b))) why = 'water'; else if (on === 'hold' && T?.gone && gone(b)) why = 'gone'
    else if (on === 'air' && M.grounded && (T?.land || !c.skills.state)) why = 'land'; else if ((on === 'ground' || on === 'down') && T?.left && !M.grounded && M.air > 0.05) why = 'left'
    else if (T?.wall && (b.met > HEAD_ON * c.speed || on === 'air' && this.headlong(T.wall)) && this.find(T.wall)) why = 'wall'; else if (over) why = 'time'
    else if (on === 'ground' && (m.open !== undefined || m.cut?.stick !== undefined) && b.pad.push > 0.3 && this.open(l, 'stick')) why = 'time'
    if (!why) return; const next = T?.[why], x = next && !RESTS.has(next) ? this.find(next) : undefined; this.to(x && c.skills.tells(x.name, x.m.of, b.flows) ? x : undefined)
  }
  /** Is there a wall on the next metre of a flight at full tilt, and a move that knows what to do there? Whoever flies head first has it in his face before his middle is anywhere near it. */
  private headlong(next: string): boolean {
    const { b, c } = this, x = this.find(next), v = c.vel, most = HEAD_ON * c.speed; if (!x || b.speed < most || !c.skills.tells(next, x.m.of)) return false
    const w = b.around.ahead(0.02); return !!w && w.gap < b.r + 0.45 + b.speed * STEP && w.top > 0.8 * b.h && -(v.x * w.out.x + v.z * w.out.z) > most
  }
  /** Ends what he does and begins this: his speed, his height and how tall he is are as the move says. Without a move he rests: on his feet, in the air, in the water. cut: something else came in between. bare: he is in that move already, somebody else has brought him there. */
  private to(x: Entry | undefined, cut = false, bare = false) {
    const { b, c } = this, l = b.body, was = l.x, side = l.side, M = b.m; x ??= this.find(this.ways.afloat(b) ? 'swim' : !M.grounded ? 'fall' : c.crouching ? 'crouch' : 'go')!; if (x === was && RESTS.has(x.name)) return
    const S = c.skills, m = x.m, word = STATES[m.like] ? m.like : '', kept = b.kept; b.now = l; b.clung = S.state; S.state = word
    // Whoever hears of an end or a beginning may send him somewhere else at once, a trampoline as he crashes on it: then this one is off.
    if (this.ending !== was) { this.ending = was; was.m.end?.(b); this.ending = undefined; if (l.x !== was) return } b.noted(was.name, true); this.done(was, !cut, x)
    for (const k of LIMBS) if (!b.works(k)) { kept[k] = b.holds[k]; b.holds[k] = null } l.set(x); l.take = b.turnOf(x); b.noted(x.name, false); this.gesture(x.name); b.pad.begun(); S.rate = b.due = 0; if (word || b.clung) S.t = 0; l.side = b.phase < 0.5 ? 0 : 1
    if (word) { M.carry.set(0, 0, 0); this.ways.seized?.(b); if (word !== 'pull' && word !== 'hook' /* that tells what it has caught */) c.emit(word, word === 'glide' ? true : undefined); if (l.x !== x) return }
    if (!bare) {
      if (m.tall !== undefined) b.duck(m.tall); else if (was.m.tall !== undefined && !(b.flows && c.crouching)) b.duck(1) // with crouch held he stays down
      if (m.keep !== undefined || m.gain !== undefined || m.least !== undefined) this.bank(m)
      b.how = HOW[x.name] ?? x.name; if (m.rise) { b.leap(m.rise); this.ways.leapt?.(b) } b.whole = b.flows && !!m.rise && !m.tap; m.begin?.(b); if (l.x !== x) return; if (m.tap) b.rising = true; if (b.flows) this.links(was, x)
      if (m.air !== undefined && M.grounded && c.vel.y > 0.5) { M.grounded = false; M.free = 0.12; b.off = 1 }
      if (isFinite(l.seconds)) S.span = l.seconds
      // The thumb can be straight again by take-off. Keep the spin already in progress.
      if (was.name === 'whirl' && x.name === 'spin_jump') l.side = side
      // There is no footfall between two jumps in mid-air to advance the stride.
      else if (was.name === 'air_jump' && x.name === 'air_jump' && m.look.stance === 'air_step') l.side = side ? 0 : 1
      else l.side = this.side(m)
      if (stanceOf(m) !== 'hold') b.grip = undefined
    } l.way = b.course
    for (const k of LIMBS) kept[k] = null
    if (x.name !== word && !SAID.has(x.name) && this.heard(x.name)) c.emit(x.name); if (l.x === x && this.heard('move')) c.emit('move', x.name, was.name)
  }
  private ending?: Entry
  /** On the ground one thing leads to another: a slide as a dash ends, a leap out of a slide. Whoever does it in time and never the same twice keeps his speed for a while, and a little more each time. */
  private links(was: Entry, x: Entry) {
    const { b } = this, { last } = b, now = b.e.g.clock.tick, [wait, long, , more] = b.hand.links; if (!RESTS.has(was.name)) { last.name = was.name; last.at = now }
    if (!LINKS.has(x.name) || !LED.has(last.name) || x.name === last.name || (now - last.at) * STEP > wait || b.speed < b.run || !(b.pad.sprint > 0) || x.m.rise && LEAPS.has(last.name) /* that one is for whoever leaps again as he lands */) return
    b.linked = long; b.links = b.prompt = Math.max(b.links, (now - b.down) * STEP < long ? b.prompt : 0) + 1; const v = b.vel, s = Math.min(Math.max(b.speed, b.sprint) + more * b.sprint, Math.max(b.speed, DRIVE.cap[0] * b.sprint)) / b.speed; if (x.name !== 'dash') { v.x *= s; v.z *= s } this.ways.links?.(b, b.links)
  }
  /** Speed is kept from move to move. What a move adds or takes it says: max(own × keep + gain, least), no more than so many sprints. */
  private bank(m: HeroMove) {
    const { b } = this, own = b.speed, want = Math.max(own * (m.keep ?? 1) + (m.gain ?? 0) * b.run, (m.least ?? 0) * b.run), s = Math.min(want, Math.max(own, DRIVE.cap[0] * b.sprint)), v = b.vel, a = b.course
    if (own > 0.2) { v.x *= s / own; v.z *= s / own } else { v.x = Math.sin(a) * s; v.z = Math.cos(a) * s }
  }
  private side(m: HeroMove): Side {
    const { b } = this, y = b.yaw; switch (m.look.side) { case 'wall': return Math.cos(y) * b.out.x - Math.sin(y) * b.out.z < 0 ? 0 : 1; case 'turn': { const n = b.pad.round; return (Math.abs(n) > 0.5 ? n < 0 : b.pad.turn > 0) ? 0 : 1 } case 'way': return b.vel.x * Math.sin(y) + b.vel.z * Math.cos(y) < 0 ? 1 : 0; case 'own': return b.body.side; default: return b.phase < 0.5 ? 0 : 1 }
  }
  /** Does anybody listen for this? Moves come and go all the time; nobody pays for telling who does not ask. */
  private heard(event: string) { return this.c._has(event) || (this.c.g as any).listeners.has(event) }

  /** What his hands do beside it. */
  private hands() {
    const { b } = this, l = b.job; if (!b.busy) return
    // What needs them for something else has them from its first step on.
    if (handsOf(l.x.m) > 2 - handsOf(b.body.x.m) || !this.c.alive) { this.puts(undefined, true); return }
    b.now = l; const over = l.tick(STEP), next = l.x.m.step?.(b, STEP); if (next !== undefined || over) this.puts(next ? this.find(next) : undefined); b.now = b.body
  }
  /** Begins a move of the hands, or ends the one there is. cut: the body needs them. */
  private puts(x?: Entry, cut = !!x) { const { b } = this, l = b.job, was = l.x; b.now = l; if (b.busy) { was.m.end?.(b); b.noted(was.name, true); for (const k of LIMBS) if (b.works(k)) b.kept[k] = b.holds[k]; b.drop(); this.done(was, !cut) } if (x) { l.set(x); b.noted(x.name, false); this.gesture(x.name); x.m.begin?.(b); if (l.x === x && this.heard('move')) this.c.emit('move', x.name, was.name) } else b.idle(); for (const k of LIMBS) b.kept[k] = null; b.now = b.body }
  /** Time goes on in all that plays. Blows hang on it, so it is counted here and not where it is drawn. */
  private clocks() { (this.c as any).anim?.advance(STEP, 0) }
  /** Too low to walk where he goes on his feet: then he does it on these. */
  private low(): HeroMove | undefined { const { b } = this, { name } = b.body; return (name === 'go' || name === 'crouch') && b.crawl < Infinity ? b.m.s.height / b.full < HELP.roof[2] - 0.01 ? BELLY : FOURS : undefined }
  /** His feet: half a round for each step, as many steps a second as his speed asks for. */
  private feet() {
    const { b, c } = this, { name } = b.body, heavy = name in LOW, stride = (this.low() ?? b.body.x.m).stride, swims = b.on === 'water' && !!this.ways.dives, m = b.m
    // In the water arms and legs go on although a wall holds him; on ice his feet are quicker than he is; against a wind he takes the steps that bring him on, or treads on the spot where it holds him.
    const pace = swims ? Math.max(c.pacing, Math.abs(c.vel.y), 0.6 * b.asked) : m.grip < 0.7 && name === 'go' ? Math.max(c.pacing, 0.75 * b.asked) : m.gust.x || m.gust.z ? Math.max(Math.hypot(c.vel.x + m.gust.x, c.vel.z + m.gust.z), b.flows ? Math.min(0.62 * b.asked, 1.4) : 0) : c.pacing, s = Math.max(pace, b.body.x.m.treads ?? 0)
    b.going = (m.grounded || swims) && s > (heavy ? 0.05 : 0.25) && !c.burst && (name === 'go' || name === 'crouch' || !!stride || heavy || name in ON); if (b.flows) b.limp += (limpOf(c) - b.limp) * 0.07; if (!b.going) { b.quick = 0; return }
    // Who limps takes shorter and quicker steps, and his bad foot, the right one, comes down later.
    const half = 0.5 + b.limp * LAME[s < 2.2 ? 0 : 1], was = b.phase < half ? 0 : 1, steps = paceOf(stride, b.flows && !stride && !heavy ? hurry(b, s) : s, c.height, b.leggy) * (heavy ? QUICK : 1), p = b.phase + (b.flows ? onTreads(b, s, steps) * (1 + 0.3 * b.limp) : steps) / 2 * STEP; b.phase = p >= 1 ? p - 1 : p; if (p < 1 && (p < half ? 0 : 1) === was) return
    b.steps++; const P = b.print, foot = P.foot = p >= 1 ? 0 : 1, k = (foot ? -0.055 : 0.055) * c.height, y = P.yaw = c.yaw; P.x = c.pos.x + Math.cos(y) * k + c.vel.x * 0.05; P.y = c.pos.y; P.z = c.pos.z - Math.sin(y) * k + c.vel.z * 0.05; this.ways.trod(b)
  }

  // ---- what the cue says of him ----
  private readonly carry = { x: 0, y: 0, z: 0 }
  tell(q: Note) {
    const { b, c } = this, l = b.body, m = b.m, s = c.pacing, on = (m.grounded || !m.air /* he has not made a step yet: he stands */) && !c.parent, gone = !c.alive, move = gone ? DEAD : c.parent ? SEATED : l.shown, where = stanceOf(move)
    if ((c as any)._route) this.feet(); q.on = where === 'ground' && !on ? 'air' : where; q.going = b.going && (on || where === 'water'); q.phase = b.phase; q.steps = b.steps; q.tall = m.s.height / b.full; q.roof = on && b.m.grounded ? b.roof : Infinity; q.asked = c.parent || c._ice || gone ? 0 : c.skills.state || (c as any)._route ? s : b.asked
    const goes = l.name === 'go' || l.name === 'crouch', low = on && move === l.shown ? this.low() : undefined
    if (b.toy?.n && !gone && !c.parent && where === 'air' && !low) show(q.body, 'rides_on', RIDES_ON, l.t, Infinity, 1); else show(q.body, gone ? 'dead' : c.parent ? 'carried' : low ? low === BELLY ? 'belly_down' : 'on_knees' : l.name, low ?? move, l.t, move === l.shown ? l.seconds : Infinity, goes ? b.phase < 0.5 ? 0 : 1 : l.side, move === l.shown ? l.stretch : 1); q.body.way = l.way; const rest = (c as any).rest as string | undefined; if (l.name === 'go' && !q.going && !gone && !c.parent && rest !== 'idle') q.body.clip = rest; else if (l.name === 'land_hard' && b.since('pound') < l.t + 1.5 * STEP) q.body.clip = 'pound_land'
    if (b.busy) show(q.job = q.hands, b.job.name, b.job.shown, b.job.t, b.job.seconds, b.job.side); else if (c.blocking) show(q.job = q.hands, 'guard', GUARD, this.guard += STEP, Infinity, 0); else { this.guard = 0; q.job = undefined }
    this.floor(q, on, s); const due = !gone && b.due > 0, L = q.on === 'air' && !c.skills.state && !gone && !due ? b.around.landing() : null; if (L) { q.landing = q.end; q.end.t = L.t; q.end.y = L.at.y; q.end.speed = L.speed } else if (due) { q.landing = q.end; q.end.t = b.due; q.end.y = b.brim; q.end.speed = 0 } else if (l.name === 'climb_out' && !gone) { q.landing = q.end; q.end.t = Math.max(0, b.span - l.t); q.end.y = b.to.y; q.end.speed = 0 } else q.landing = null
    for (const k of LIMBS) q.holds[k] = b.holds[k] ?? b.load?.holds[k as 'handL'] ?? null; q.load = b.load; q.rider = b.rider; q.ail = b.ail; q.toy = b.toy; q.seat = b.seat; q.mate = b.pair?.tells(b, q.two) ?? (l.name === 'boosts' ? q.two /* she has just left his hands */ : undefined)
    q.pickup = b.work?.pickup ? b.work.e : undefined; q.hit = b.work?.led ? b.work.hit : undefined
    q.part = b.work?.part ?? (q.part && q.part.until >= q.tick ? q.part : undefined)
    // No grip yet. He can still change his mind in the air and lower the hands again.
    if (q.on === 'air' && (l.name === 'jump' || l.name === 'fall' || l.name === 'air_jump') && this.lists.on.world.air.includes(this.find('high_bar')!)) {
      q.overhead += clamp(+barAhead(b) - q.overhead, -5 * STEP, 7 * STEP)
    } else q.overhead = 0
    // His eyes are on what his hands do.
    if (b.work?.spot && !q.look && !gone) {
      const { left } = b.work.spot
      if ((!b.work.onWall || b.work.out >= 0) && (!left.taken || b.work.limbs.length)) { q.look = q.eyes; copy(q.eyes, left.taken ?? b.around.placeOf(left)) }
    }
    if (q.body.move.look.stance === 'clamber') {
      const { from, grasp: { edge } } = b
      q.ledge = q.lip; q.lip.rise = b.brim - from.y; q.lip.gap = Math.hypot(edge.x - from.x, edge.z - from.z)
    } else q.ledge = undefined
    if (q.on === 'water' && b.flows && b.ways.dives && b.sea.depth > 0) {
      // The surface may overhang the face below. Check the height of a reaching hand,
      // where the rule that keeps the swimmer's middle out of the wall cannot see it.
      const { pos, h, sea } = b, y = Math.min(sea.top - 0.06, pos.y + 0.38 * h), far = 1.1 * h
      const wall = b.around.cast(pos.x, y, pos.z, Math.sin(b.yaw), 0, Math.cos(b.yaw), far)
      const room = wall && Math.abs(wall.normal.y) < 0.38 ? wall.timeOfImpact : far, was = q.water?.room
      q.water = q.pool; q.pool.bed = sea.top - sea.depth; q.pool.depth = sea.depth
      q.pool.room = q.still || was === undefined ? room : clamp(room, was - 0.09 * h, was + 0.07 * h)
    } else q.water = undefined
    q.wet = on ? b.sunk : 0; const w = m.gust; q.wind.x = on ? w.x : 0; q.wind.z = on ? w.z : 0; if (on && (w.x || w.z)) { q.vel.x += w.x; q.vel.z += w.z; q.asked = Math.min(q.asked, Math.hypot(q.vel.x, q.vel.z) + 0.5) }
  }
  private guard = 0
  /** Seconds for which it still counts that he has touched a wall. */ private graze = 0
  private floor(q: Note, on: boolean, s: number) {
    const { c } = this, m = this.b.m, f = q.floor, n = m.normal, was = this.carry, before = (c as unknown as Character).cues.before; f.host = on ? m.ground : undefined; copy(f.out, on ? n : UP); f.push.x = f.push.y = f.push.z = f.grade = f.treads = 0
    if (on) { const x = s > 0.3 ? c.vel.x / s : Math.sin(c.yaw), z = s > 0.3 ? c.vel.z / s : Math.cos(c.yaw); f.grade = -(n.x * x + n.z * z) / Math.max(0.2, n.y); if (this.b.flows && n.y > 0.996) { f.grade = this.b.grade; f.treads = this.b.treads } }
    // He leans into what his feet do. What a wall takes from him is not that; and for a moment after it, in which he gets his course back, he leans to neither side, or he would lie down towards the post that he has just run into.
    if (m.wall) this.graze = 0.2; else this.graze -= STEP; if (on && this.b.flows && this.graze > 0) { if (m.wall) spares(q.push, m.wallNormal.x, m.wallNormal.z, 0); if (m.nook) spares(q.push, m.nookNormal.x, m.nookNormal.z, 0); spares(q.push, Math.cos(q.yaw), -Math.sin(q.yaw)) }
    // Stepping onto something that moves is no push of the floor.
    if (on && before.on === 'ground' && before.floor.host === f.host) { f.push.x = (m.carry.x - was.x) / STEP; f.push.y = (m.carry.y - was.y) / STEP; f.push.z = (m.carry.z - was.z) / STEP } copy(was, m.carry)
  }

  // ---- what others ask of him ----
  move(dir: { x: number; z: number }, run: boolean) { const w = this.c.wish; w.set(dir.x, 0, dir.z); if (w.lengthSq() > 1) w.normalize(); this.b.runs = run }
  leap(height: number, how: string) {
    if (height <= 0) return false; const { b } = this, c = this.c as unknown as Character, m = b.m
    c.vel.y = m.rise(height) + clamp(m.carry.y, 0, 8); m.free = 0.12; m.grounded = false; b.off = 1; if (b.flows && b.leaping && how !== 'air') b.armed = false /* a press that came a little early was for this leap, not for the cloth */; this.flies(how); c.cues.jolt('jump', 0.3, 0, c.vel.y); c.emit('jump', how); if (how !== 'stomp') c.g.sfx?.('jump', { at: c, volume: 0.5, ...(CHIRP[how] && { pitch: CHIRP[how], vary: 0.1 }) }); if (b.flows) prompt(b, how); return true
  }
  /** He has left the ground. If no move of his own did that, somebody has thrown him up, and he flies. */
  flies(how: string) { const { b } = this; b.rising = PRESSED.has(how); if (this.ways.jump) b.pad.eat('jump'); if (!b.leaping) this.to(this.find(FLIGHTS[how] ?? 'jump'), true, true) }
  dash(o: Dash) {
    const { b } = this, own = b.body.name === 'roll' && !b.body.t, seconds = dashed(this.c as unknown as Character, o); if (!seconds) return false
    if (!own) this.to(o.move === 'roll' ? ROLLS : DASHES, true, true); b.body.stretch = seconds / 0.55; return true
  }
  offers(move: string, at: Entity, o: Use = {}) {
    // Until his hand is there all presses are one, and after that one more waits until this is done.
    const { b } = this, W = b.work; if (b.flows && W?.e === at && b.job.name === move && !W.o.long && o.run) { if (W.over && move !== 'door' && move !== 'lift') W.next = { how: move as Use['how'], ...o }; return true }
    this.sort(); const x = this.find(move); if (!x || this.c.parent || !this.c.skills.tells(move, x.m.of)) return false
    if (move === 'lift' && b.body.name === 'push' && b.host === at) this.to(undefined, true) // his hands are on it already
    if (this.reaches(x, at, o)) return true
    // In the middle of a roll, a dash, a landing: that waits for the moment at which he has a hand for it.
    if (!b.flows || !o.run || b.load) return false; this.late = { x, at, o, until: b.e.g.clock.tick + LATE / STEP }; return true
  }
  private late?: { x: Entry; at: Entity; o: Use; until: number }
  private reaches(x: Entry, at: Entity, o: Use) { const { b } = this; b.found = new Work(at, { how: x.name as Use['how'], ...o }); const no = this.against(x); if (!no) { this.shows(x); this.begins(x) } b.found = undefined; return !no }
  /** Whose body has no poses for such moves shows the recording, if there is one that he can play. Else nothing would be seen, and that is said. */
  private mimes(x: Entry): Promise<boolean> {
    const c = this.c as unknown as { _plays(clip: string): boolean; play(clip: string): Promise<void> }, clip = [x.m.look.clip, x.name].find((n) => typeof n === 'string' && c._plays(n)); if (clip) return c.play(clip as string).then(() => true)
    warn(`${this.c.label}.do('${x.name}') shows nothing: this body has no such move.`, "Bodies with two arms and two legs have it. hero.can(name) tells, and hero.play(name) shows what a model brings along."); return Promise.resolve(false)
  }
  /** A recording that a move shows and this game does not hold is told once, with the cure: else he stands there with still hands, and nobody knows why. */
  private shows(x: Entry) {
    if (this.looked.has(x.m)) return; this.looked.add(x.m); const all = [x.m.look, ...x.m.look.also ?? []], c = this.c as unknown as { _misses?(clip: string, move: string, others: boolean): void }
    all.forEach((l, i) => { if (typeof l.clip === 'string' && !(l.stance ?? x.m.look.stance) && all.findIndex((o) => o.clip === l.clip) === i) c._misses?.(l.clip, x.name, i > 0) })
  }
  private readonly looked = new Set<HeroMove>()
  makes(at: Entity, lead: string, mate: string, does?: () => void) { const { b } = this, m = bodyOf(at); if (!m || b.pair || m.pair) return false; this.arrives(); ((at as Nimble).skills.by as Runner).arrives(); joins(b, m, lead, mate, does); return true }
  /** Went through an opening, not put somewhere by hand. */ private gone = false; through(x: Gate) { this.gone = true; crosses(this.b, x) }
  /** Somebody else has moved him until now: from here on he goes by himself. */ private arrives() { copy(this.at, this.c.pos); this.b.m.grounded = true; this.b.m.air = 0; this.sort() }
  get made() { return !!this.b.pair }
  get taken() { return !!this.b.pair || !!this.b.rider }
  get host() { const { b } = this; return b.rider?.b.e ?? b.pair?.other(b).e }
  get asked() { return !!this.order }
  get bound() { const { pair, rider, load, work, body } = this.b; return !!pair || !!rider || !!bodyOf(load?.e) || !!work && (!!bodyOf(work.e) || !!toyOf(this.b, work.e)) || body.name === 'cups' || body.name === 'reaches_down' }
  with(e: Entity) { const { pair, load, rider, work, lead } = this.b; return pair?.other(this.b).e === e || load?.e === e || rider?.b.e === e || !!lead && work?.e === e }
  get work() { return this.b.work }
  get sunk() {
    const { b } = this, { body: l, pair, seat } = b, { name, x: { m, beats }, i } = l, { eye = 0.93 * b.h } = this.c as unknown as { eye?: number }; if (b.on === 'down') return eye * (1 - (m.tall! >= 0.5 ? m.tall! : name === 'downed' /* he sits */ ? 0.45 : 0.2))
    if (name === 'seated') return Math.max(0, b.waist - seat.up); if (name === 'lying') return Math.max(0, eye - seat.up - 0.12 * b.h); if (name === 'kneeling' || name === 'wakes') return 0.44 * b.waist; if (name === 'helps_up') return i > 1 ? 0 : 0.2 * b.waist
    if (pair && FACED.has(name) && i < beats.length - 1) return sinks(b, pair.other(b)) /* on a knee before somebody small, until they part */; return this.c.crouching ? 0.35 * eye : 0
  }
  get says() { const { b } = this, { job, body } = b; return b.busy && job.x.m.button?.(b) || (b.toy?.n ? moveNamed('rides')! : body.x.m).button?.(b) || undefined }
  get alone() { const { b } = this; return b.busy && b.job.x.m.button ? b.free < 1 : !b.toy?.n }
  get carries() { return this.b.load }
  get crate() { const { b } = this; return b.on === 'ground' && b.flows && b.steered && this.c.skills.hands && !b.busy ? before(b) : undefined }
  darts() { this.sort(); const x = this.find('dash')!; if (!this.c.alive || this.against(x)) return false; this.to(x, true); return true }
  thrown(v: Vector3) { thrown(this.b, v) }
  struck(info: Hurt) {
    // A shield takes half of it.
    const { maxHp } = this.c, w = (info.weight ?? (maxHp > 0 ? info.amount / maxHp : 0)) * (info.blocked ? 0.5 : 1); struck(this.c as unknown as Character, info, w, w > STAGGER && !!this.c.skills.tells('stagger', 'falls'), this.b.flows && this.b.on === 'hold')
    // Under a light one he keeps his feet on the ground.
    const { b } = this, v = this.c.vel, m = b.m; if (b.flows && w <= STAGGER && b.off < 0.05 && v.y > 0 && v.y < 3.5) { v.y = 0; m.free = 0; m.grounded = true }
    if (w <= this.blow) return; this.blow = w; if (info.dir) copy(this.from, info.dir); else this.from.x = this.from.y = this.from.z = 0
  }
  fresh() { const { b } = this; b.jumps = this.c.jumps - 1; b.rising = false; b.fell = 0; b.touched = this.c.g.clock.tick }
  stop() { if (this.c.skills.state) this.to(undefined, true) }
  quits(move?: string) { const { b } = this, { job, body } = b; if (b.busy && (endless(job.x) || PLAYED.has(job.name)) && (!move || move === job.name)) this.puts(undefined, true); if (move === body.name && LYING.has(move)) this.to(this.find('comes_to'), true); else if (QUITS.has(body.name) && (!move || move === body.name)) this.to(undefined, true) }
  as(state: 'hook' | 'swing' | '') { this.sort(); this.to(state ? this.find(state === 'hook' ? 'hook' : 'hook_swing') : undefined, true) }
  /** Seconds in which his hands take hold of nothing. */ get again() { return this.b.again } set again(s: number) { this.b.again = s }
  get busy() { const { b } = this, l = b.body; return b.flows && !RESTS.has(l.name) && stanceOf(l.x.m) === 'ground' && l.x.ends.length > 0 && !(l.x.m.open && l.past(l.x.m.open)) }

  // ---- moves by name ----
  get motion() { return this.b.body }
  get job() { return this.b.busy ? this.b.job.name : '' }
  did(move: string, seconds: number) { return this.b.since(move) <= seconds + 1e-9 }
  do(move: string, at?: Entity): Promise<boolean> {
    this.sort(); const x = this.find(move); if (!x) fail(`${this.c.label}.do('${move}'): ${this.unknown(move)}`, 'hero.why(name) tells what a move waits for.'); if (!able(this.b) && ASKED.has(move)) return this.mimes(x!)
    this.shows(x!)
    this.finish(false); return new Promise((done) => { this.order = { move: x!.name, x: x!, at, done, on: false } })
  }
  private unknown(move: string) { return movesToCome().has(move) ? 'that move is planned, and not written yet.' : `there is no such move. ${suggest(move, [...this.lists.by.keys()])}` }
  knows(move: string): boolean {
    this.sort(); const x = this.find(move), c = this.c as unknown as { _clip?(clip: string): unknown }; if (!x || !able(this.b) && ASKED.has(move) || !this.c.skills.tells(move, x.m.of, this.b.flows)) return false
    return [x.m.look, ...x.m.look.also ?? []].some((l) => l.stance || x.m.look.stance || typeof l.clip !== 'string' || !c._clip || !!c._clip(l.clip))
  }
  climbs(friend?: Entity) { this.sort(); return climbsTo(this.b, bodyOf(friend)) }
  why(move: string): string {
    this.sort(); const { b } = this, x = this.find(move); if (!x) return this.unknown(move); const m = x.m, l = b.body; if (l.x === x || b.job.x === x) return 'he is doing it'
    if (!this.c.skills.tells(move, m.of, b.flows)) return `it is switched off: skills: ['${m.of}'] brings it`
    const S = Object.entries(m.starts ?? {}).filter(([, on]) => [on].flat().includes(b.on as never)); if (!m.starts) return !ASKED.has(move) ? 'other moves lead to it' : this.refused?.move === move ? this.refused.no : `it is asked for by its name: do('${move}')`; if (!S.length) return `it begins ${[...new Set(Object.values(m.starts).flat())].map((s) => WHERE[s!]).join(' or ')}, and he is ${WHERE[b.on]}`
    if (b.locked && !this.c.skills.state) return l.name === 'roll' || l.name === 'dash' ? `${l.name} is not over yet` : 'something holds him'; if (!S.some(([act]) => this.open(l, act as Act))) return `${l.name} is not over yet`; const no = this.against(x); return no === AFTER ? `only right after ${Object.keys(m.after!).join(' or ')}` : no ?? ''
  }
}
/** Kilograms that somebody with hands runs out of his way; a crate that is heavier he takes hold of and pushes. And what flies off before his feet: up to so many, so much faster than he comes. */ const EASY = 20, KICKS = [9, 1.2]
/** Ways of going in which his feet push: they go round however slow he is. */ const LOW: Record<string, true> = { push: true, pull: true, drag: true }; /** And in short steps, so many times as quick. */ const QUICK = 1.45, /** In these his legs go as he goes. */ ON: Record<string, true> = { go: true, crouch: true, burst: true }
/** Seconds that a press of the button for his hands waits until they are free. */ const LATE = 0.5
/** What he held on to is no more. */ const gone = (b: Body) => { const h = b.grip?.host, e = h && 'matrix' in h ? h.e : h; return !!e && !e.alive }
/** Takes out of a push what goes one way, if it is more than so much. */ const spares = (push: V3, x: number, z: number, least = -Infinity) => { const p = push.x * x + push.z * z; if (p > least) { push.x -= x * p; push.z -= z * p } }
const WHERE: Record<Stance, string> = { ground: 'on the ground', air: 'in the air', hold: 'holding on to something', water: 'in the water', down: 'down' }
