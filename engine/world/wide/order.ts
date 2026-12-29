// An order for a thread beside the game: nature at the points of one piece of a large land.
import { Rng } from '../../core/math'
import { SHAPES } from '../shapes'
import { Nature, type NatureSpec } from './nature'

export interface Ground { /** Names the land; what it is made of comes with every order, for a thread may be another one. */ key: string; biome: keyof typeof SHAPES; spec: NatureSpec; half: number; x: number; z: number; step: number }
let last: { key: string; nature: Nature } | undefined
export function workOut({ key, biome, spec, half, x, z, step }: Ground): Float64Array {
  if (last?.key !== key) last = { key, nature: new Nature(SHAPES[biome], spec, half, true, new Rng(`land/${spec.seed}`)) }
  return last.nature.points(x, z, step, new Float64Array(Nature.net(step).w ** 2))
}
