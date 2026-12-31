// Pieces of a playground: doors, platforms that move, islands, springs, traps, bridges, stairs and fences. Games that name none of them go without: tools/kits.mjs.
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check } from '../core/errors'
import type { Place } from '../core/math'
import { Hazard, makeBridge, makeFence, makeIsland, makePlatform, makeSpring, makeStairs, Platform, type BridgeOptions, type Fence, type FenceOptions, type HazardKind, type HazardOptions, type IslandOptions, type PlatformOptions, type SpringOptions, type StairsOptions } from './level/course'
import { Door, type DoorOptions } from './level/doors'
import { surfacesOf } from './level/surface'
export { Door, Platform, Hazard }
export type { DoorOptions, BridgeOptions, Fence, FenceOptions, HazardKind, HazardOptions, IslandOptions, PlatformOptions, SpringOptions, StairsOptions }
declare module '../game' {
  interface Game {
    /** A door that opens for whoever comes near, or with a key. */
    door(o: DoorOptions): Door
    /** A fence along a line: 'rails', 'picket', 'palisade', 'wire', 'stone', 'hedge' or a model's name. */
    fence(points: Place[], name?: string, o?: FenceOptions): Fence
    /** Stairs from one place up to another. */
    stairs(o: StairsOptions): Entity
    /** A bridge from one place to another. */
    bridge(from: Place, to: Place, o?: BridgeOptions): Entity
    /** A floating block. With move it travels and carries people; it can also spin or break away. */
    platform(o?: PlatformOptions): Platform
    /** A floating island of rock with a flat top. */
    island(o: IslandOptions): Platform
    /** Throws people up. */
    spring(o: SpringOptions): Entity
    /** A trap: 'spikes', 'saw', 'crusher', 'blade', 'roller', 'fire' or 'laser'. */
    hazard(kind: HazardKind, o: HazardOptions): Hazard
  }
}
export const coursePlugin: Plugin = {
  name: 'course', order: 0,
  install(g: Game) {
    g.door = (o) => new Door(g, check(o, 'DoorOptions', 'g.door'), surfacesOf(g)); g.fence = (points, name, o = {}) => makeFence(g, points, name, check(o, 'FenceOptions', 'g.fence')); g.stairs = (o) => makeStairs(g, check(o, 'StairsOptions', 'g.stairs')); g.bridge = (a, b, o = {}) => makeBridge(g, a, b, check(o, 'BridgeOptions', 'g.bridge'))
    g.platform = (o = {}) => makePlatform(g, check(o, 'PlatformOptions', 'g.platform')); g.island = (o) => makeIsland(g, check(o, 'IslandOptions', 'g.island')); g.spring = (o) => makeSpring(g, check(o, 'SpringOptions', 'g.spring')); g.hazard = ((kind: HazardKind, o: HazardOptions) => new Hazard(g, kind, check(o, 'HazardOptions', 'g.hazard'))) as Game['hazard']
  },
}
