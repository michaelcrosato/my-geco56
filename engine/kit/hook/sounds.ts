// What a hook sounds like: thrown, held fast in iron, bitten into something, slipped off, pulled taut.
import type { RecipeOptions } from '../../audio/dsp'

/** A rope runs out behind it. */
export const THROWN: RecipeOptions = { volume: 0.3, layers: [{ wave: 'noise', seconds: 0.24, attack: 0.02, filter: 'band', cutoff: 900, cutoffTo: 3600, q: 1.3, fade: 3 }, { body: 'tin', freq: 1500, seconds: 0.05, ring: 0.2, hit: 0.0005, repeat: { count: 7, every: 0.026, random: 0.4, pitch: 3, fade: 0.86 }, volume: 0.35 }] }
/** Iron on iron, and the rope hums. */
export const HOLDS: RecipeOptions = { volume: 0.42, room: 0.14, layers: [{ body: 'metal', freq: 540, seconds: 0.6, ring: 0.45, hit: 0.0008 }, { body: 'plate', freq: 1180, seconds: 0.3, ring: 0.3, hit: 0.0004, volume: 0.6 }, { wave: 'saw', freq: 78, to: 132, curve: 2, seconds: 0.2, fade: 3, filter: 'low', cutoff: 700, volume: 0.6 }, { wave: 'noise', seconds: 0.03, filter: 'high', cutoff: 3000, volume: 0.5 }] }
export const BITE: RecipeOptions = { volume: 0.42, layers: [{ body: 'wood', freq: 260, seconds: 0.2, hit: 0.0014 }, { wave: 'noise', seconds: 0.07, filter: 'band', cutoff: 1500, q: 0.7, fade: 4, volume: 0.9 }, { wave: 'saw', freq: 96, to: 150, curve: 2, seconds: 0.18, fade: 3, filter: 'low', cutoff: 800, volume: 0.5 }] }
export const SLIPS: RecipeOptions = { volume: 0.36, room: 0.12, layers: [{ body: 'tin', freq: 1650, seconds: 0.35, ring: 0.6, hit: 0.0004 }, { body: 'tin', freq: 1240, delay: 0.06, seconds: 0.3, ring: 0.5, hit: 0.0004, volume: 0.6 }] }
/** Somebody plants his feet and hauls. */
export const TUG: RecipeOptions = { volume: 0.3, layers: [{ wave: 'saw', freq: 62, to: 104, seconds: 0.26, attack: 0.03, fade: 2, filter: 'low', cutoff: 520, vibrato: [34, 0.7], volume: 0.9 }, { wave: 'noise', seconds: 0.26, attack: 0.05, filter: 'band', cutoff: 620, cutoffTo: 1500, q: 1.4, fade: 2, volume: 0.6 }] }
/** Fibres under load, on a long swing. */
export const CREAK: RecipeOptions = { volume: 0.16, layers: [{ wave: 'saw', freq: 118, to: 92, seconds: 0.22, attack: 0.03, fade: 2, filter: 'band', cutoff: 900, q: 3, vibrato: [27, 0.9] }] }
