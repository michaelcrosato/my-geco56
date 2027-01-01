// Things that hands do, most of them while the legs go on: a hand on whatever g.use offers, each thing in its own way; doors; what is
// carried, pushed and sat on stands in the files beside this one. Rows 28 to 36 of the plan. A press begins one of these jobs at once; its time stands
// still until his hands can set out for the thing (work.ts), and what the thing does follows when they are on it.
import { Vector3 } from 'three'
import { clamp, smooth, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Door } from '../../../world/level/doors'
import type { Body } from '../body'
import { gripPlace, gripWay, TwistKnob, type How } from '../knobs'
import type { Grip, HeroJob, MoveSet } from '../move'
import { comes, goesOn, onIt, pushes, repeats, runOf, stick, Work } from '../work'
import { before, crates } from './crates'
import { seats } from './seats'
import { works } from './works'

/** Whatever else he wants to do he does at once: hands that only use something let go. */
export const LIGHT = { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 } as const
/** He has let go of it. What it does happens all the same if he jumped or rolled off before his hand was there: he has pressed the button. Only what he should have lifted stays where it is. */
export const leaves = (b: Body) => { const w = b.work, next = b.found; b.work = undefined; b.lead = undefined; if (w && !w.over && !w.called && !w.o.long && w.how !== 'lift' && w.e.alive && b.e.alive && !(next instanceof Work && next !== w && next.e === w.e /* he has pressed again, and does it now */)) w.does(); w?.finish() }
/** What there is to work on: what offered itself, or what hero.do names. */
export const finds = (how: How) => (b: Body) => { if (b.found instanceof Work) return; if (!b.target) return 'there is nothing to use within reach'; b.found = new Work(b.target, { how, run: runOf(b, b.target) }) }
export const takes = (b: Body) => { b.work = b.found as Work; if (b.work.after) goesOn(b); else comes(b) }
/** A job of the hands on a thing. each: what happens on every step while they are on it; its first beat after the reach is the moment at which the thing answers. again: the beat, and how far through it, from which the next press may have it: whoever hammers on the button is no slower for it. */
function on(how: How, say: string, beats: Record<string, number>, each?: (b: Body, w: Work) => void, more: Partial<HeroJob> = {}, again: readonly [beat: string, u: number] = [Object.keys(beats).at(-1)!, 0]): HeroJob {
  const first = Object.keys(beats)[0]
  return { of: 'go', like: 'stand', say, hands: 1, legs: 1, beats: { reach: 0.16, ...beats }, cut: LIGHT, when: finds(how), begin: takes,
    step: (b: Body) => { const there = onIt(b, first); if (there === '') return ''; if (!there) return; const w = b.work!; each?.(b, w); if (w.next && b.beat === again[0] && b.u >= again[1]) repeats(b) }, end: leaves, look: {}, ...more }
}
/** Goes on as long as the button is held: the time of the move waits in this beat. How far it has come, 0 to 1. */
function long(b: Body, w: Work, beat: string): number { if (!w.o.long) return b.beat === beat ? b.u : b.at(beat) ? 0 : 1; if (b.beat === beat && w.on) b.now.t -= STEP; return w.got }
/** Moves a place on the thing about: rules may, and the hand follows. */
const nudge = (g: Grip, home: Work, k: 'left' | 'right', x: number, y: number, z: number) => { const at = (home.homes ??= { left: { ...home.spot.left.at }, right: { ...home.spot.right.at } })[k]; g.at.x = at.x + x; g.at.y = at.y + y; g.at.z = at.z + z }
/** Pushes or pulls at something with his weight in it. */
const heave = (b: Body, kind: string, power: number) => { const y = b.yaw; b.jolt(kind, power, { x: Math.sin(y), y: 0, z: Math.cos(y) }) }

export const hands: MoveSet = {
  // ---- whatever g.use offers ----
  use: { of: 'go', like: 'stand', say: text`[use] beside a thing: he does it in the way that thing needs.`, starts: { use: ['ground', 'air', 'hold', 'water'] }, legs: 1, cut: LIGHT, when: (b: Body) => b.target && b.free > 0 || b.load || b.on === 'ground' && b.flows && b.e.skills.hands && before(b) ? undefined : 'there is nothing to use within reach',
    begin: (b: Body) => { if (!b.target || !b.free) { if (b.load) b.becomes(b.load.throwable ? 'toss' : 'set_down'); else if ((b.found = before(b))) b.becomes('pull') /* else there was only somebody for whom he had an order, and that has just ended */; return } const w = new Work(b.target!, { run: runOf(b, b.target!) }); b.found = w; b.becomes(w.how) }, step: () => '', look: {} },
  touch: on('touch', text`[use] on anything else: a hand on it.`, { on: 0.2 }),
  button: on('button', text`[use] at a button.`, { press: 0.1, back: 0.12 }, (b, w) => { if (b.at('press')) heave(b, 'press', 0.6); w.moves(b.beat === 'press' ? b.u : 1 - b.u) }, {}, ['back', 0.4]),
  lever: on('lever', text`[use] at a lever.`, { pull: 0.26, rest: 0.08 }, (b, w) => { if (b.at('pull')) heave(b, 'pull', 0.8); w.moves(b.beat === 'pull' ? smooth(0, 1, b.u) : 1) }),
  valve: on('valve', text`[use] at a wheel: both hands, one after the other.`, { turn: 0.9, rest: 0.08 }, (b, w) => {
    // Ease into a broad, steady turn. The hands have time to trade places
    // at the middle of the stroke, and the wheel still makes one revolution.
    const k = long(b, w, 'turn'), x = 2 * k - 1
    w.moves(w.o.long ? 2 * k : k + (x - x ** 5) / 8)
  }, { hands: 1 }),
  crank: on('crank', text`[use] at a crank.`, { turn: 1.2, rest: 0.08 }, (b, w) => { const k = long(b, w, 'turn'); w.moves(w.o.long ? w.t : smooth(0, 1, k)) /* once round: with his weight in it nobody is quicker */ }),
  pump: on('pump', text`[use] at a pump: up and down.`, { down: 0.26, up: 0.26, again: 0.26, rest: 0.26 }, (b, w) => {
    if (w.o.long && w.on && b.beat === 'again') b.now.t -= 0.52; if (b.at('down') || b.at('again')) heave(b, 'pull', 0.8); const k = smooth(0, 1, b.u); w.moves(b.beat === 'down' || b.beat === 'again' ? k : 1 - k)
  }, {}, ['again', 0]),
  key: on('key', text`[use] at a lock.`, { put: 0.1, turn: 0.2, rest: 0.1 }, (b, w) => { for (const g of [w.spot.left, w.spot.right]) if (g.host instanceof TwistKnob) g.host.turn = b.beat === 'put' ? 0 : b.beat === 'turn' ? 1.3 * smooth(0, 1, b.u) : 1.3 }),
  cord: on('cord', text`[use] at a bell rope.`, { pull: 0.24, rest: 0.16 }, (b, w) => {
    if (b.at('pull')) heave(b, 'pull', 0.7)
    const k = smooth(0, 1, b.beat === 'pull' ? b.u : 1 - b.u)
    if (w.o.own && w.spot.part) w.moves(k)
    else {
      nudge(w.spot.left, w, 'left', 0, -0.24 * k, 0)
      if (w.spot.right !== w.spot.left) nudge(w.spot.right, w, 'right', 0, -0.24 * k, 0)
    }
  }, {}, ['rest', 0.5]),
  plate: on('plate', text`[use] at a plate in the floor: with his foot.`, { press: 0.16, back: 0.1 }, (b, w) => { if (b.at('press')) heave(b, 'press', 0.8); w.moves(b.beat === 'press' ? b.u : 1 - b.u) }, { hands: 0 }),
  drawer: on('drawer', text`[use] at a drawer or a cupboard.`, { pull: 0.32, rest: 0.1 }, (b, w) => { if (b.at('pull')) heave(b, 'pull', 0.35); w.moves(b.beat === 'pull' ? smooth(0, 1, b.u) : 1) }),
  chest: on('chest', text`[use] at a chest: both hands on its lid.`, { lift: 0.5, rest: 0.05 }, (b, w) => { const k = b.beat === 'lift' ? smooth(0, 1, b.u) : 1; if (b.at('lift')) heave(b, 'heave', 0.6); w.moves(k); if (k > 0.55) w.lets(b) /* it falls open by itself */ }),
  gate: on('gate', text`[use] at a gate that goes up: both hands under it.`, { lift: 0.8, rest: 0.05 }, (b, w) => {
    const k = b.beat === 'lift' ? long(b, w, 'lift') : 1
    if (b.at('lift')) heave(b, 'heave', 1)
    w.moves(w.o.long ? k : smooth(0, 1, k))
    // A gate driven by the world can outpace the stroke. Let go when it
    // rises past the span of the short arms lifting it.
    if (k > 0.68 || b.shortArms && w.limbs.length && gripPlace(w.spot.left, _w).y - b.pos.y > b.shoulder + 0.92 * b.arm) w.lets(b)
  }),
  take: on('take', text`[use] at something small.`, { grab: 0.07, home: 0.16 }),
  put: on('put', text`[use] where something belongs.`, { set: 0.12, home: 0.1 }),
  work: on('work', text`[use] where there is work: both hands are busy.`, { do: 0.5, rest: 0.05 }, (b, w) => {
    long(b, w, 'do'); const t = w.t * 9, r = 0.05; nudge(w.spot.left, w, 'left', r * Math.sin(t), 0, r * Math.cos(t)); if (w.spot.right !== w.spot.left) nudge(w.spot.right, w, 'right', r * Math.sin(t + 2.4), 0, r * Math.cos(t + 2.4))
  }),
  read: on('read', text`[use] at something to read.`, { read: 0.35 }),
  look: { of: 'go', like: 'stand', say: text`[use] at something to look at: he turns to it.`, legs: 1, beats: { see: 0.5 }, cut: LIGHT, when: finds('look'), begin: (b: Body) => { takes(b); b.lead = undefined; b.work!.does() }, step: () => {}, end: leaves, look: {} },
  knock: on('knock', text`hero.do('knock', door): three times.`, { one: 0.14, two: 0.14, three: 0.14, rest: 0.08 }, (b, w) => {
    const { out } = w.spot.left, k = b.beat === 'rest' ? 1 : Math.sin(Math.PI * b.u) * 0.09; if (b.at('one') || b.at('two') || b.at('three')) 'knock' in w.e ? (w.e as Door).knock(b.e) : b.e.g.sfx?.('impact_wood', { at: w.e, volume: 0.4, pitch: 1.25 }); for (const s of ['left', 'right'] as const) nudge(w.spot[s], w, s, out.x * k, out.y * k, out.z * k)
  }),
  // Nobody is touched: a hand goes up while he turns to whom he talks to.
  talk: { of: 'go', like: 'stand', say: text`[use] beside somebody: he raises a hand to him.`, hands: 1, legs: 1, beats: { hi: 0.55 }, cut: LIGHT, when: finds('talk'), begin: (b: Body) => { takes(b); b.lead = undefined; b.work!.does() }, step: () => {}, end: leaves, look: { stance: 'hello', part: 'arm', side: 'hand', palm: 'loose' } },

  // ---- doors ----
  // By itself, or with the button: his hand is on the leaf as he comes, and that keeps ahead of him.
  door: { of: 'go', like: 'run', say: text`Run at a door. If it does not open by itself: [use].`, starts: { use: 'ground' }, hands: 1, legs: 1, beats: { reach: 0.14, push: 0.5, rest: 0.3 }, cut: LIGHT, when: (b: Body) => finds('door')(b) ?? ('latch' in (b.found as Work).e || (b.found as Work).o.run ? undefined : 'it is no door'),
    begin: approach, step: through, end: leaves, look: {} },
  // ---- what is carried (char/carry.ts) ----
  // He goes up to it as fast as he likes, stops for it, and does not kick it away. Only when his hands are on it does it go up.
  lift: { of: 'go', like: 'stand', say: text`[use] at something loose: small things in one hand, big ones over the head.`, hands: 1, legs: 1, beats: { reach: 0.2, up: 0.1 }, cut: { ...LIGHT, use: false }, when: finds('lift'), begin: (b: Body) => { takes(b); if (b.flows) b.work!.spares(b) },
    step: (b: Body) => { const w = b.work; if (w && b.flows && !w.over) { w.slows(b); w.stops(b) } const there = onIt(b, 'up'); if (there === '') return ''; if (w && b.flows) w.legs = b.lead || there ? 1 : w.out < 0 ? 0.35 : 0 }, end: (b: Body) => { b.work?.past?.(); leaves(b) }, look: {} },
  set_down: { of: 'go', like: 'stand', say: text`[crouch] while you carry something.`, starts: { crouch: 'ground' }, legs: 0.2, beats: { down: 0.34, rest: 0.08 }, when: (b: Body) => b.load ? undefined : 'he carries nothing',
    begin: (b: Body) => { const seconds = b.load!.takes ?? 0.34; b.now.stretch = seconds / 0.34; b.load!.down(seconds); heave(b, 'press', 0.4) }, step: (b: Body) => { if (!b.load) return ''; if (b.at('rest')) b.load.lets() }, look: {} },
  toss: { of: 'go', like: 'stand', say: text`[use] again: it is thrown.`, legs: 0.9, beats: { wind: 0.12, go: 0.08, rest: 0.16 }, when: (b: Body) => b.load ? undefined : 'he carries nothing',
    begin: (b: Body) => { b.load!.winds(0.12); heave(b, 'back', 1) },
    step: (b: Body) => {
      const { load } = b
      if (load && b.at('go')) {
        load.swings(0.08)
        // Keep the face back as the box goes past. A free shoulder can follow the ball all the way.
        heave(b, 'throw', b.shortArms ? 0.06 : load.hold === 'one' ? 1 : load.size.y > 0.36 * b.h ? 0.27 : 0.44)
      }
      if (b.at('rest')) load?.throws()
    }, look: {} },
  ...crates, ...seats, ...works,

  // A shut door that waits for a button gives way to a shoulder at a sprint.
  burst: { of: 'hands', like: 'run', say: text`Sprint at a shut door that opens away from you.`, starts: { world: 'ground' }, hands: 1, beats: { ram: 0.2, through: 0.14 }, open: 'through', cut: { hit: 0 }, then: { left: 'fall' },
    when: (b: Body) => { if (!b.flows || b.speed < 1.2 * b.run) return 'he does not sprint'; const d = b.around.ahead(0.1)?.host as Door | undefined; if (!d || !('yields' in d)) return 'no door ahead'; b.found = d; return d.yields(b.e) ? undefined : 'it does not give way' },
    begin: (b: Body) => { const d = b.found as Door; b.host = d; d.bursts(b.e); b.jolt('hit', 0.12, { x: -Math.sin(b.yaw), y: 0, z: -Math.cos(b.yaw) }) }, step: (b: Body) => { (b.host as Door | undefined)?.pushedBy(b.e); b.go(0.94) }, end: (b: Body) => { b.host = undefined }, look: { clip: 'shield_dash', cut: { ram: [0.05, 0.22], through: [0.22, 0.3] }, part: 'upper', palm: 'fist', join: 0.1 } },
}
const _v = new Vector3(), _w = new Vector3()
/** Does the stick rest, or point through the door? n: out of the leaf, to where he stands. */
const wants = (b: Body, n: Vector3) => { const w = stick(b); return pushes(b) < 0.15 || w.x * n.x + w.z * n.z < -0.3 }
// An inward swing starts with one step to the latch. At a pair of doors
// stand between the two handles. At a single leaf stay beside its free end:
// it swings past before him, and he has the handle in his hand meanwhile.
// Whoever holds the stick against the door means to go through it: he
// steps aside for the leaf all the same, and goes on as soon as it is open.
function approach(b: Body) {
  takes(b)
  const w = b.work!, d = w.e as Door
  if ('latch' in d && d.swings && d.opens && b.flows) { shuts(b, w, d); return }
  if (!('latch' in d) || !d.swings || !d.swing || d.locked || d.t >= 0.3 || d.depth(b.e) <= 0) return
  w.pulling = true
  const l = w.spot.left, normal = gripWay(l, l.out, _w), held = pushes(b) >= 0.15
  if (held && !wants(b, normal)) return
  const way = held ? stick(b) : undefined
  if (d.two) {
    const reach = b.shortArms ? 1.24 * b.arm : Math.max(b.r + 0.13, b.arm * 0.77)
    w.turn = Math.atan2(-normal.x, -normal.z)
    b.lead = { x: d.pos.x + normal.x * reach, z: d.pos.z + normal.z * reach, yaw: w.turn, t: w.last, way, stops: true }
    w.near = reach + 0.03
  } else {
    const at = d.aside(b.e, _v), x = at.x, z = at.z
    const to = gripPlace(l, _v), dx = to.x - x, dz = to.z - z
    w.turn = Math.atan2(-normal.x, -normal.z)
    b.lead = { x, z, yaw: w.turn, t: w.last, way, stops: true }
    w.near = Math.max(w.near, Math.hypot(dx, dz) + 0.045)
  }
}

/** An open leaf he takes by its latch, from past its end, and swings it shut; from behind it he pushes. From the other side of the wall, or in passing, he only waves it to. */
function shuts(b: Body, w: Work, d: Door) {
  const near = d.depth(b.e) < 0.1, there = PAST_END.find((k) => !d.outside(b.e, k, _v) || near || b.around.wide(0.94 * b.r, _v))
  w.shuts = true
  if (pushes(b) >= 0.15 || there === undefined) { b.lead = undefined; w.near = Infinity; return }
  if (!d.outside(b.e, there, _v)) return
  const { x, z } = _v, at = nearer(w, x, z)
  w.spot = { left: at, right: at, both: false }
  gripPlace(at, _w)
  w.turn = yawOf(_w.x - x, _w.z - z)
  b.lead = { x, z, yaw: w.turn, t: w.last }
  w.near = near ? Infinity : Math.hypot(_w.x - x, _w.z - z) + 0.045
}
/** Radians before the end of an open leaf at which he looks for room to stand. */
const PAST_END = [0.1, 0.3, 0.5]
/** Of the two places for his hands the one that is nearer to there. */
const nearer = (w: Work, x: number, z: number) => { const { left, right } = w.spot, a = gripPlace(left, _w), far = Math.hypot(a.x - x, a.z - z), c = gripPlace(right, _w); return Math.hypot(c.x - x, c.z - z) < far ? right : left }

/** Once a swinging leaf is beyond arm's reach, the palm comes back to his side. */
function beyond(b: Body, w: Work) {
  const k = 0.09 * b.h, c = Math.cos(b.yaw) * k, s = Math.sin(b.yaw) * k
  for (const hand of w.limbs) {
    const left = hand === 'handL', at = gripPlace(left ? w.spot.left : w.spot.right, _v)
    const x = at.x - b.pos.x - (left ? c : -c), y = at.y - b.pos.y - b.shoulder, z = at.z - b.pos.z + (left ? s : -s)
    if (x * x + y * y + z * z > (1.25 * b.arm) ** 2) return true
  }
  return false
}

/** Through a door. A hand on a locked door comes away when he turns away. */
function through(b: Body): string | void {
  const w = b.work!, d = w.e as Door
  // He has pressed on the run: it gives way under his hand as one does that opens by itself. An open one he goes to, to shut it.
  if ('latch' in d && !w.shuts && !w.pulling && b.flows && b.speed > 0.4 && d.nears(b.e)) { w.does(); d.pushedBy(b.e) }
  const there = onIt(b, 'push')
  if (there === '') return ''
  // Until his hand has hold of what he pulls, and it is open, he stands.
  if (w.pulling) w.legs = b.lead || d.t > 0.4 || !wants(b, gripWay(w.spot.left, w.spot.left.out, _w)) ? 1 : 0
  if (!there || !('latch' in d)) return
  if (d.locked) {
    if (b.at('push')) { d.rattle(0.4); heave(b, 'press', 0.4) }
    if (b.pad.push > 0.15 && !b.lead && w.limbs.length) {
      const l = w.spot.left, n = gripWay(l, l.out, _v)
      if (b.pad.way.x * n.x + b.pad.way.z * n.z > -0.4) w.lets(b)
    }
    return b.t > 0.6 ? '' : undefined
  }
  // It swings away from under his hand, or into it from the other side.
  if (w.shuts) { if (d.t < 0.1 || w.near < Infinity && beyond(b, w)) w.lets(b); return w.limbs.length ? undefined : '' }
  if (w.pulling) {
    if (d.two && b.at('push')) {
      const l = w.spot.left, n = gripWay(l, l.out, _w)
      if (wants(b, n)) {
        const at = d.aside(b.e, _v), speed = Math.min(d.retreat, b.run)
        w.backing = d; w.legs = 1
        if (speed > 1.85 && b.m.grounded) { b.vel.x = n.x * speed; b.vel.z = n.z * speed }
        b.lead = { x: at.x + n.x * 0.16, z: at.z + n.z * 0.16, yaw: Math.atan2(-n.x, -n.z), t: 0.74, way: pushes(b) >= 0.15 ? stick(b) : undefined, stops: true }
      }
    }
    // It swings past him by itself once his arm is at its end.
    const hurries = b.steered && pushes(b) > 0.3
    if (d.two ? d.t > (hurries ? 0.015 : 0.25) : d.t > 0.45 || beyond(b, w)) w.lets(b)
    if (hurries && d.t < 0.6) d.tugs()
    // The way is free: round the end of the leaf and in.
    const way = stick(b), free = d.t > 0.6
    if (free && hurries && d.depth(b.e) > -0.35) {
      if (w.backing) { b.vel.x = b.vel.z = 0; w.backing = undefined }
      const to = d.within(b.e, d.depth(b.e) > 0.42 ? 0.2 : -0.6, _v), x = to.x - b.pos.x, z = to.z - b.pos.z
      if (way.x * x + way.z * z > 0.1 * Math.hypot(x, z)) { b.lead = { x: to.x, z: to.z, yaw: b.yaw, t: 0.3, way }; w.legs = 1; b.now.t -= STEP; return }
    }
    return d.t > (d.two ? 0.85 : 0.6) ? '' : undefined
  }
  if (d.swings && d.t > 0.02 && b.speed < 0.4 && beyond(b, w)) w.lets(b)
  if (b.speed > 0.4 && d.swings) {
    d.pushedBy(b.e)
    if (!d.behind(b.e) && b.beat === 'push') b.now.t -= STEP
  }
  if (d.depth(b.e) > 0.2 || clamp(d.t) > 0.75) return ''
}
