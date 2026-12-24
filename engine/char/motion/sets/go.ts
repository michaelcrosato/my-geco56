// What everybody can do without a word in skills: go, skid, jump, fall, land, roll, dash, crouch. Package 4; rows 1 to 8 of the plan.
import { later, type MoveSet } from '../move'

export const go: MoveSet = {
  go: later, skid: later, jump: later, fall: later, air_jump: later, toes: later, land_roll: later, land_hard: later, dash: later, crouch: later,
  roll: { of: 'go', like: 'dash', say: '[roll] on the ground.',
    starts: { roll: ['ground', 'down'] }, least: 1.15, tall: 0.5, safe: [0, 0.38], beats: { over: 0.22, foot: 0.16, up: 0.07 }, open: 'up', cut: { jump: 'foot' },
    step: (b) => b.glide(b.pad.push ? 0 : 12, 0.4), then: { left: 'fall' },
    look: { clip: 'roll', cut: { over: [0.4, 0.55], foot: [0.55, 0.78], up: [0.78, 1] }, hips: 'clip', feet: 'free' } },
}
