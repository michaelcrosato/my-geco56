// Ground on which nothing may be set down, each piece with the reason that players are told: a field says so of its squares.
import type { Game } from '../../game'

/** Why nothing may stand there; undefined: this one has nothing against it. */
export type Spared = (x: number, z: number) => string | undefined
const known = new WeakMap<Game, Set<Spared>>()
export function spare(g: Game, fn: Spared): () => void { let s = known.get(g); if (!s) known.set(g, s = new Set()); s.add(fn); return () => { s!.delete(fn) } }
export function sparedAt(g: Game, x: number, z: number): string | undefined { for (const f of known.get(g) ?? []) { const why = f(x, z); if (why) return why } return undefined }
export const noSpared = (g: Game) => { known.delete(g) }
