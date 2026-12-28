// Makes room in a landscape of g.world() for what is built on it.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { toVec, type Place } from '../../core/math'

interface Land { flatten(at: Place, r: number, height?: number): number; clear(at: Place, r: number): unknown }
/** The landscape of this scene, if there is one. */
export const landOf = (g: Game): Land | undefined => (g as any).land
/** Does snow lie on it the whole year? */
export const whiteLand = (g: Game): boolean => (landOf(g) as any)?.ground?.spec.layers.a?.paint === 'snow'
/** Where something r metres around will stand. A landscape is made level and bare there first, unless the place says how high it is. */
export function siteOf(g: Game, at: Place | undefined, r: number, who: string): Vector3 {
  const p = toVec(at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), who), land = landOf(g); if (land && (at === undefined || (Array.isArray(at) && at.length === 2))) p.y = land.flatten([p.x, p.z], r) + 0.04; return p
}
/** Is there ground all round a place this wide and deep, no more than a step or two above or below it, of a land or a g.plane? Then whoever comes near sees it from outside. A place deep below a land, or high above it, nobody sees. */
export function grounded(g: Game, at: Vector3, w: number, d: number): boolean {
  let n = 0; for (const off of [3, 10]) for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) { const x = at.x + a * (w / 2 + off), z = at.z + b * (d / 2 + off), land = landOf(g) && g.terrainHeight?.(x, z); if (land !== undefined) { if (Math.abs(land - at.y) < 3) n++; continue } const h = g.physics.ray([x, at.y + 1, z], { x: 0, y: -1, z: 0 }, { max: 2.2 }); if (h && !h.entity?.tags.has('level')) n++ } return n > 11
}
