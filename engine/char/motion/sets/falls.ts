// The world pushes back: blows, kerbs, walls, ice, steep hills, hot ground. He answers at once, and the player keeps the say: nearly every one
// of these lets a press or the stick lead on, and none begins unless he was hit, flew into something or stands on it. Rows 37 to 42 of the plan.
import type { RecipeOptions } from '../../../audio/dsp'
import { angleTo, clamp, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { DRIVE } from '../drive'
import { HELP } from '../law'
import type { HeroJob, MoveSet } from '../move'
import { rustle } from '../small'
import { FREE } from './go'

const pushed = (b: Body) => b.pad.push > 0.3
/** Nobody lies about with his head under water: he gets up as fast as with the stick held. */
const hurries = (b: Body) => pushed(b) || b.sunk > 0.25 * b.h
/** What a blow takes along goes the way of it, so many runs fast. He is turned so that he goes backwards or forwards, whichever is nearer: true if that is forwards. */
function taken(b: Body, least: number, most: number): boolean {
  const v = b.vel, d = b.from; d.y = 0; if (d.lengthSq() < 1e-6) d.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)); d.normalize()
  const s = clamp(v.x * d.x + v.z * d.z, least * b.e.speed, most * b.e.speed), off = angleTo(b.yaw, yawOf(d.x, d.z)), front = Math.abs(off) < Math.PI / 2
  v.x = d.x * s; v.z = d.z * s; b.slip = 0; b.e.burst = undefined; if (!b.e.strafe) b.yaw += front ? off : off - Math.sign(off) * Math.PI; return front
}
/** He leaves the ground without wanting to: no dive helps him out of it, and of his presses only the first one counts. */
function lost(b: Body, up: number) { const m = b.m; b.vel.y = Math.max(b.vel.y, up); m.grounded = false; m.free = 0.12; b.off = 1; b.rising = false; b.stick = 0; b.noted('dive', false) }
/** Seconds until he is on the ground, if he falls straight down. */
function left(b: Body) { const v = b.vel.y, a = b.m.pull(-3, false); return v > 1 ? 9 : (v + Math.sqrt(v * v + 2 * a * Math.max(0, b.around.deep()))) / a }
/** Shortly before the ground one press saves him, if it is the first. */
const SAVES = 0.2, BY = ['roll', 'jump'] as const
const saved = (b: Body) => { for (const a of BY) if (b.pad.waits(a)) { b.pad.eat(a); if (b.stick) return false; b.stick = 1; return left(b) <= SAVES } return false }
const flight = (b: Body) => saved(b) ? 'breakfall' : undefined
/** Who tumbles through the air, and who lies on the ground. */
const TUMBLES = new Set(['knockdown', 'pitched', 'flung', 'bonk', 'slumped']), LYING = new Set(['floored', 'face_down', 'get_up', 'push_up', 'dazed'])
/** As free as somebody is whom others have thrown. */
const THROWN = { dash: 0.15, jump: 0.15, roll: 0, crouch: false, use: false, attack: false, world: false, hit: false } as const
const thud = (b: Body) => { const { e } = b, g = e.g; g.sfx?.('land', { at: e, volume: 0.6, pitch: 0.8 }); g.fx?.('land', e.pos, { scale: 0.9, sfx: false }); e.player?.camera.shake(0.18); b.vel.y = 0 }
/** Metres of a step of somebody whose feet are in a hurry. */ const quick = (v: number) => Math.max(0.22, v / 4.8)
const quicker = (b: Body) => { b.body.stretch = hurries(b) ? 0.72 : 1; rustle(b) }
/** On his last metre before a wall he comes upright. There it shakes him, he sticks to it for a moment, and comes off it again. front: with his face to it. */
function nears(b: Body, front: boolean) { b.stick = 0; b.off = 1; b.rising = false; b.noted('dive', false); b.mark = 0; if (b.m.wall) smacks(b, front) }
function smacks(b: Body, front: boolean) {
  const { e } = b, g = e.g, n = b.out.copy(b.m.wallNormal), k = front ? -1 : 1; b.mark = b.t || 1e-6; if (!e.strafe) b.yaw = yawOf(n.x * k, n.z * k); b.vel.set(0, 0, 0)
  g.sfx?.('hit_heavy', { at: e, volume: 0.8, pitch: 1.1 }); g.sfx?.('land', { at: e, volume: 0.6, pitch: 0.7 }); g.fx?.('stars', [b.pos.x - n.x * b.r, b.pos.y + b.h * 0.9, b.pos.z - n.z * b.r], { scale: 0.8 }); e.player?.camera.shake(0.35); e.player?.input.rumble(0.7, 0.12)
}
/** back: m/s with which it throws him off. */
function sticks(b: Body, front: boolean, back: number): string | void {
  if (!b.mark) { if (b.t > 0.2) return 'fall'; b.fly(0); if (b.m.wall) smacks(b, front); return }
  if (b.t - b.mark < 0.15) return b.stay(b.pos); if (!b.vel.y) { b.vel.x = b.out.x * back; b.vel.z = b.out.z * back; b.vel.y = back } return flight(b)
}

export const falls: MoveSet = {
  // ---- blows ----
  // Two or three quick steps the way it throws him while his arms fly up; then he has himself again.
  stagger: { of: 'falls', like: 'walk', say: text`A hard blow.`, stride: 0.62, beats: { reel: 0.26, catch: 0.24 }, open: 'catch', cut: { jump: 0.12, roll: 0.12, dash: 0.12, world: false }, then: { left: 'fall' },
    begin: (b: Body) => { taken(b, 0.55, 1.2); b.vel.y = b.m.free = 0; b.m.grounded = true }, step: (b) => b.glide(8), look: { effort: 'uff', face: 'pain', clip: 'idle_calm', stance: 'stagger', part: 'upper', join: 0.2 } },
  // Off his feet, onto his back or onto his face.
  knockdown: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.55, middle: [0.46, 0.15, 0.2], say: text`A very hard blow. [roll] or [jump] just before you hit the ground.`, cut: THROWN, then: { land: 'floored', wall: 'slumped' },
    begin: (b: Body) => { const front = taken(b, 0.75, 2.4); lost(b, 3.4); if (b.vel.y > 6.5) b.becomes('flung'); else if (front) b.becomes('pitched') }, step: (b) => flight(b as Body), look: { effort: 'uff', face: 'shock', stance: 'knocked', feet: 'free' } },
  pitched: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.55, middle: [0.46, 0.18, 0.2], say: text`A very hard blow from behind.`, cut: THROWN, then: { land: 'face_down', wall: 'bonk' }, begin: (b: Body) => lost(b, 0), step: (b) => flight(b as Body), look: { effort: 'uff', face: 'shock', stance: 'pitched', feet: 'free' } },
  // Thrown up high he turns over on the way.
  flung: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.55, say: text`Thrown high into the air. [roll] or [jump] just before you hit the ground.`, cut: THROWN, then: { land: 'floored', wall: 'slumped' }, begin: (b: Body) => lost(b, 0), step: (b) => flight(b as Body),
    look: { effort: 'yah', face: 'shock', stance: 'flung', turn: { axis: 'x', rounds: -1, by: 1 }, feet: 'free' } },
  floored: { of: 'falls', like: 'crouch', on: 'down', tall: 0.35, middle: [0.2, 0.07, 0.07], say: text`Knocked down: [jump] springs you up, [roll] rolls you aside.`, beats: { hit: 0.16, lie: 0.5 }, safe: [0, 0.66], cut: { jump: 0.06, roll: 0.06, hit: false, world: false }, then: { time: 'get_up', left: 'fall' },
    begin: thud, step: (b) => { b.glide(13); return b.t > 0.24 && hurries(b as Body) ? 'get_up' : undefined }, look: { face: 'dazed', stance: 'floored', feet: 'free' } },
  face_down: { of: 'falls', like: 'crouch', on: 'down', tall: 0.35, middle: [0.24, 0.1, 0.07], say: text`Knocked onto your face: [jump] springs you up, [roll] rolls you aside.`, beats: { hit: 0.16, lie: 0.45 }, safe: [0, 0.6], cut: { jump: 0.06, roll: 0.06, hit: false, world: false }, then: { time: 'push_up', left: 'fall' },
    begin: thud, step: (b) => { b.glide(13); return b.t > 0.24 && hurries(b as Body) ? 'push_up' : undefined }, look: { face: 'pain', stance: 'face_down', palm: 'flat', feet: 'free' } },
  // Up again by himself: over one hand, or from his hands and knees. With the stick held he is quicker.
  get_up: { of: 'falls', like: 'crouch', on: 'down', tall: 0.6, middle: [0.07, 0.35, 0.7], say: text`You get up by yourself. Hold the stick to be quicker.`, beats: { rise: 0.42, stand: 0.28 }, safe: [0, 0.2], cut: { jump: 0.08, roll: 0.08, world: false }, then: { left: 'fall' }, begin: quicker,
    step: (b) => { b.glide(13); return b.beat === 'stand' && b.pad.push > 0.3 ? '' : undefined }, look: { face: 'effort', clip: 'get_up', cut: { rise: [0.3, 0.8], stand: [0.8, 1.15] }, feet: 'free' } },
  push_up: { of: 'falls', like: 'crouch', on: 'down', tall: 0.6, middle: [0.1, 0.45, 0.6], say: text`You get up by yourself. Hold the stick to be quicker.`, beats: { rise: 0.36, stand: 0.24 }, safe: [0, 0.2], cut: { jump: 0.08, roll: 0.08, world: false }, then: { left: 'fall' }, begin: quicker,
    step: (b) => { b.glide(13); return b.beat === 'stand' && b.pad.push > 0.3 ? '' : undefined }, look: { face: 'effort', stance: 'push_up', palm: 'flat', feet: 'free' } },
  spring_up: { of: 'falls', like: 'jump', on: 'down', say: text`[jump] on the ground, after a fall.`, starts: { jump: 'down' }, when: (b: Body) => LYING.has(b.body.name) ? undefined : 'he does not lie on the ground', beats: { load: 0.09 }, cut: { world: false }, then: { time: 'kip_up', left: 'fall' }, step: (b) => b.glide(14), look: { face: 'effort', stance: 'spring_load', feet: 'free' } },
  kip_up: { of: 'falls', like: 'jump', say: text`[jump] on the ground, after a fall.`, rise: 0.2, air: 0.8, safe: [0, 0.3], begin: (b: Body) => { const { way } = b.pad; if (pushed(b)) { b.vel.x = way.x * 0.6 * b.run; b.vel.z = way.z * 0.6 * b.run } }, look: { stance: 'kip_up', feet: 'free' } },
  roll_aside: { of: 'falls', like: 'dash', on: 'down', tall: 0.35, middle: [0.1, 0.1, 1], say: text`[roll] on the ground, after a fall, and the stick to one side.`, starts: { roll: 'down' }, when: (b: Body) => LYING.has(b.body.name) ? undefined : 'he does not lie on the ground', beats: { round: 0.34 }, safe: [0, 0.34], cut: { jump: 0.2, world: false }, then: { time: 'get_up', left: 'fall' },
    begin: (b: Body) => { const y = b.yaw, s = pushed(b) ? Math.sign(b.pad.way.x * Math.cos(y) - b.pad.way.z * Math.sin(y)) || 1 : b.phase < 0.5 ? 1 : -1; b.along.set(Math.cos(y) * s, 0, -Math.sin(y) * s); b.body.side = s > 0 ? 0 : 1 },
    step: (b: Body) => { const k = 0.85 * b.e.speed; b.vel.x = b.along.x * k; b.vel.z = b.along.z * k; b.glide(0) }, look: { face: 'effort', stance: 'log_roll', side: 'turn', feet: 'free' } },
  // Whoever is thrown rolls it off if he presses in time, and is up at once.
  breakfall: { of: 'falls', like: 'dash', on: 'air', air: 0, tall: 0.5, say: text`Thrown into the air: [roll] or [jump] just before you hit the ground. Only the first press counts.`, starts: { roll: 'air' }, when: (b: Body) => !TUMBLES.has(b.body.name) ? 'nothing has thrown him' : b.stick ? 'only the first press counts' : left(b) > SAVES ? 'too early' : undefined,
    cut: { roll: false, jump: false, crouch: false, world: false }, then: { land: 'roll_off' }, begin: (b: Body) => { const { x, z } = b.vel; if (x * x + z * z > 1 && !b.e.strafe) b.yaw = yawOf(x, z); b.off = 1 }, look: { stance: 'tuck', feet: 'free' } },
  roll_off: { of: 'falls', like: 'dash', tall: 0.5, say: text`Thrown into the air: [roll] or [jump] just before you hit the ground.`, least: 0.7, beats: { over: 0.2, foot: 0.14, up: 0.07 }, safe: [0, 0.38], open: 'up', cut: { jump: 'foot', roll: 'foot', dash: 'foot' }, then: { left: 'fall' },
    begin: (b: Body) => { b.ways.rolls?.(b); b.e.g.fx?.('land', b.pos, { scale: 0.8, sfx: false }) }, step: (b) => b.glide(b.pad.push > 0.3 ? 0 : 12, 0.5), look: { face: 'effort', stance: 'tumble', instead: 'roll', side: 'foot', palm: 'flat', join: 0.12, cut: { over: [0.44, 0.56], foot: [0.56, 0.78], up: [0.78, 1] }, hips: 'clip', feet: 'free' } },
  // ---- walls and kerbs ----
  // Flat against it for a moment, then down on his seat.
  bonk: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.8, say: text`Dive or leap into a wall. [jump] at once kicks you off it.`, cut: { ...THROWN, jump: 0.1 }, then: { land: 'dazed' },
    begin: (b: Body) => nears(b, true), step: (b) => sticks(b as Body, true, 1.7), look: { effort: 'uff', face: 'pain', stance: 'bonk', palm: 'flat', feet: 'free', join: 0.15 } },
  slumped: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.8, say: text`Thrown against a wall.`, cut: { ...THROWN, jump: 0.1 }, then: { land: 'dazed' },
    begin: (b: Body) => nears(b, false), step: (b) => sticks(b as Body, false, 0.2), look: { effort: 'uff', face: 'pain', stance: 'slumped', palm: 'flat', feet: 'free', join: 0.15 } },
  dazed: { of: 'falls', like: 'crouch', on: 'down', tall: 0.5, middle: [0.2, 0.12, 0.2], say: text`Stars round your head. [jump] and you are up again.`, beats: { sit: 0.16, see: 0.7 }, safe: [0, 0.5], cut: { jump: 0.04, roll: 0.04, hit: false, world: false }, then: { time: 'get_up', left: 'fall' },
    begin: thud, step: (b) => { b.glide(13); return b.t > 0.3 && hurries(b as Body) ? 'get_up' : undefined }, look: { face: 'dazed', stance: 'dazed', palm: 'flat', feet: 'free' } },
  // His legs go on and catch him: it costs a little speed and no say.
  stumble: { of: 'falls', like: 'run', say: text`Run over something that trips you.`, starts: { world: 'ground' }, stride: 1.1, beats: { trip: 0.2, catch: 0.28 }, open: 'trip', cut: { ...FREE, stick: false }, then: { left: 'fall' },
    when: (b: Body) => !pushed(b) || b.speed < 0.6 * b.e.speed ? 'too slow for it' : b.m.ground?.is('trips') ? b.since('stumble') < 0.1 ? 'he has just stumbled' : undefined : 'nothing trips him',
    begin: (b: Body) => { b.e.g.sfx?.('skid', { at: b.e, volume: 0.25 }); b.e.g.fx?.('step', b.pos, { amount: 1.2 }); b.jolt('trip', 1, b.vel) }, step: (b) => b.go(0.85), look: { effort: 'hup', face: 'shock', clip: 'idle_calm', stance: 'stumble', part: 'upper', join: 0.2 } },
  // ---- ice, steep hills, hot ground ----
  // Ice takes him where he was going, whatever the stick says: he stands on it like somebody on a tray, and may leave at any time.
  slip: { of: 'falls', like: 'run', say: text`On ice, turn or let go of the stick: you slide on. On oil, at a sprint, better not.`, starts: { world: 'ground' }, stride: 0.5, cut: FREE, then: { left: 'fall' },
    when: (b: Body) => b.m.grip >= 0.7 ? 'the ground is firm' : b.speed < 0.25 * b.e.speed ? 'too slow for it' : astray(b, 0.8) ? undefined : 'he goes where the stick points',
    begin: (b: Body) => { if (b.m.grip < 0.1 && b.speed > 0.95 * b.e.speed && pushed(b) && Math.abs(b.pad.turn) > 1.2) b.becomes('whoops') },
    step: (b: Body) => {
      if (b.m.grip >= 0.7) return b.speed > 0.6 * b.e.speed && Math.abs(angleTo(b.yaw, b.course)) > 0.9 ? 'stumble' : 'go'; if (b.speed < 0.15 * b.e.speed || !astray(b, 0.5)) return 'go'
      const y = b.yaw; b.go(); if (!b.e.strafe) b.yaw = y + (pushed(b) ? clamp(angleTo(y, yawOf(b.pad.way.x, b.pad.way.z)), -5 * STEP, 5 * STEP) : 0)
    },
    look: { face: 'shock', stance: 'slip', feet: 'free' } },
  // Both feet overtake him.
  whoops: { of: 'falls', like: 'fall', on: 'air', air: 0, tall: 0.7, say: text`Turn on oil at a sprint.`, cut: { ...THROWN, jump: 0 }, then: { land: 'dazed' }, begin: (b: Body) => lost(b, 2.4), step: (b) => flight(b as Body), look: { effort: 'hah', face: 'shock', stance: 'whoops', feet: 'free' } },
  // Too steep to stand: down on his seat, faster and faster. Whoever wants to go up still can.
  hill_slide: { of: 'falls', like: 'slide', say: text`Run down where it is too steep to walk: you slide. Steer with the stick, pull it back to brake, [jump] off the end.`, starts: { world: ['ground', 'air'] }, tall: 0.6, nums: { grip: 3.5 }, cut: { jump: 0, dash: 0, roll: 0, crouch: false, world: false }, then: { left: 'fall' },
    when: (b: Body) => {
      const { m } = b; if (!m.grounded) return !b.flows ? 'he falls' : m.leant > 0.05 && b.vel.y < 0 ? undefined : 'nothing steep is under him'
      const now = b.e.g.clock.tick; if (!steep(b)) { b.level = now; return 'it is not steep, or he does not go down' } return (now - b.level) * STEP < HELP.hill[1] ? 'not for long enough yet' : undefined
    },
    begin: (b: Body) => {
      const { m, vel: v } = b, n = m.slope; b.stick = b.dust = 0; b.e.g.sfx?.('skid', { at: b.e, volume: 0.25 }); if (m.grounded) return
      // He has come down on it from above: what is left of that takes him along it.
      m.normal.copy(n); const l = Math.hypot(n.x, n.z), s = clamp((v.x * n.x + v.z * n.z) / l - v.y * n.y * l, 0.45 * b.e.speed, 1.2 * b.e.speed * Math.min(1, n.y / STEEPEST)) - (v.x * n.x + v.z * n.z) / l; v.x += n.x / l * s; v.z += n.z / l * s; v.y = 0; if (!b.e.strafe) b.yaw = yawOf(v.x, v.z)
    },
    step: (b: Body) => {
      const { e, m, vel: v } = b, n = m.normal, s = b.speed, hill = (n.x * v.x + n.z * v.z) / Math.max(s, 0.1), back = pushed(b) && Math.abs(b.pad.turn) > 2; m.slides = b.flows; v.x += n.x * 22 * STEP; v.z += n.z * 22 * STEP
      b.stick = hill < 0.15 ? b.stick + STEP : 0; if (b.stick > (pushed(b) && !back ? 0.16 : 0.6) || hill < 0.3 && b.speed < 0.4 * e.speed) return ''
      const most = e.sprintSpeed * DRIVE.cap[1] * Math.min(1, n.y / STEEPEST), over = Math.min(1, most / Math.max(b.speed, 0.1)); v.x *= over; v.z *= over; b.glide((b.stick ? 6 : b.n.grip) + (back ? 12 : 0), back ? 0 : 0.5)
      if ((b.dust -= STEP) < 0 && m.grounded) { b.dust = 0.07; e.g.fx?.('step', e.pos, { amount: 0.8 }) }
    },
    look: { face: 'joy', stance: 'hill_slide', feet: 'free', join: 0.3 } },
  // Whatever is tagged 'hot' cannot be stood on: knees high, and from one foot to the other even on the spot.
  hot_foot: { of: 'falls', like: 'run', say: text`Tread on hot coals.`, starts: { world: 'ground' }, stride: quick, treads: 1.1, cut: FREE, then: { left: 'fall' }, when: (b: Body) => burns(b) || b.m.ground?.is('hot') ? undefined : 'the ground is not hot', begin: (b: Body) => { if (burns(b)) b.becomes('ablaze') },
    step: (b: Body) => { if (burns(b)) return 'ablaze'; if (!b.m.ground?.is('hot')) return 'go'; b.go() }, look: { effort: 'hah', face: 'pain', clip: 'idle_calm', stance: 'hot_foot', part: 'upper' } },
  // On fire. A roll puts it out, and so does water.
  ablaze: { of: 'falls', like: 'run', say: text`On fire: [roll], or run into the water.`, stride: quick, treads: 1.1, cut: FREE, then: { left: 'fall' }, step: (b: Body) => { if (!burns(b)) return 'go'; const w = b.around.water(); if (w && w.top > b.pos.y + 0.3 * b.h) { quench(b); return 'go' } b.go() }, look: { effort: 'yah', face: 'shout', clip: 'idle_calm', stance: 'ablaze', part: 'upper' } },
  // ---- by name only: hero.do('startle', what), hero.do('look_back') ----
  startle: { of: 'falls', like: 'jump', say: text`Something jumps out at you, and you jump back.`, beats: { jump: 0.2, stare: 0.4 }, open: 'stare', cut: { ...FREE, world: false }, 
    begin: (b: Body) => { const to = b.target, d = b.from; if (to) d.copy(to.pos).sub(b.pos); else d.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); d.y = 0; d.normalize(); b.vel.set(d.x * -2.2, 1.9, d.z * -2.2); b.m.grounded = false; b.m.free = 0.08; if (!b.e.strafe) b.yaw = yawOf(d.x, d.z); b.e.g.sfx?.(GASP, { at: b.e, volume: 0.5 }) },
    step: (b) => { if (b.on === 'ground') b.glide(14); else b.fly(0) }, look: { face: 'shock', stance: 'startle' } },
  look_back: { of: 'falls', like: 'run', legs: 1, say: text`A glance over your shoulder while you run on.`, beats: { turn: 0.2, see: 0.45, back: 0.25 }, look: { stance: 'look_back', part: 'head', side: 'foot' } } as HeroJob,
}
const GASP: RecipeOptions = { volume: 0.4, layers: [{ wave: 'noise', seconds: 0.16, attack: 0.03, filter: 'band', cutoff: 900, cutoffTo: 2600, q: 1.2, fade: 2, volume: 1.1 }, { wave: 'tri', freq: 520, to: 880, seconds: 0.11, fade: 2, volume: 0.35 }] }
/** Cosine of the steepest hill that one can stand on. Down what is steeper than that nobody gets faster along the ground: the more of it goes down. */ const STEEPEST = 0.64
/** Does he go another way than the stick points, by more than so many radians, or on without it? */
const astray = (b: Body, by: number) => b.pad.push < 0.2 || Math.abs(b.pad.turn) > by
/** Ground that he cannot stand on, while he goes down it or wants to. */
function steep(b: Body): boolean {
  const n = b.m.normal, l = Math.hypot(n.x, n.z); if (!b.m.grounded || l < HELP.hill[0] * n.y) return false; const { way } = b.pad, v = b.vel, to = pushed(b) ? (way.x * n.x + way.z * n.z) / l : 0, down = (v.x * n.x + v.z * n.z) / l
  return to > 0.3 || to > -0.3 && down > 1 && down > 0.5 * b.speed
}
/** Is he on fire? Whoever has just rolled is not any more. */ const ROLLS = ['roll', 'roll_off', 'land_roll', 'roll_aside']
const burns = (b: Body): boolean => !!b.e._ill?.has('burn') && !(ROLLS.some((m) => b.since(m) < 0.3) && quench(b))
const quench = (b: Body) => { b.e.cure('burn'); b.e.g.fx?.('puff', b.e.pos, { scale: 0.8 }); return true }
