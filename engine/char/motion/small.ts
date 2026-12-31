// The small sounds of somebody who moves: a sole that slides the last hand's breadth, cloth and leather as he goes down or gets up. Nobody
// notices them, but without them he is a picture. They belong to whoever is played, and to whoever is near him.
import type { RecipeOptions } from '../../audio/dsp'
import { clamp } from '../../core/math'
import { underfoot as treads } from '../../world/underfoot'
import type { Body } from './body'

const rub = (seconds: number, cutoff: number, cutoffTo: number, q: number): RecipeOptions => ({ wave: 'noise', seconds, attack: 0.025, filter: 'band', cutoff, cutoffTo, q, fade: 3, volume: 0.8 })
/** On something soft, something gritty and something hard, for so many seconds. Little louder than a step. */
const soles = (t: number): readonly RecipeOptions[] => [
  { volume: 0.16, layers: [rub(t, 2600, 1300, 0.5), { wave: 'crackle', freq: 500, seconds: 0.85 * t, filter: 'high', cutoff: 2400, volume: 0.8 }] },
  { volume: 0.16, layers: [rub(t, 1600, 800, 0.6), { wave: 'crackle', freq: 900, seconds: 0.9 * t, attack: 0.01, filter: 'band', cutoff: 2300, volume: 1.8 }] }, { ...rub(0.8 * t, 2300, 1400, 1.2), volume: 0.13 }]
const SHORT = soles(0.24), LONG = soles(0.6), CLOTH: RecipeOptions = { ...rub(0.17, 1100, 2000, 0.5), attack: 0.06, volume: 0.12 }
const UNDER: Record<string, number> = { grass: 0, leaves: 0, snow: 0, sand: 0, carpet: 0, mud: 0, gravel: 1, dirt: 1, path: 1 }

/** What he goes on: what a thing says of itself, or the ground of the landscape. */
export const underfoot = (b: Body): string => treads(b.e.g, b.pos, b.m.ground)
/** Is he played, or near somebody who is? */
export const heard = (b: Body) => { const { e } = b, me = e.g.player?.entity; return !!e.player || !!me && e.dist(me) < 14 }
const play = (b: Body, what: RecipeOptions, volume: number) => { if (heard(b)) b.e.g.sfx?.(what, { at: b.e, volume, pitch: clamp(1.33 / Math.sqrt(b.h), 0.8, 1.4) }) }
/** A sole slides over the ground, or all of him does. much: 0..1. */
export const scuff = (b: Body, much: number, long = false) => play(b, (long ? LONG : SHORT)[UNDER[underfoot(b)] ?? 2], 0.08 + 0.4 * clamp(much))
/** He goes down or gets up. */
export const rustle = (b: Body, much = 0.5) => play(b, CLOTH, 0.15 + 0.3 * clamp(much))
