// Things that hands do, most of them while the legs go on: a hand on whatever g.use offers, each thing in its own way; doors; what is
// carried, pushed and sat on stands in the files beside this one. Rows 28 to 36 of the plan. A press begins one of these jobs at once; its time stands
// still until his hands can set out for the thing (work.ts), and what the thing does follows when they are on it.
import { clamp, smooth } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Door } from '../../../world/level/doors'
import type { Body } from '../body'
import { TwistKnob, type How } from '../knobs'
import { later, type Grip, type HeroJob, type MoveLook, type MoveSet } from '../move'
import { comes, onIt, runOf, Work } from '../work'

/** Whatever else he wants to do he does at once: hands that only use something let go. */
export const LIGHT = { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 } as const
/** He has let go of it. */
export const leaves = (b: Body) => { b.work = undefined; b.lead = undefined }
/** What there is to work on: what offered itself, or what hero.do names. */
export const finds = (how: How) => (b: Body) => { if (b.found instanceof Work) return; if (!b.target) return 'there is nothing to use within reach'; b.found = new Work(b.target, { how, run: runOf(b, b.target) }) }
export const takes = (b: Body) => { b.work = b.found as Work; comes(b) }
/** A job of the hands on a thing. each: what happens on every step while they are on it; its first beat after the reach is the moment at which the thing answers. */
function on(how: How, say: string, beats: Record<string, number>, each?: (b: Body, w: Work) => void, more: Partial<HeroJob> = {}): HeroJob {
  const first = Object.keys(beats)[0]
  return { of: 'go', like: 'stand', say, hands: 1, legs: 1, beats: { reach: 0.16, ...beats }, cut: LIGHT, when: finds(how), begin: takes,
    step: (b: Body) => { const there = onIt(b, first); if (there === '') return ''; if (there) each?.(b, b.work!) }, end: leaves, look: {}, ...more }
}
/** Goes on as long as the button is held: the time of the move waits in this beat. How far it has come, 0 to 1. */
function long(b: Body, w: Work, beat: string): number { if (!w.o.long) return b.beat === beat ? b.u : b.at(beat) ? 0 : 1; if (b.beat === beat && w.on) b.now.t -= STEP; return w.got }
/** Moves a place on the thing about: rules may, and the hand follows. */
const nudge = (g: Grip, home: Work, k: 'left' | 'right', x: number, y: number, z: number) => { const at = (home.homes ??= { left: { ...home.spot.left.at }, right: { ...home.spot.right.at } })[k]; g.at.x = at.x + x; g.at.y = at.y + y; g.at.z = at.z + z }
/** Pushes or pulls at something with his weight in it. */
const heave = (b: Body, kind: string, power: number) => { const y = b.yaw; b.jolt(kind, power, { x: Math.sin(y), y: 0, z: Math.cos(y) }) }

export const hands: MoveSet = {
  // ---- whatever g.use offers ----
  use: { of: 'go', like: 'stand', say: text`[use] beside a thing: he does it in the way that thing needs.`, starts: { use: ['ground', 'hold', 'water'] }, hands: 1, legs: 1, cut: LIGHT, when: (b: Body) => b.target ? undefined : 'there is nothing to use within reach',
    begin: (b: Body) => { const w = new Work(b.target!, { run: runOf(b, b.target!) }); b.found = w; b.becomes(w.how) }, step: () => '', look: {} },
  touch: on('touch', text`[use] on anything else: a hand on it.`, { on: 0.2 }),
  button: on('button', text`[use] at a button.`, { press: 0.1, back: 0.12 }, (b, w) => { if (b.at('press')) heave(b, 'press', 0.6); w.moves(b.beat === 'press' ? b.u : 1 - b.u) }),
  lever: on('lever', text`[use] at a lever.`, { pull: 0.26, rest: 0.08 }, (b, w) => { if (b.at('pull')) heave(b, 'pull', 0.8); w.moves(b.beat === 'pull' ? smooth(0, 1, b.u) : 1) }),
  valve: on('valve', text`[use] at a wheel: both hands, one after the other.`, { turn: 0.9, rest: 0.08 }, (b, w) => { const k = long(b, w, 'turn'); w.moves(w.o.long ? 2 * k : smooth(0, 1, k)) }, { hands: 1 }),
  crank: on('crank', text`[use] at a crank.`, { turn: 1.1, rest: 0.08 }, (b, w) => w.moves(smooth(0, 1, long(b, w, 'turn')))),
  pump: on('pump', text`[use] at a pump: up and down.`, { down: 0.26, up: 0.26, again: 0.26, rest: 0.26 }, (b, w) => {
    if (w.o.long && w.on && b.beat === 'again') b.now.t -= 0.52; if (b.at('down') || b.at('again')) heave(b, 'pull', 0.8); const k = smooth(0, 1, b.u); w.moves(b.beat === 'down' || b.beat === 'again' ? k : 1 - k)
  }),
  key: on('key', text`[use] at a lock.`, { put: 0.1, turn: 0.2, rest: 0.1 }, (b, w) => { for (const g of [w.spot.left, w.spot.right]) if (g.host instanceof TwistKnob) g.host.turn = b.beat === 'put' ? 0 : b.beat === 'turn' ? 1.3 * smooth(0, 1, b.u) : 1.3 }),
  cord: on('cord', text`[use] at a bell rope.`, { pull: 0.24, rest: 0.16 }, (b, w) => { if (b.at('pull')) heave(b, 'pull', 0.7); if (w.o.own && w.spot.part) w.moves(b.beat === 'pull' ? b.u : 1 - b.u); else { const y = -0.24 * (b.beat === 'pull' ? smooth(0, 1, b.u) : 1 - b.u); nudge(w.spot.left, w, 'left', 0, y, 0); if (w.spot.right !== w.spot.left) nudge(w.spot.right, w, 'right', 0, y, 0) } }),
  plate: on('plate', text`[use] at a plate in the floor: with his foot.`, { press: 0.16, back: 0.1 }, (b, w) => { if (b.at('press')) heave(b, 'press', 0.8); w.moves(b.beat === 'press' ? b.u : 1 - b.u) }, { hands: 0 }),
  drawer: on('drawer', text`[use] at a drawer or a cupboard.`, { pull: 0.32, rest: 0.1 }, (b, w) => { if (b.at('pull')) heave(b, 'pull', 0.35); w.moves(b.beat === 'pull' ? smooth(0, 1, b.u) : 1) }),
  chest: on('chest', text`[use] at a chest: both hands on its lid.`, { lift: 0.5, rest: 0.05 }, (b, w) => { const k = b.beat === 'lift' ? smooth(0, 1, b.u) : 1; if (b.at('lift')) heave(b, 'heave', 0.6); w.moves(k); if (k > 0.55) w.lets(b) /* it falls open by itself */ }),
  take: on('take', text`[use] at something small.`, { grab: 0.07, home: 0.16 }),
  put: on('put', text`[use] where something belongs.`, { set: 0.12, home: 0.1 }),
  work: on('work', text`[use] where there is work: both hands are busy.`, { do: 0.5, rest: 0.05 }, (b, w) => {
    long(b, w, 'do'); const t = w.t * 9, r = 0.05; nudge(w.spot.left, w, 'left', r * Math.sin(t), 0, r * Math.cos(t)); if (w.spot.right !== w.spot.left) nudge(w.spot.right, w, 'right', r * Math.sin(t + 2.4), 0, r * Math.cos(t + 2.4))
  }),
  read: on('read', text`[use] at something to read.`, { read: 0.35 }),
  knock: on('knock', text`hero.do('knock', door): three times.`, { one: 0.14, two: 0.14, three: 0.14, rest: 0.08 }, (b, w) => {
    const { out } = w.spot.left, k = b.beat === 'rest' ? 1 : Math.sin(Math.PI * b.u) * 0.09; if (b.at('one') || b.at('two') || b.at('three')) 'knock' in w.e ? (w.e as Door).knock(b.e) : b.e.g.sfx?.('impact_wood', { at: w.e, volume: 0.4, pitch: 1.25 }); for (const s of ['left', 'right'] as const) nudge(w.spot[s], w, s, out.x * k, out.y * k, out.z * k)
  }),
  // Nobody is touched: a hand goes up while he turns to whom he talks to.
  talk: { of: 'go', like: 'stand', say: text`[use] at somebody.`, hands: 1, legs: 1, beats: { hi: 0.55 }, cut: LIGHT, when: finds('talk'), begin: (b: Body) => { takes(b); b.lead = undefined; b.work!.does() }, step: () => {}, end: leaves, look: { stance: 'hello', part: 'arm', side: 'hand', palm: 'loose' } },

  // ---- doors ----
  // By itself, or with the button: his hand is on the leaf as he comes, and that keeps ahead of him.
  door: { of: 'go', like: 'run', say: text`Run at a door. If it does not open by itself: [use].`, starts: { use: 'ground' }, hands: 1, legs: 1, beats: { reach: 0.14, push: 0.5, rest: 0.3 }, cut: LIGHT, when: (b: Body) => finds('door')(b) ?? ('latch' in (b.found as Work).e || (b.found as Work).o.run ? undefined : 'it is no door'), begin: takes, step: through, end: leaves, look: {} },
  set_down: later, push: later, burst: later,
}
/** Through a door. What has no hinges goes by itself; the hand is on it as long as it can be. */
function through(b: Body): string | void {
  const w = b.work!, d = w.e as Door, there = onIt(b, 'push'); if (there === '' || !('latch' in d)) return there === '' ? '' : undefined; if (!there) return
  if (b.at('push') && d.locked) { d.rattle(0.4); heave(b, 'press', 0.4) } if (d.locked) return b.t > 0.6 ? '' : undefined
  if (b.speed > 0.4 && d.swings) { d.pushedBy(b.e); if (!d.behind(b.e) && b.beat === 'push') b.now.t -= STEP } if (d.depth(b.e) > 0.2 || clamp(d.t) > 0.75) return ''
}
