// Makes room in a landscape of g.world() for what is built on it.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { toVec, type Place } from '../../core/math'

interface Land { flatten(at: Place, r: number, height?: number): number; clear(at: Place, r: number): unknown }
/** The landscape of this scene, if there is one. */
export const landOf = (g: Game): Land | undefined => (g as any).land
/** Where something r metres around will stand. A landscape is made level and bare there first, unless the place says how high it is. */
export function siteOf(g: Game, at: Place | undefined, r: number, who: string): Vector3 {
  const p = toVec(at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), who), land = landOf(g); if (land && (at === undefined || (Array.isArray(at) && at.length === 2))) p.y = land.flatten([p.x, p.z], r) + 0.04; return p
}
