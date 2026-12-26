// What is heard of a leap, and what it throws up: air, sleeves, dust. Rules call it as moves begin; it is for ears and eyes only.
import { clamp } from '../../core/math'
import { STEP } from '../../core/time'
import type { Body } from './body'

/** A sound of his body: small ones are higher. */
export function sound(b: Body, name: string, volume = 0.5, pitch = 1) { b.e.g.sfx?.(name, { at: b.e, volume, pitch: pitch * clamp(1.33 / Math.sqrt(b.h), 0.75, 1.5) }) }
/** Dust from feet that push off, thrown back from the way he goes. */
export function push(b: Body, amount = 1) { const v = b.vel, s = 0.25 * b.speed + 1; b.e.g.fx?.('push', b.pos, { amount, scale: b.h / 1.78, dir: [-v.x / s, 1, -v.z / s], sfx: false }) }
/** A ring of air about him. */
export function gust(b: Body) { b.e.g.fx?.('gust', b.e, { scale: b.h / 1.78, sfx: false }) }
/** True once in so many seconds of a move. */
export const every = (b: Body, seconds: number) => Math.floor(b.t / seconds) !== Math.floor((b.t - STEP) / seconds)
