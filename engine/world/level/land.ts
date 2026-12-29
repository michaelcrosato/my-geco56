// Makes room in a landscape of g.world() for what is built on it.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { toVec, type Place } from '../../core/math'
import type { Taken } from '../plants'

interface Land { flatten(at: Place, r: number, height?: number): number; clear(at: Place, r: number): unknown; found(at: { x: number; z: number }, r: number, w: number, d: number, y?: number): Ground; leave(f: Ground): void; plants?: { remove(t: Taken): void } }
/** The ground under a house: whatever is built later beside it, no earth comes up through the floor. */
export interface Ground { x: number; z: number; w: number; d: number; y: number }
/** The landscape of this scene, if there is one. */
export const landOf = (g: Game): Land | undefined => (g as any).land
/** Does snow lie on it the whole year? */
export const whiteLand = (g: Game): boolean => (landOf(g) as any)?.ground?.spec.layers.a?.surface === 'snow'
/** Where something r metres around will stand. A landscape is made level and bare there first, unless the place says how high it is. */
export function siteOf(g: Game, at: Place | undefined, r: number, who: string): Vector3 {
  const p = toVec(at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), who), land = landOf(g); if (land && (at === undefined || (Array.isArray(at) && at.length === 2))) p.y = land.flatten([p.x, p.z], r) + 0.04; return p
}
/** The same for a house w by d metres, with what it stands on: land.leave(it) when the house goes. */
export function foundOf(g: Game, at: Place | undefined, r: number, w: number, d: number, who: string): { at: Vector3; on?: Ground } {
  const land = landOf(g), p = toVec(at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), who); if (!land) return { at: p }
  if (at === undefined || Array.isArray(at) && at.length === 2) { const on = land.found(p, r, w, d); p.y = on.y + 0.04; return { at: p, on } }
  const low = g.terrainHeight?.(p.x, p.z) ?? 0; return { at: p, on: Math.abs(low - p.y) < 3 ? land.found(p, r, w, d, p.y - 0.04) : undefined } // not under what floats, or lies deep below
}
/** Is there ground all round a place this wide and deep, no more than a step or two above or below it, of a land or a g.plane? Then whoever comes near sees it from outside. A place deep below a land, or high above it, nobody sees. On a steep slope the ground is near on some sides only. 0 nowhere, 1 here and there, 2 all round. */
export function grounded(g: Game, at: Vector3, w: number, d: number): 0 | 1 | 2 {
  let n = 0; const land = !!landOf(g); for (const off of land ? [3] : [3, 10]) for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) {
    const x = at.x + a * (w / 2 + off), z = at.z + b * (d / 2 + off); if (land) { if (Math.abs(g.terrainHeight!(x, z) - at.y) < 3) n++; continue }
    const h = g.physics.ray([x, at.y + 1, z], { x: 0, y: -1, z: 0 }, { max: 2.2 }); if (h && !h.entity?.tags.has('level')) n++
  } return n > (land ? 2 : 11) ? 2 : n > (land ? 0 : 3) ? 1 : 0
}
