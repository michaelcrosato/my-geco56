// What the shapes of all biomes are drawn with: noise, ridges, steps and dunes.
import { fbm, ridged, smooth, type Rng } from '../core/math'

export type Edge = 'mountains' | 'cliffs' | 'forest' | 'water' | 'none'
export type Horizon = 'peaks' | 'hills' | 'mesas' | 'dunes' | 'sea' | 'islands' | 'plain' | 'spires' | 'craters'

/** Noise and numbers for a biome's shape function. */
export class Tools {
  constructor(readonly seed: number, readonly half: number, readonly hills: number, readonly level: number, readonly rng: Rng) {}
  /** Smooth hills, -1..1. metres is the distance from one hill to the next. */
  n = (x: number, z: number, metres: number, octaves = 4, k = 0) => fbm(x / metres + 31.7 * k, z / metres - 17.3 * k, octaves, this.seed + k * 13)
  /** Sharp ridges, 0..1. */
  ridge = (x: number, z: number, metres: number, octaves = 5, k = 0) => ridged(x / metres + 11.3 * k, z / metres + 23.1 * k, octaves, this.seed + 5 + k * 13)
  /** Steps with steep faces: sharp 0..1. */
  terrace = (h: number, step: number, sharp: number) => { const v = h / step, f = Math.floor(v), t = v - f, e = (1 - sharp) * 0.5 + 0.02; return (f + smooth(0.5 - e, 0.5 + e, t)) * step }
}
export type ShapeFn = (t: Tools) => (x: number, z: number) => number
/** Long crescents with one steep side, 0..1. */
export function duneRidge(T: Tools, x: number, z: number, metres: number, k = 0) {
  const u = (x * 0.9 + z * 0.43 + T.n(x, z, metres * 1.7, 3, k + 1) * metres * 0.55) / metres, f = u - Math.floor(u), s = f < 0.72 ? f / 0.72 : (1 - f) / 0.28
  return s * s * (3 - 2 * s) * (0.55 + 0.45 * T.n(x, z, metres * 1.1, 2, k + 2))
}
