// The jumps of somebody who enjoys himself. Package 5; rows 9 to 12.
import { smooth, wrapAngle } from '../../../core/math'
import { t as text } from '../../../ui/lines'
import { enjoys, every, gust, push, sound } from '../airs'
import type { Body } from '../body'
import { HELP } from '../law'
import type { HeroMove, MoveSet } from '../move'
import { FREE } from './go'

/** Whoever has jumped has one jump less for the air. */
const leaps = (b: Body) => { b.jumps = b.e.jumps - 1 }
const can = (b: Body) => !(b.e.jumpHeight > 0) ? 'he cannot jump' : b.on === 'ground' || b.off < HELP.coyote ? undefined : 'he is in the air'
/** Leaps after which the next one of a chain goes higher, if it comes at once. */
const CHAIN: HeroMove['after'] = Object.fromEntries(['jump', 'air_jump', 'wall_kick', 'sideflip', 'backflip', 'long', 'stomp', 'spin_jump', 'pound_jump', 'roll_out'].map((n) => [n, [0, HELP.chain]]))

/** They draw rings on the air as he goes round. */
const HANDS = ['handL', 'handR'] as const

export const tricks: MoveSet = {
  double: { of: 'tricks', like: 'jump', say: text`[jump] again as soon as you land.`, starts: { jump: ['ground', 'air'] }, after: CHAIN, rise: 1.35, tap: true, air: 1, when: can, begin: (b: Body) => { leaps(b); push(b) },
    look: { effort: 'hah', face: enjoys, stance: 'bound', side: 'foot' } },
  triple: { of: 'tricks', like: 'jump', say: text`And a third time, at a run.`, starts: { jump: ['ground', 'air'] }, after: { double: [0, HELP.chain] }, rise: 1.9, air: 0.6, when: (b: Body) => can(b) ?? (b.speed < 0.5 * b.run && !b.pad.willing ? 'too slow' : undefined), begin: (b: Body) => { leaps(b); b.e.skills.flips++; push(b, 1.5); sound(b, 'flip'); b.body.take = b.speed > 1.25 * b.run ? 2 : b.body.take % 2 },
    // Rolled up, the next time stretched and once round himself as well, and out of a sprint twice.
    look: { effort: 'yah', face: enjoys, stance: 'flip', turn: { axis: 'x', rounds: 1, from: 0.1, by: 0.9 }, also: [{ stance: 'arrow', side: 'turn', turn: { axis: 'x', rounds: 1, from: 0.04, by: 0.84 }, tilt: (c, o, u) => { o.round = (c.body.side ? 2 : -2) * Math.PI * smooth(0.14, 0.72, u) } }, { turn: { axis: 'x', rounds: 2, from: 0.06, by: 0.92 } }] } },
  backflip: { of: 'tricks', like: 'jump', say: text`Stand still, hold [crouch] and [jump].`, starts: { jump: 'ground' }, rise: 1.75, air: 0.5,
    when: (b: Body) => can(b) ?? (!b.e.crouching && !b.pad.down('crouch') ? 'he does not crouch' : b.speed > 0.25 * b.run && !b.pad.willing ? 'he does not stand still' : undefined),
    begin: (b: Body) => { leaps(b); const a = b.yaw, v = -0.5 * b.run; b.vel.x = Math.sin(a) * v; b.vel.z = Math.cos(a) * v; b.e.skills.flips--; push(b); sound(b, 'flip') },
    // He goes on looking where he looked.
    step: (b) => { const { yaw } = b; b.fly(0.5); b.yaw = yaw },
    look: { effort: 'yah', face: enjoys, stance: 'flip', turn: { axis: 'x', rounds: -1 }, also: [{ stance: 'arrow' }] } },
  // From a skid he leaps the way the stick points, over his back, and looks round while he flies.
  sideflip: { of: 'tricks', like: 'jump', say: text`Run, throw the stick back and [jump] while he skids.`, starts: { jump: ['ground', 'air'] }, after: { skid: [9, HELP.chain] }, keep: 0, least: 0.8, rise: 1.65, air: 0.6,
    when: (b: Body) => can(b) ?? (b.body.name === 'whirl' ? 'he whirls' : b.pad.push < 0.3 && !b.pad.willing ? 'the stick is at rest' : undefined),
    begin: (b: Body) => { leaps(b); const { way, push: far } = b.pad, s = b.speed, a = b.yaw; b.vel.x = (far < 0.3 ? -Math.sin(a) : way.x) * s; b.vel.z = (far < 0.3 ? -Math.cos(a) : way.z) * s; b.e.skills.flips++; push(b, 1.5); sound(b, 'flip', 0.5, 1.08) },
    look: { effort: 'hah', face: enjoys, stance: 'flip', side: 'turn', turn: { axis: 'x', rounds: 1, from: 0.06, by: 0.88 }, tilt: (c, o, u) => { const off = wrapAngle(c.body.way - c.yaw), bump = smooth(0, 0.35, u) * (1 - smooth(0.55, 0.88, u)); o.y = off; o.round = (c.body.side ? 1 : -1) * Math.PI / 2 * (1 - Math.abs(off) / Math.PI) * bump - off } } },
  // On the ground he goes on as he went, in the air it holds him up once.
  whirl: { of: 'tricks', like: 'run', say: text`Turn the stick once round, quickly.`, starts: { world: ['ground', 'air'] }, cut: FREE, beats: { round: 0.45 }, nums: { lift: 0.5 },
    when: (b: Body) => b.pad.whirl < 0.9 /* no thumb closes a ring */ ? 'the stick does not go round' : b.on !== 'air' ? undefined : b.body.name === 'spin_jump' ? 'he whirls already' : b.once() ? undefined : 'once in a flight',
    begin: (b: Body) => { b.pad.unwind(); if (b.on === 'air') { b.vel.y = Math.max(b.vel.y, b.n.lift * b.m.rise(b.e.jumpHeight)); b.fell = 0 } gust(b); sound(b, 'whirl') },
    // As long as the stick goes round he does too, without a stop between.
    step: (b: Body) => { b.go(); return b.u > 0.97 && b.pad.whirl > 0.7 && b.on === 'ground' ? 'whirl' : undefined },
    look: { stance: 'whirl', join: 0.16, side: 'turn', turn: { axis: 'y', rounds: -2, by: 1, even: true }, feet: 'free', wind: HANDS } },
  spin_jump: { of: 'tricks', like: 'jump', say: text`[jump] while he whirls: he comes down slowly.`, starts: { jump: ['ground', 'air'] }, after: { whirl: [9, 0.1] }, rise: 1.25, air: 1, nums: { sink: 0.5, seconds: 1.3 },
    when: can, begin: (b: Body) => { leaps(b); push(b, 1.5); gust(b); sound(b, 'whirl', 0.5, 1.15) },
    step: (b: Body) => { b.fly(1); if (every(b, 0.5)) sound(b, 'whirl', 0.25, 1.05); const most = -b.n.sink * b.m.rise(b.e.jumpHeight); if (b.t < b.n.seconds && b.vel.y < most) { b.vel.y = most; b.fell = most } },
    look: { effort: 'hah', face: enjoys, stance: 'twirl', side: 'turn', turn: { axis: 'y', rounds: -3, by: 0.96, even: true }, wind: HANDS } },
  long: { of: 'tricks', like: 'jump', say: text`Run, press [crouch], then [jump] at once.`,
    starts: { jump: ['ground', 'air'] }, when: (b: Body) => can(b) ?? (b.body.name !== 'slide' && b.pad.since('crouch') > 0.3 ? 'no crouch just before' : b.speed < 0.7 * b.run && !b.pad.willing ? 'too slow' : b.around.low() ? 'there is something above him' : undefined),
    keep: 1.12, least: 1.64, rise: 0.85, air: 0.3, then: { land: 'go', wall: 'bonk' }, begin: (b: Body) => { leaps(b); push(b, 1.6); sound(b, 'leap') },
    look: { effort: 'yah', face: enjoys, stance: 'stride', side: 'foot', tilt: (_c, o, u) => { o.x = 0.3 * (1 - smooth(0.5, 0.95, u)) } } },
}
