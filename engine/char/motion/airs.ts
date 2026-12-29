// What is heard of a leap, and what it throws up: air, sleeves, dust. Rules call it as moves begin; it is for ears and eyes only.
import { clamp } from '../../core/math'
import { STEP } from '../../core/time'
import type { RecipeOptions } from '../../audio/dsp'
import type { Body } from './body'
import type { Cue } from './cue'

/** A sound of his body: small ones are higher. */
export function sound(b: Body, name: string, volume = 0.5, pitch = 1) { b.e.g.sfx?.(name, { at: b.e, volume, pitch: pitch * clamp(1.33 / Math.sqrt(b.h), 0.75, 1.5) }) }
/** Dust from feet that push off, thrown back from the way he goes. */
export function push(b: Body, amount = 1) { const v = b.vel, s = 0.25 * b.speed + 1; b.e.g.fx?.('push', b.pos, { amount, scale: b.h / 1.78, dir: [-v.x / s, 1, -v.z / s], sfx: false }) }
/** A ring of air about him; and one under his feet, where he has pushed off from nothing. */
export function offNothing(b: Body) { b.e.g.fx?.('spin', b.pos, { scale: 0.62 * b.h / 1.78, sfx: false }); sound(b, 'flip', 0.4, 1.3) }
export function gust(b: Body) { b.e.g.fx?.('spin', b.e, { scale: b.h / 1.78, sfx: false }) }
/** A leap that comes just as he is down again, pressed no more than two steps before or after. */
export function prompt(b: Body, how: string) {
  if (how === 'air' || how === 'wall') return; if (b.e.g.clock.tick - b.down > 2 || b.pad.since('jump') > 2.5 * STEP) { b.prompt = 0; return } chimes(b, b.prompt = Math.max(b.prompt, b.links) + 1)
}
/** He had the moment: a spark at his feet, a note that climbs with each in one go, and on('perfect') hears how many. */
export function chimes(b: Body, n: number) {
  b.e.g.fx?.('pickup', b.pos, { scale: 0.42 * b.h / 1.78, sfx: false }); b.e.g.sfx?.(NOTE, { at: b.e, volume: 0.55, pitch: 2 ** (STEPS[Math.min(n, STEPS.length) - 1] / 12) }); b.tell('perfect', n)
}
const NOTE: RecipeOptions = { body: 'glock', freq: 'E6', seconds: 0.8, hit: 0.0008, ring: 0.5, volume: 0.6 }, STEPS = [0, 2, 4, 7, 9, 12, 14, 16]
/** What his face says in a leap: what it costs him, and how he likes it until he looks for the ground. In a fall his eyes grow wide. */
export const strains = (c: Cue) => c.body.t < 0.2 ? 'effort' : dreads(c)
export const enjoys = (c: Cue) => c.body.t < 0.16 ? 'effort' : (c.landing?.t ?? 1) > 0.08 && c.vel.y > -14 ? 'joy' : dreads(c)
export const dreads = (c: Cue) => c.vel.y < -12 ? 'shock' : undefined
/** True once in so many seconds of a move. */
export const every = (b: Body, seconds: number) => Math.floor(b.t / seconds) !== Math.floor((b.t - STEP) / seconds)
