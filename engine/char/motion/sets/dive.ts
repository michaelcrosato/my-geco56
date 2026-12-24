// Head first through the air, along the ground, and up again without a stop. Package 5; row 13.
import { later, type MoveSet } from '../move'

export const dive: MoveSet = {
  dive: { of: 'dive', like: 'fall', say: '[roll] in the air, or at a sprint.',
    starts: { roll: ['air', 'ground'] }, when: (b) => b.on === 'air' ? b.once() ? undefined : 'once in a flight' : b.speed > 1.1 * b.run ? undefined : 'slower: a roll',
    gain: 0.22, least: 1.44, air: 0.15, tall: 0.55, then: { land: 'belly', wall: 'bonk' }, cut: { world: 0.1 },
    begin: (b) => { b.vel.y = b.on === 'air' ? 0.35 * Math.max(b.vel.y, 0) + 3.4 : 4.6 },
    look: { clip: 'roll', cut: [0.16, 0.33], by: 'rise', hips: 'level', tilt: (c, o) => { o.x = -0.09 * c.vel.y }, palm: 'flat', feet: 'free' } },
  belly: { of: 'dive', like: 'slide', on: 'down', say: 'A dive ends in it. Hold the stick: you roll out of it running.',
    tall: 0.35, beats: { down: 0.12, on: Infinity }, open: 'on', nums: { grip: 15 }, cut: { jump: 0, roll: 0, world: false },
    step: (b) => { b.glide(b.n.grip, 0.3); return b.beat === 'on' && b.pad.push > 0.3 ? 'roll' : b.speed < 0.8 ? 'go' : undefined }, then: { left: 'fall' },
    look: { stance: 'belly', palm: 'flat', feet: 'free' } },
  roll_out: later,
}
