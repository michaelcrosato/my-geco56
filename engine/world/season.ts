// The seasons on a land: leaves that turn, grass that dries, and all of it green again. What is evergreen stays, and so does what grows in a field.
// Shaders read two colours for leaves and one for grass and hills; as long as there is no season none of them knows of it (gpu.turns.SEASON).
import type { Game } from '../game'
import { GLOBALS } from '../gpu/globals'

export type SeasonLook = 'spring' | 'summer' | 'autumn' | 'winter'
/** Two colours of leaves and one of the grass, each with how much of it. */
type Dress = [a: number[], b: number[], low: number[]]
const LOOKS: Record<SeasonLook, Dress> = {
  spring: [[0.4, 0.68, 0.12, 0.42], [0.52, 0.74, 0.2, 0.42], [0.34, 0.62, 0.1, 0.3]], summer: [[0.2, 0.42, 0.05, 0], [0.3, 0.45, 0.06, 0], [0.45, 0.52, 0.12, 0.12]],
  autumn: [[0.86, 0.46, 0.05, 0.95], [0.74, 0.16, 0.03, 0.95], [0.56, 0.44, 0.13, 0.62]], winter: [[0.36, 0.28, 0.2, 0.85], [0.46, 0.38, 0.26, 0.85], [0.48, 0.44, 0.3, 0.75]],
}
const worn = new WeakMap<Game, { to: Dress; from?: number[][]; k: number; long: number }>()
/** Gives the land the colours of a season, over some seconds or at once. The picture follows with the next frame. */
export function seasoned(g: Game, s: SeasonLook, seconds = 0) { worn.set(g, { to: LOOKS[s], k: 0, long: seconds }) }
const values = () => [GLOBALS.gSeasonA.value, GLOBALS.gSeasonB.value, GLOBALS.gSeasonLow.value]
/** Once per frame. */
export function dresses(g: Game, dt: number) {
  const d = worn.get(g); if (!d || d.k === 1) return; const V = values(); d.from ??= V.map((v) => v.toArray()); d.k = d.long > 0 ? Math.min(1, d.k + dt / d.long) : 1
  for (let i = 0; i < 3; i++) { const a = d.from[i], b = d.to[i], { k } = d; V[i].set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k) }
}
/** The next scene begins without a season. */
export function undresses(g: Game) { if (worn.delete(g)) for (const v of values()) v.set(0, 0, 0, 0) }
