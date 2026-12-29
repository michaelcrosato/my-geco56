// How bodies hold themselves on a way, so that it can be read from behind and at full speed: a stumble throws all of them forward, a beam throws them back, on a rail
// they fight for balance, whoever flies lies in the air. People and heroes of a game's own do it with moves (char/motion), which the way leads; creatures with curves.
import { clamp } from '../../core/math'
import { MOVES, type MoveDef } from '../../char/creature-moves'
import type { Cue } from '../../char/motion/cue'
import { moveNamed, type HeroMove, type MoveLook } from '../../char/motion/move'
import { STANCES, type Posture, type Stance } from '../../char/motion/stances'

/** Seconds that a stumble is seen. */ export const TRIP = 0.62
const { PI, sin, sqrt, exp, min, max } = Math
type Size = Parameters<Stance>[1]
/** Up and down once in so many seconds. */ const wave = (t: number, seconds: number, late = 0) => sin((t - late) / seconds * 2 * PI)
/** Comes within so many seconds, stays, and goes until the end. */ const pulse = (t: number, on: number, from: number, end: number) => clamp(t / on) * (1 - clamp((t - from) / (end - from)))
const lean = (turn: number) => clamp(0.16 * turn, -0.5, 0.5), pace = (v: { x: number; z: number }) => sqrt(v.x * v.x + v.z * v.z)

// ---- people ----
/** Poses that only a way needs: they are added when the first run begins. */
export function poses() {
  if (STANCES.way_ski) return
  // His feet hurry after him, so many metres apart and that high, as long as he has lost his balance.
  const hurries = (s: Posture, b: Size, t: number, far: number, high: number) => { const f = t / 0.27 * 2 * PI, x = Math.cos(f), y = sin(f); s.footL(0.75 * b.wide, max(0, -y) * high * b.hip, far * x * b.hip).soleL(max(0, -y) * 0.7).kneeL(0.1, 0, 1).footR(-0.75 * b.wide, max(0, y) * high * b.hip, -far * x * b.hip).soleR(max(0, y) * 0.7).kneeR(-0.1, 0, 1) }
  // His toes are caught: his arms go round to find his balance again.
  STANCES.way_trip = (s, b, c) => { const t = c.body.t, k = pulse(t, 0.08, 0.34, TRIP), w = 19 * t; s.hips(0, -0.1 * b.hip, 0).body(0.12); hurries(s, b, t, 0.5, 0.3); s.chest(0.2 + 0.35 * k, 0.3 * k * sin(w)).head(-0.45 * k, 0.2 * k * sin(w)); s.armL(0.75, 0.15 + 0.75 * k * sin(w), 0.2 + 0.55 * k * Math.cos(w)).armR(-0.75, 0.15 - 0.75 * k * sin(w), 0.2 - 0.55 * k * Math.cos(w)).elbowL(1, -0.4, -0.3).elbowR(-1, -0.4, -0.3) }
  // His head has met something: it stays behind, and his arms fly up.
  STANCES.way_bump = (s, b, c) => { const t = c.body.t, k = pulse(t, 0.05, 0.3, TRIP); s.hips(0, -0.12 * b.hip, 0.06 * b.hip * k).body(-0.1 * k); hurries(s, b, t, 0.42, 0.34); s.chest(0.1 - 0.55 * k, 0.15 * k * sin(16 * t)).head(-0.75 * k, 0, 0.35 * k * sin(13 * t)); s.armL(0.62, 0.2 + 0.7 * k, 0.5).armR(-0.62, 0.2 + 0.6 * k, 0.5).elbowL(1, -0.5, -0.3).elbowR(-1, -0.5, -0.3) }
  // Sideways on a rail: his arms and his hips work against each other all the time.
  STANCES.way_rail = (s, b, c) => {
    const t = c.body.t, v = wave(t, 1.05), w = wave(t, 1.05, 0.14), q = wave(t, 0.43), give = pulse(t, 0.1, 0.12, 0.4)
    s.hips((-0.13 * v + 0.02 * q) * b.hip, (-0.3 + 0.045 * wave(t, 0.52) - 0.12 * give) * b.hip, 0).body(0.2 + 0.06 * q, -1.05, 0.2 * v).chest(0.24 + 0.1 * give, -0.6, -0.42 * w).head(0, -0.15, 0.22 * v); s.armL(0.84, 0.2 + 0.55 * w, 0.3 - 0.2 * v).armR(-0.84, 0.3 - 0.55 * w, -0.25 - 0.2 * v).elbowR(0, -1, -0.2).elbowL(0, -1, 0.2)
    s.footL(0, 0, 0.46 * b.hip).soleL(0, -0.75).kneeL(-0.6, 0, 1).footR(0, 0, -0.42 * b.hip).soleR(0, -1.35).kneeR(-1, 0, -0.35)
  }
  // Knees bent, over his skis, poles under his arms; the faster, the smaller he makes himself.
  STANCES.way_ski = (s, b, c) => {
    const t = c.body.t, k = min(1, max(0, (pace(c.vel) - 13) / 9)) * 0.8 + (c.tall < 0.9 ? 0.6 : 0), q = lean(c.turn), v = 0.012 * wave(t, 0.7) + 0.006 * wave(t, 0.23)
    s.hips(0, (-0.24 - 0.14 * k + v) * b.hip, -0.14 * b.hip).body(0.34 + 0.34 * k, 0, -0.8 * q).chest(0.24 + 0.22 * k, 0.25 * q, 0.3 * q).head(-0.36 - 0.42 * k, 0, 0.4 * q); s.footL(0.62 * b.wide, 0, 0.06 * b.hip + 0.2 * q * b.hip).soleL(0, 0).footR(-0.62 * b.wide, 0, 0.06 * b.hip - 0.2 * q * b.hip).soleR(0, 0).kneeL(0.05, 0, 1).kneeR(-0.05, 0, 1)
    s.armL(0.34, -0.5 + 0.25 * k + 0.4 * q, 0.62).elbowL(0.7, -0.8, -0.5).armR(-0.34, -0.5 + 0.25 * k - 0.4 * q, 0.62).elbowR(-0.7, -0.8, -0.5)
  }
  // Sideways on a board, low, the arms for balance.
  STANCES.way_board = (s, b, c) => {
    const t = c.body.t, q = lean(c.turn), v = wave(t, 0.9), low = c.tall < 0.9 ? 0.25 : 0; s.hips(0, (-0.24 - low + 0.015 * v) * b.hip, 0).body(0.16, -1.1, -0.9 * q).chest(0.2, -0.6, -0.3 * q).head(0.04, -0.15 - 0.3 * q); s.armL(0.86, 0.05 + 0.5 * q + 0.08 * v, 0.4).armR(-0.86, 0.1 - 0.5 * q - 0.08 * v, -0.3).elbowR(0, -1, -0.2).elbowL(0, -1, 0.2)
    s.footL(0, 0, 0.42 * b.hip).soleL(0, -0.95).kneeL(-0.6, 0, 1).footR(0, 0, -0.4 * b.hip).soleR(0, -1.3).kneeR(-1, 0, -0.35)
  }
  // On his knees, a paddle in both hands, dipped on the side to which he steers.
  STANCES.way_raft = (s, b, c) => {
    const t = c.body.t, q = clamp(c.turn * 0.5, -1, 1), p = wave(t, 0.85), r = 0.5 + 0.5 * wave(t, 0.85, 0.2), d = q >= 0 ? 1 : -1; s.hips(0, -0.5 * b.hip, -0.02 * b.hip).body(0.12 + 0.16 * r, 0.2 * d * p, -0.12 * q).chest(0.16 + 0.12 * r, 0.35 * d * p).head(-0.16, -0.3 * d * p); s.footL(0.9 * b.wide, 0.06 * b.hip, -0.42 * b.hip).soleL(1.2, 0).kneeL(0.4, -0.4, 1).footR(-0.9 * b.wide, 0.06 * b.hip, -0.42 * b.hip).soleR(1.2, 0).kneeR(-0.4, -0.4, 1)
    s.armL(0.35 + 0.25 * d, -0.35 + 0.25 * p, 0.6 - 0.2 * p).elbowL(0.8, -0.8, -0.2).armR(-0.35 + 0.25 * d, -0.35 - 0.25 * p, 0.6 + 0.2 * p).elbowR(-0.8, -0.8, -0.2)
  }
}

type Tilt = NonNullable<MoveLook['tilt']>
const look = (name: string, o: Partial<MoveLook> = {}): MoveLook => ({ ...moveNamed(name)!.look, ...o }), hop = (t: number, high: number) => high * sin(PI * clamp(t / 0.36))
/** All of him goes over his feet, sways, and makes a hop of it. */ const pitched: Tilt = (c, o) => { const t = c.body.t; o.x = 0.62 * pulse(t, 0.12, 0.24, TRIP); o.z = 0.3 * sin(12 * t) * exp(-3 * t); o.up = hop(t, 0.34) }
/** Thrown back. */ const thrown: Tilt = (c, o) => { const t = c.body.t; o.x = -0.5 * pulse(t, 0.07, 0.2, 0.5); o.z = 0.16 * sin(11 * t) * exp(-3 * t); o.up = hop(t, 0.16) }
/** Pushed to one side: d is -1 for his left. */ const shoved = (d: number): Tilt => (c, o) => { const t = c.body.t; o.z = d * 0.62 * pulse(t, 0.08, 0.16, 0.55) - d * 0.12 * sin(14 * t) * exp(-4 * t); o.up = hop(t, 0.2) }
/** The ground shakes him. */ const shaken: Tilt = (c, o) => { const t = c.body.t; o.x = 0.03 * wave(t, 0.13); o.z = 0.075 * wave(t, 0.21) + 0.12 * clamp(c.turn * 0.4, -1, 1) }
/** Flat in the air, into every turn with one shoulder first. */ const flown: Tilt = (c, o) => { const t = c.body.t; o.x = 1.15 + 0.05 * wave(t, 1.4); o.z = 0.06 * wave(t, 1.9); o.round = clamp(-c.turn * 0.45, -0.8, 0.8) }
/** What each move of a way looks like: how it is made says feet.ts. */
export const LOOKS: Record<string, () => [like: HeroMove['like'], say: string, look: MoveLook, more?: Partial<HeroMove>]> = {
  way_run: () => ['run', 'Runs by himself. Swipe, or push the stick, to change lanes.', {}, { stride: true, starts: { world: ['ground', 'air', 'hold', 'water', 'down'] } }],
  way_leap: () => ['jump', 'Swipe up, push the stick up or press [jump].', look('long'), { on: 'air' }],
  way_flip: () => ['jump', 'Every fourth jump is a somersault.', { stance: 'flip', turn: { axis: 'x', rounds: 1, from: 0.08, by: 0.86 } }, { on: 'air' }],
  way_fall: () => ['fall', 'Runs off an edge.', look('fall'), { on: 'air' }],
  way_slam: () => ['fall', 'Swipe down in the air.', look('fall'), { on: 'air' }],
  way_slide: () => ['slide', 'Swipe down, or pull the stick back.', look('slide', { tilt: shaken })],
  way_roll: () => ['dash', 'Swipe down in the air: he rolls on.', look('roll'), { beats: { over: 0.22, foot: 0.1, up: 0.1 } }],
  way_rail: () => ['rail', 'Land on a rail.', look('rail', { stance: 'way_rail' }), { on: 'hold' }],
  way_wall: () => ['wall', 'Swipe towards a wall beside the way.', look('wall_run'), { on: 'hold' }],
  way_trip: () => ['run', 'Runs into something low.', { stance: 'way_trip', feet: 'free', face: 'shock', join: 0.12, tilt: pitched }, { stride: true, begin: (b) => b.jolt('trip', 1, b.vel) }],
  way_bump: () => ['run', 'Runs into something that hangs.', { stance: 'way_bump', feet: 'free', face: 'pain', join: 0.1, tilt: thrown }, { stride: true, begin: (b) => b.jolt('hit', 1, { x: -b.vel.x, y: 0, z: -b.vel.z }) }],
  way_left: () => ['run', 'Runs into the side of something: it throws him to his left.', { stance: 'way_trip', feet: 'free', face: 'pain', join: 0.1, tilt: shoved(-1) }, { stride: true }],
  way_right: () => ['run', 'The same, to his right.', { stance: 'way_trip', feet: 'free', face: 'pain', join: 0.1, tilt: shoved(1) }, { stride: true }],
  way_crash: () => ['fall', 'Runs into a wall.', look('bonk'), { on: 'air' }],
  way_down: () => ['crouch', 'It is over for him.', look('dazed'), { on: 'down', beats: { sit: 0.16, see: Infinity } }],
  way_drop: () => ['fall', 'Falls into a gap.', { face: 'shock', stance: 'whoops', feet: 'free' }, { on: 'air' }],
  way_caught: () => ['fall', 'Somebody is upon him.', look('pitched'), { on: 'air', beats: { over: 0.34 } }],
  way_flat: () => ['crouch', 'Somebody has him.', look('face_down'), { on: 'down', beats: { hit: 0.16, lie: Infinity } }],
  way_home: () => ['run', 'He is there.', {}, { stride: true }],
  way_fly: () => ['glide', 'Flies.', { stance: 'soar', feet: 'free', tilt: flown }, { on: 'air' }],
}
/** On something that carries him: upright, small, in the air, and off balance. */
export const RIDES = (stance: string): Record<string, () => [HeroMove['like'], string, MoveLook, Partial<HeroMove>?]> => ({
  way_ride: () => ['slide', 'Rides on something.', { stance, feet: 'free', join: 0.25 }],
  way_tuck: () => ['slide', 'Swipe down: he makes himself small on it.', { stance, feet: 'free', tilt: (_c: Cue, o) => { o.x = 0.28 } }, { tall: 0.6 }],
  way_hop: () => ['jump', 'Swipe up: he leaps with it.', { stance, feet: 'free', tilt: (c: Cue, o) => { o.x = c.vel.y * 0.03 } }, { on: 'air' }],
  way_rock: () => ['slide', 'It has hit something.', { stance, feet: 'free', face: 'shock', tilt: (c: Cue, o) => { const t = c.body.t, k = exp(-3.5 * t); o.x = 0.5 * k * sin(13 * t + 1); o.z = 0.55 * k * sin(17 * t); o.up = hop(t, 0.3) } }],
})

// ---- creatures ----
const UP = { m: '0 0 .1 1 .7 .5 1 0', et: '0 0 .1 -.8 .8 -.5 1 0', eo: '0 0 .08 .16 .7 .1 1 0' }, side = (d: number): MoveDef => ({ dur: 0.55, c: { ...UP, r: `0 0 .16 ${0.75 * d} .5 ${0.4 * d} .78 ${-0.16 * d} 1 0`, y: '0 0 .28 .16 .58 0 .75 .03 1 0', hr: `0 0 .2 ${-0.5 * d} .6 ${-0.2 * d} 1 0`, lr: '0 0 .14 2.3 .6 1.2 1 0', rr: '0 0 .14 2.3 .6 1.2 1 0', s: '0 0 .08 -.24 .24 .14 .58 -.14 .8 .04 1 0', e: '0 0 .15 -.9 .6 .7 1 0', t: '0 0 .2 .9 1 0' } }), wall = (d: number): MoveDef => ({ dur: 0.9, loop: true, c: { r: `~.05 2 0 ${-0.8 * d}`, hr: `0 ${0.35 * d}`, lr: '~.3 2 0 .8', rr: '~.3 2 .5 .8', e: '0 -.6', t: '~.3 2 0 .4', sm: '0 .8' } })
/** Their moves on a way. Angles in radians, heights in lengths of the body (creature-moves.ts). */
export const CURVES: Record<string, MoveDef> = {
  way_flip: { dur: 0.64, mid: true, c: { p: '0 0 .08 0 .88 6.283 1 6.283', s: '0 .1 .2 -.14 .8 -.1 1 .06', lp: '0 0 .2 1.5 .75 1.5 1 0', rp: '0 0 .2 1.5 .75 1.5 1 0', le: '0 0 .2 1.2 .75 1.2 1 0', re: '0 0 .2 1.2 .75 1.2 1 0', Ly: '0 0 .2 .08 .8 .08 1 0', Ry: '0 0 .2 .08 .8 .08 1 0', sm: '0 1', m: '0 .5' } },
  // Off with both arms up, his legs run on in the air, and he looks for the ground.
  way_leap: { dur: 0.72, hold: true, c: { p: '0 -.22 .35 -.06 .7 .16 1 .24', s: '0 .2 .25 .03 .6 -.07 1 .12', lr: '0 .5 .22 2.5 .6 1.9 1 1.1', rr: '0 .5 .22 2.5 .6 1.9 1 1.1', lp: '0 .9 .5 -.5 1 .8', rp: '0 -.6 .5 .9 1 -.3', Lz: '0 -.12 .4 .14 .7 -.03 1 .08', Rz: '0 .13 .4 -.12 .7 .05 1 .1', Ly: '0 0 .35 .07 .7 .05 1 0', Ry: '0 .05 .35 .02 .7 .08 1 0', e: '0 -.9 .45 0 1 .9', t: '0 -.6 .45 .2 1 1', hp: '0 -.2 .6 .05 1 .16', m: '0 .5 1 .3', sm: '0 1' } },
  way_roll: { dur: 0.42, mid: true, c: { p: '0 0 .06 .3 .86 6.283 1 6.283', y: '0 0 .15 -.14 .8 -.14 1 0', s: '0 -.3 .3 -.22 .8 -.24 1 .06', lp: '0 1.5 .8 1.5 1 0', rp: '0 1.5 .8 1.5 1 0', le: '0 1.2 .8 1.2 1 0', re: '0 1.2 .8 1.2 1 0', Ly: '0 .08 .8 .08 1 0', Ry: '0 .08 .8 .08 1 0', hp: '0 .4 .8 .4 1 0', sm: '0 .8' } },
  way_slide: { dur: 0.46, loop: true, c: { by: '~.012 2 0 -.15', bp: '~.05 2 0 -.66', br: '~.09 2 .2', hp: '~.05 2 .3 .5', lp: '0 -.7', rp: '~.3 2 0 1.4', lr: '0 .7', rr: '~.25 2 0 .8', Lz: '0 .22', Rz: '0 .12', Ly: '~.02 2 0 .04', Lp: '0 -.5', Rp: '0 -.3', e: '~.25 3 0 -.9', t: '~.35 2 0 .6', tw: '~.5 2 0', et: '0 .4', sm: '0 .8' } },
  way_rail: { dur: 1.05, loop: true, c: { w: '0 1.05', by: '~.03 2 0 -.09', bx: '~.05 1 .5', bp: '~.07 2 0 .22', br: '~.26 1 .1', r: '~.13 1 0', hw: '0 -.95', hr: '~.2 1 .5', hp: '0 -.1', lr: '~.7 1 0 1.35', rr: '~.7 1 .5 1.35', lp: '~.3 2 0', rp: '~.3 2 .5', le: '0 .2', re: '0 .2', Lz: '0 .11', Rz: '0 -.09', e: '~.35 2 0 -.5', t: '~.45 2 0 .5', tw: '~.6 1 0', m: '0 .35', sm: '0 1' } },
  way_wall_left: wall(-1), way_wall_right: wall(1),
  way_trip: { dur: TRIP, c: { ...UP, p: '0 0 .15 .6 .46 .5 .72 -.12 1 0', r: '0 0 .2 .36 .45 -.32 .7 .14 1 0', y: '0 0 .28 .22 .58 0 .74 .06 .88 0 1 0', hp: '0 0 .2 -.55 .55 -.35 1 0', lr: '0 0 .14 2.5 .32 1.3 .5 2.4 .7 1.4 1 0', rr: '0 0 .14 1.4 .32 2.5 .5 1.3 .7 2.2 1 0', s: '0 0 .08 -.22 .26 .16 .58 -.18 .76 .06 1 0', e: '0 0 .15 -1 .6 .9 1 0', t: '0 0 .2 1.1 .7 .4 1 0' } },
  way_bump: { dur: TRIP, eyes: 'dizzy', c: { p: '0 0 .12 -.58 .42 -.34 .72 .1 1 0', hp: '0 0 .09 -.75 .5 -.4 .8 .2 1 0', r: '0 0 .3 .2 .55 -.18 .8 .08 1 0', y: '0 0 .22 .1 .45 0 1 0', lr: '0 0 .14 1.9 .6 1.2 1 0', rr: '0 0 .14 1.9 .6 1.2 1 0', lp: '0 0 .14 1.5 .6 .6 1 0', rp: '0 0 .14 1.5 .6 .6 1 0', s: '0 0 .07 -.34 .22 .12 .5 -.1 1 0', m: '0 0 .1 .8 .7 .4 1 0', sm: '0 0 .1 -1 .8 -.6 1 0', e: '0 0 .12 -1 .6 .6 1 0' } },
  way_left: side(-1), way_right: side(1),
  way_crash: { dur: 0.5, hold: true, eyes: 'dead', c: { p: '0 0 .18 -.6 .7 -.4 1 -.32', y: '0 0 .3 .26 .74 0 .88 .05 1 0', hp: '0 0 .1 -.6 1 .2', lr: '0 0 .14 2.4 1 1.3', rr: '0 0 .14 2.4 1 1.3', s: '0 -.45 .14 .2 .5 0 .76 -.3 1 -.05', m: '0 .9 1 .5', sm: '0 -1', e: '0 -1', t: '0 1 1 .2', Lz: '0 0 .4 .14 1 .12', Rz: '0 0 .4 .14 1 .12' } },
  way_down: { dur: 1.2, loop: true, eyes: 'dizzy', c: { by: '~.006 1 0 -.1', bp: '~.1 1 .25', br: '~.17 1 0', hr: '~.3 1 .1', hp: '~.2 1 .35 .1', lr: '~.2 1 .5 .25', rr: '~.2 1 0 .25', Lz: '0 .14', Rz: '0 .14', Lp: '0 -.7', Rp: '0 -.7', m: '0 .3', sm: '0 -.5', e: '~.3 1 0 -.5' } },
  way_drop: { dur: 0.5, loop: true, c: { lr: '~.55 3 0 2.3', rr: '~.55 3 .5 2.3', Ly: '~.05 3 0 .05', Ry: '~.05 3 .5 .05', p: '~.14 1 0 .15', r: '~.12 1 .3', m: '0 1', et: '0 -1', eo: '0 .2', e: '0 1', t: '0 1', s: '0 .12' } },
  way_caught: { dur: 0.6, hold: true, eyes: 'dizzy', c: { p: '0 0 .3 1.1 .46 1.56 .58 1.42 .7 1.56 1 1.56', y: '0 0 .18 .2 .46 .05 .58 .1 .7 .05 1 .05', lr: '0 0 .2 2.3 .6 1.5 1 1.5', rr: '0 0 .2 2.3 .6 1.6 1 1.6', hp: '0 -.5 1 -.4', m: '0 .9 1 .4', sm: '0 -1', s: '0 0 .4 .1 .5 -.24 .7 0 1 0', e: '0 0 .5 1 1 -.3', t: '0 0 .4 1.2 1 .2', Lz: '0 0 .5 -.05 1 -.04', Rz: '0 0 .5 -.07 1 -.06' } },
  way_fly: { dur: 1.5, loop: true, mid: true, c: { p: '~.06 1 0 .95', r: '~.08 1 .3', y: '~.03 1 .1', hp: '0 -.75', lp: '~.1 1 0 2.9', rp: '~.2 1 .5 -.5', lr: '0 .2', rr: '~.2 1 0 .5', Ly: '~.03 3 0 .03', Ry: '~.03 3 .5 .03', Lz: '0 -.06', Rz: '0 -.08', Lp: '0 .8', Rp: '0 .8', e: '~.2 3 0 -.9', t: '~.3 2 0 .1', tw: '~.4 2 0', sm: '0 .9' } },
  // On what carries them.
  way_ski: { dur: 0.8, loop: true, c: { by: '~.01 2 0 -.1', bp: '~.03 2 0 .42', hp: '0 -.4', lp: '~.1 2 0 .8', rp: '~.1 2 .5 .8', le: '0 .5', re: '0 .5', lr: '0 .55', rr: '0 .55', Lz: '~.02 1 0 .02', Rz: '~.02 1 .5 .02', e: '0 -.8', t: '~.2 2 0 .3', sm: '0 .8' } },
  way_board: { dur: 1.2, loop: true, c: { w: '0 1.05', by: '~.014 2 0 -.08', bp: '0 .2', br: '~.08 1 0', hw: '0 -.95', lr: '~.3 1 0 1.3', rr: '~.3 1 .5 1.3', Lz: '0 .11', Rz: '0 -.09', e: '0 -.6', t: '~.3 2 0 .5', sm: '0 1' } },
  way_raft: { dur: 0.95, loop: true, c: { by: '0 -.09', bp: '~.12 1 .2 .16', bw: '~.4 1 0', br: '~.1 1 0', hw: '~.25 1 .5', lp: '~.6 1 0 .9', rp: '~.6 1 .5 .9', le: '0 .5', re: '0 .5', Lz: '0 -.06', Rz: '0 -.06', Lp: '0 1', Rp: '0 1', t: '~.3 2 0 .3', sm: '0 .7' } },
  hill_slide: { dur: 0.7, loop: true, c: { by: '~.012 3 0 -.11', bp: '~.04 3 0 -.3', hp: '0 .2', br: '~.07 2 0', lr: '~.35 2 0 1.8', rr: '~.35 2 .5 1.8', Lz: '0 .18', Rz: '0 .16', Lp: '0 -.7', Rp: '0 -.7', e: '~.2 3 0 -.8', t: '0 .5', m: '0 .5', sm: '0 1' } },
  way_tuck: { dur: 0.6, loop: true, c: { by: '0 -.17', bp: '0 .6', hp: '0 -.5', lp: '0 .2', rp: '0 .2', le: '0 1', re: '0 1', e: '0 -1', et: '0 .4' } },
  way_hop: { dur: 0.7, loop: true, c: { by: '0 -.04', bp: '0 .1', lr: '~.3 2 0 1.8', rr: '~.3 2 .5 1.8', p: '0 -.14', e: '0 .8', t: '0 .8', m: '0 .6', sm: '0 1' } },
  way_rock: { dur: TRIP, c: { ...UP, p: '0 0 .15 .4 .42 -.3 .7 .12 1 0', r: '0 0 .15 .45 .4 -.42 .65 .25 1 0', y: '0 0 .25 .16 .55 0 1 0', lr: '0 0 .14 2.4 .5 1.4 .7 2 1 0', rr: '0 0 .14 1.4 .5 2.4 .7 1.4 1 0', s: '0 0 .08 -.2 .26 .14 .58 -.14 1 0', e: '0 0 .15 -1 .6 .8 1 0' } },
  // Whoever comes after them: up, and down on his prey.
  way_pounce: { dur: 0.5, c: { p: '0 0 .3 -.35 .75 .4 1 0', lp: '0 0 .3 2.7 .72 2.4 .92 1 1 0', rp: '0 0 .3 2.7 .72 2.4 .92 1 1 0', m: '0 0 .2 1 .8 1 1 .2', s: '0 -.2 .2 .2 .8 .05 .92 -.32 1 0', e: '0 0 .3 -.8 1 0', t: '0 0 .4 .8 1 0', wo: '0 1' } },
}
let known = false
/** Creatures learn them when the first run begins. */ export function learns() { if (!known) { known = true; Object.assign(MOVES, CURVES) } }
