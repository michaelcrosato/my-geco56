// Head first through the air, along the ground, and up again without a stop. Package 5; row 13.
import { clamp, smooth } from '../../../core/math'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import type { MoveSet } from '../move'

/** A landing at this speed is one for hands and shoulders, not for the belly: m/s. */
const STEEP = 14.5
export const dive: MoveSet = {
  dive: { of: 'dive', like: 'fall', say: text`[roll] in the air, or at a sprint.`,
    starts: { roll: ['air', 'ground'] }, when: (b) => b.on === 'air' ? b.once() ? undefined : 'once in a flight' : b.speed > 1.1 * b.run ? undefined : 'slower: a roll',
    gain: 0.22, least: 1.44, air: 0.15, tall: 0.55, then: { land: 'belly', wall: 'bonk' }, cut: { world: 0.1 },
    begin: (b: Body) => { b.vel.y = b.on === 'air' ? 0.35 * Math.max(b.vel.y, 0) + 3.4 : 4.6; b.whole = b.flows },
    // From high up nobody falls on his belly: he goes on over his shoulders.
    step: (b: Body) => { b.fly(0.15); return b.m.grounded && b.hard >= 1 ? 'roll_on' : undefined },
    // He lies along his path, flat on the air after a while, and pulls up out of it before the ground, unless he comes so fast that his hands have to meet it first.
    look: { stance: 'dive', tilt: (c, o) => {
      const L = c.landing, v = c.vel, path = clamp(Math.atan2(-v.y, Math.max(5, Math.sqrt(v.x * v.x + v.z * v.z))), -0.5, 0.7) * (1 - 0.72 * smooth(0.5, 1.1, c.body.t)), near = L ? 1 - smooth(0, 0.3, L.t) : 0; o.x = path + ((L && L.speed > STEEP ? 0.62 : 0) - path) * near
    }, palm: 'flat', feet: 'free' } },
  belly: { of: 'dive', like: 'slide', on: 'down', say: text`A dive ends in it. Hold the stick: you roll out of it running.`,
    tall: 0.35, beats: { down: 0.12, on: Infinity }, open: 'on', nums: { grip: 15 }, cut: { jump: 0, roll: 0, world: false },
    step: (b) => { b.glide(b.n.grip, 0.3); return b.beat === 'on' && b.pad.push > 0.3 ? 'roll_on' : b.speed < 0.8 ? 'go' : undefined }, then: { left: 'fall' },
    look: { stance: 'belly', palm: 'flat', feet: 'free' } },
  roll_on: { of: 'dive', like: 'dash', say: text`A dive ends in it if you hold the stick.`, least: 1.15, tall: 0.5, safe: [0, 0.3], beats: { over: 0.34, up: 0.09 }, open: 'up', cut: { jump: 0.26, roll: 0.26 },
    begin: (b: Body) => b.ways.rolls?.(b), step: (b) => b.glide(b.pad.push > 0.3 ? 0 : 12, 0.4), then: { left: 'fall' },
    look: { stance: 'ball', turn: { axis: 'x', rounds: 0.75, by: 0.94 }, tilt: (c, o) => { const x = Math.min(1, c.body.t / c.body.seconds); o.x = Math.PI / 2; o.up = (-0.94 + 0.14 * smooth(0, 0.15, x)) * (1 - smooth(0.52, 0.86, x)) }, feet: 'free' } },
  // Both hands push, and one turn brings him on his feet at the speed he has.
  roll_out: { of: 'dive', like: 'jump', say: text`[jump] while he slides on his belly.`, starts: { jump: 'down' }, after: { belly: [9, 0] }, rise: 0.4, air: 0.6, tall: 0.6, then: { land: 'go' },
    look: { stance: 'flip', turn: { axis: 'x', rounds: 0.75, by: 0.84 }, tilt: (_c, o, u) => { o.x = Math.PI / 2; o.up = -0.8 * (1 - smooth(0, 0.42, u)) } } },
}
