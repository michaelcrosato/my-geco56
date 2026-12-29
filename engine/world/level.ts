import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check } from '../core/errors'
import type { Place } from '../core/math'
import type { Vector3 } from 'three'
import type { Eye } from '../render/eyes'
import { Level, surfacesOf, type LevelHoldOptions, type LevelMapOptions, type LevelRoomOptions } from './level/level'
import { Door, type DoorOptions } from './level/doors'
import { makeBuilding, makeCity, makeDungeon, makeVillage, type Building, type BuildingOptions, type City, type CityOptions, type Dungeon, type DungeonOptions, type Village, type VillageOptions } from './level/places'
import { Hazard, makeArena, makeBridge, makeFence, makeIsland, makePlatform, makeSpring, makeStairs, Platform, type Arena, type ArenaOptions, type BridgeOptions, type Fence, type FenceOptions, type HazardKind, type HazardOptions, type IslandOptions, type PlatformOptions, type SpringOptions, type StairsOptions } from './level/course'
import type { MapText } from './level/map'
import { endPool, poolOf } from './level/pool'
export { Level, Door, Platform, Hazard }
export { LevelHold } from './level/hold'
export { LevelThing } from './level/things'
export type { LevelMapOptions, LevelRoomOptions, LevelHoldOptions, DoorOptions, Dungeon, DungeonOptions, City, CityOptions, Building, BuildingOptions, Village, VillageOptions, Arena, ArenaOptions, BridgeOptions, Fence, FenceOptions, HazardKind, HazardOptions, IslandOptions, PlatformOptions, SpringOptions, StairsOptions }
export type { LevelCell, LevelRoom } from './level/map'
export type { LevelLamp } from './level/light'
export type { LevelCrossOptions } from './level/twin'
export type { LevelStyle } from './level/styles'
declare module '../game' {
  interface Game {
    /** Builds a place from a map drawn with letters: # wall, . floor, + door, = window, ~ water. Furnished and lit. See: ./geco docs levels */
    level(map: MapText, o?: LevelMapOptions): Level
    /** A generated dungeon, crypt, cave or space station with a start, an end, keys before locks and rewards in dead ends. */
    dungeon(o?: DungeonOptions): Dungeon
    /** A city: streets with crossings, pavements, parks, lit windows, parked and moving cars, towers on the horizon. */
    city(o?: CityOptions): City
    /** Houses round a square, on any ground, with ways, lamps, a well and a market. */
    village(o?: VillageOptions): Village
    /** One house. enterable: true gives it rooms, stairs and furniture. */
    building(o: BuildingOptions & { enterable: true }): Level
    building(o?: BuildingOptions): Building
    /** A walled place to fight in, with gates, torches and cover. */
    arena(o?: ArenaOptions): Arena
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
let live: Level[] = []
export const levelPlugin: Plugin = {
  name: 'level', order: 0,
  install(g: Game) {
    const make = (map: MapText, o: LevelMapOptions = {}) => { const l = new Level(g, map, check(o, 'LevelMapOptions', 'g.level')); live.push(l); return l }
    ;(g as any)._levels = () => live.filter((l) => !l.gone); (g as any).roofAt = (p: Vector3) => { let y = Infinity; for (const l of live) if (!l.gone) { const c = l.ceiling(p); if (c > p.y /* not that of a cellar under him */ && c < y) y = c } return y }; g.level = make; g.dungeon = (o = {}) => makeDungeon(g, make, check(o, 'DungeonOptions', 'g.dungeon')); g.city = (o = {}) => makeCity(g, make, check(o, 'CityOptions', 'g.city'))
    g.building = ((o: BuildingOptions = {}) => makeBuilding(g, make, check(o, 'BuildingOptions', 'g.building'))) as Game['building']; g.village = (o = {}) => makeVillage(g, (b) => makeBuilding(g, make, b) as Building, check(o, 'VillageOptions', 'g.village'))
    g.door = (o) => new Door(g, check(o, 'DoorOptions', 'g.door'), surfacesOf(g)); g.arena = (o = {}) => makeArena(g, check(o, 'ArenaOptions', 'g.arena')); g.fence = (points, name, o = {}) => makeFence(g, points, name, check(o, 'FenceOptions', 'g.fence')); g.stairs = (o) => makeStairs(g, check(o, 'StairsOptions', 'g.stairs')); g.bridge = (a, b, o = {}) => makeBridge(g, a, b, check(o, 'BridgeOptions', 'g.bridge'))
    g.platform = (o = {}) => makePlatform(g, check(o, 'PlatformOptions', 'g.platform')); g.island = (o) => makeIsland(g, check(o, 'IslandOptions', 'g.island')); g.spring = (o) => makeSpring(g, check(o, 'SpringOptions', 'g.spring')); g.hazard = ((kind: HazardKind, o: HazardOptions) => new Hazard(g, kind, check(o, 'HazardOptions', 'g.hazard'))) as Game['hazard']
  },
  sceneStart(g) { const several = () => g.render.eyes.list.length > 1; g.on('view', (_rig: unknown, eye: Eye) => { if (several()) for (const l of live) if (!l.gone) l.viewed(eye) }); g.on('viewed', () => { if (several()) for (const l of live) if (!l.gone && l.mine.length) return l.rested() }) },
  tick(_g, dt) { if (live.some((l) => l.gone)) live = live.filter((l) => !l.gone); for (const l of live) l.tick(dt) },
  frame(g, dt) {
    const { list } = g.render.eyes, { common } = g.render.gpu; for (const l of live) l.mine.length = 0; if (common) { const { asks } = common; asks.LV_CUT = asks.LV_SUN = asks.LV_AGE = asks.LV_YEARS = false }
    for (const e of list) { let near: Level | undefined, d = Infinity; for (const l of live) { const q = l.gone ? Infinity : l.distanceTo(e.from); if (q < d) { d = q; near = l } } near?.mine.push(e) }
    const first = live.find((l) => l.mine[0] === list[0]); for (const l of live) if (!l.gone && l !== first) l.frame(dt); first?.frame(dt) /* last, for that of the first eye has the last word about the light */; poolOf(g).frame(list, g.render.quality.view, g.render.jumped)
  },
  draw(g) { if (g.render.jumped) this.frame!(g, 0, g.alpha) }, sceneEnd() { for (const l of live) if (!l.gone) l.dispose(); live = []; endPool() },
}
