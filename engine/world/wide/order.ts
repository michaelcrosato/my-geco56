// An order for a thread beside the game: the heights of one piece of a large land, and behind them how patchy its ground is. Where the game has a height() of its own, which no thread knows, only nature at the points from which it goes on.
import { Rng } from '../../core/math'
import { SHAPES } from '../shapes'
import { GRAINY, Nature, type NatureSpec } from './nature'
import { SIDE } from './tile'

export interface Ground { /** Names the land; what it is made of comes with every order, for a thread may be another one. */ key: string; biome: keyof typeof SHAPES; spec: NatureSpec; half: number; /** The game has a height() of its own. */ own: boolean; x: number; z: number; step: number }
const HEIGHTS = new Float32Array(SIDE * SIDE)
let last: { key: string; nature: Nature } | undefined
export function workOut({ key, biome, spec, half, own, x, z, step }: Ground): Float64Array {
  if (last?.key !== key) last = { key, nature: new Nature(SHAPES[biome], spec, half, true, new Rng(`land/${spec.seed}`)) }
  const n = own ? Nature.net(step).w ** 2 : SIDE * SIDE, out = new Float64Array(n + (step < GRAINY ? 2 * SIDE * SIDE : 0)); if (own) last.nature.points(x, z, step, out); else { last.nature.piece(x, z, step, HEIGHTS); out.set(HEIGHTS) } return Nature.grain(x, z, step, out, n)
}
