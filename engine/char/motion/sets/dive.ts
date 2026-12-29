// Head first through the air, along the ground, and up again without a stop. Package 5; row 13.
import { clamp, lerp, smooth } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { enjoys, every, push, sound, strains } from '../airs'
import type { Body } from '../body'
import { HELP } from '../law'
import type { MoveSet } from '../move'

/** A landing at this speed is one for hands and shoulders, not for the belly: m/s. */
const STEEP = 14.5
/** Head first he goes where the stick points, from a stand and out of a crash all the way. A little aside costs nothing; the further round, the less is left of what he had, down to what a dive gives by itself. Without the stick it is the way he goes, wherever he looked. */
function aims(b: Body) {
  const { pad: { way, push, turn }, vel: v } = b; if (push > 0.3) { const own = b.speed, s = lerp(own, Math.min(own, 1.44 * b.run), smooth(0.5, 1.6, Math.abs(turn))); v.x = way.x * s; v.z = way.z * s } b.yaw = b.course
}
export const dive: MoveSet = {
  dive: { of: 'dive', like: 'fall', say: text`[roll] in the air, at a sprint, or chest-deep in water.`,
    starts: { roll: ['air', 'ground'] }, when: (b: Body) => b.on === 'air' ? b.once() ? undefined : 'once in a flight' : b.pad.willing || b.sunk > 0.5 * b.h && b.ways.dives /* where he would have to roll under water */ ? undefined : !b.sprints /* what he asks for counts, not what a roll or a dash has left him */ || b.speed <= 1.1 * b.run ? 'without a sprint: a roll' : b.around.steps(0.3) ? 'steps before him: a roll' : undefined,
    gain: 0.22, least: 1.44, air: 0.15, tall: 0.55, then: { land: 'belly', wall: 'bonk' }, cut: { world: 0.1 },
    begin: (b: Body) => { if (b.flows) { aims(b); b.armed = false /* out of the cloth he dives, though the button for that is still down */ } b.vel.y = b.on === 'air' ? 0.35 * Math.max(b.vel.y, 0) + 3.4 : 4.6; b.whole = b.flows; sound(b, 'dive'); if (b.on === 'ground') push(b) },
    // From high up nobody falls on his belly: he goes on over his shoulders. A wall that has stopped him sets him upright, one that he brushes turns him along it.
    step: (b: Body) => { if (b.m.wall && b.t > 1.5 * STEP) { if (b.speed < 0.4 * b.run) return ''; b.yaw = b.course }
      // A jump pressed just before the ground is meant for it: it rolls him out.
      if ((b.around.landing()?.t ?? 9) < HELP.patient) b.pad.shuts('jump'); b.fly(0.15); if (b.flows) b.yaw = b.course; return b.m.grounded && b.hard >= 1 ? 'roll_on' : undefined },
    // He lies along his path, flat on the air after a while, and pulls up out of it before the ground, unless he comes so fast that his hands have to meet it first.
    look: { effort: 'yah', face: strains, stance: 'dive', tilt: (c, o) => {
      const L = c.landing, v = c.vel, path = clamp(Math.atan2(-v.y, Math.max(5, Math.sqrt(v.x * v.x + v.z * v.z))), -0.5, 0.7) * (1 - 0.72 * smooth(0.5, 1.1, c.body.t)), near = L ? 1 - smooth(0, 0.3, L.t) : 0
      // The hips are already almost level with the slide when the hands touch.
      if (L && L.speed <= STEEP) o.up = -0.68 * (1 - smooth(0, 0.19, L.t))
      o.x = path + ((L && L.speed > STEEP ? 0.62 : 0) - path) * near
    }, palm: 'flat', feet: 'free' } },
  belly: { of: 'dive', like: 'slide', on: 'down', say: text`A dive ends in it. Hold the stick: you roll out of it running.`,
    tall: 0.35, middle: [0.24, 0.11, 0.07], beats: { down: 0.12, on: Infinity }, open: 'on', nums: { grip: 15 }, cut: { jump: 0, roll: 0, world: false },
    begin: (b: Body) => { sound(b, 'skim', clamp(b.speed / 14, 0.2, 0.65)); b.e.player?.input.rumble(0.3, 0.09) },
    // With his head under water he does not wait until he lies still.
    step: (b: Body) => { const under = b.sunk > 0.25 * b.h; b.glide(b.n.grip + (under ? 10 : 0), 0.3); if (every(b, 0.05) && b.speed > 2) b.e.g.fx?.('step', b.pos, { amount: 0.9 }); return b.beat === 'on' && b.pad.push > 0.3 ? 'roll_on' : b.speed < 0.8 || under && b.beat === 'on' ? 'belly_up' : undefined }, then: { left: 'fall' },
    look: { stance: 'belly', palm: 'flat', feet: 'free' } },
  // Nobody hurries him: on his hands, one foot under him, and up.
  belly_up: { of: 'dive', like: 'crouch', on: 'down', say: text`A dive that has come to rest: he gets on his feet.`, tall: 0.5, middle: [0.11, 0.5, 0.54], beats: { hands: 0.17, foot: 0.37 }, open: 'foot', cut: { jump: 0, roll: 0, world: false },
    step: (b) => { b.glide(30, 0.3); return b.beat === 'hands' && b.pad.push > 0.3 ? 'roll_on' : undefined }, then: { left: 'fall' }, look: { stance: 'belly_up', palm: 'flat', feet: 'free' } },
  roll_on: { of: 'dive', like: 'dash', say: text`A dive ends in it if you hold the stick.`, starts: { roll: 'down' }, after: { belly: [9, 0], belly_up: [9, 0] }, least: 1.15, tall: 0.5, safe: [0, 0.3], beats: { over: 0.34, up: 0.09 }, open: 'up', cut: { jump: 0.26, roll: 0.26 },
    begin: (b: Body) => b.ways.rolls?.(b), step: (b) => b.glide(b.pad.push > 0.3 ? 0 : 12, 0.4), then: { left: 'fall' },
    look: { stance: 'tumble', palm: 'flat', join: 0.15, feet: 'free' } },
  // Both hands push, and one turn brings him on his feet at the speed he has.
  roll_out: { of: 'dive', like: 'jump', say: text`[jump] while he slides on his belly.`, starts: { jump: 'down' }, after: { belly: [9, 0], belly_up: [9, 0] }, rise: 0.4, air: 0.6, tall: 0.6, then: { land: 'go' }, begin: (b: Body) => { b.e.skills.flips++; push(b); sound(b, 'flip', 0.35, 1.25) },
    look: { effort: 'hah', face: enjoys, stance: 'flip', turn: { axis: 'x', rounds: 0.75, by: 0.84 }, tilt: (_c, o, u) => { o.x = Math.PI / 2; o.up = -0.8 * (1 - smooth(0, 0.42, u)) } } },
}
