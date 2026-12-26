// Head first through the air, along the ground, and up again without a stop. Package 5; row 13.
import { clamp, smooth } from '../../../core/math'
import { t as text } from '../../../ui/lines'
import { later, type MoveSet } from '../move'

export const dive: MoveSet = {
  dive: { of: 'dive', like: 'fall', say: text`[roll] in the air, or at a sprint.`,
    starts: { roll: ['air', 'ground'] }, when: (b) => b.on === 'air' ? b.once() ? undefined : 'once in a flight' : b.speed > 1.1 * b.run ? undefined : 'slower: a roll',
    gain: 0.22, least: 1.44, air: 0.15, tall: 0.55, then: { land: 'belly', wall: 'bonk' }, cut: { world: 0.1 },
    begin: (b) => { b.vel.y = b.on === 'air' ? 0.35 * Math.max(b.vel.y, 0) + 3.4 : 4.6 },
    // He lies along his path, and pulls up out of it before the ground.
    look: { stance: 'dive', tilt: (c, o) => { const L = c.landing; o.x = clamp(Math.atan2(-c.vel.y, Math.max(5, Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z))), -0.5, 0.7) * (L ? smooth(0, 0.3, L.t) : 1) }, palm: 'flat', feet: 'free' } },
  belly: { of: 'dive', like: 'slide', on: 'down', say: text`A dive ends in it. Hold the stick: you roll out of it running.`,
    tall: 0.35, beats: { down: 0.12, on: Infinity }, open: 'on', nums: { grip: 15 }, cut: { jump: 0, roll: 0, world: false },
    step: (b) => { b.glide(b.n.grip, 0.3); return b.beat === 'on' && b.pad.push > 0.3 ? 'roll' : b.speed < 0.8 ? 'go' : undefined }, then: { left: 'fall' },
    look: { stance: 'belly', palm: 'flat', feet: 'free' } },
  roll_out: later,
}
