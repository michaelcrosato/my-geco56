// Places made of rooms: maps drawn with letters, dungeons, cities, villages, houses, and arenas in their styles. The pieces of a playground are in course.ts. Games that name none of these go without: tools/kits.mjs.
import type { Game, Plugin } from '../game'
import { check } from '../core/errors'
import type { Vector3 } from 'three'
import type { Eye } from '../render/eyes'
import { Level, type LevelHoldOptions, type LevelMapOptions, type LevelRoomOptions } from './level/level'
import { makeBuilding, makeCity, makeDungeon, makeVillage, type Building, type BuildingOptions, type City, type CityOptions, type Dungeon, type DungeonOptions, type Village, type VillageOptions } from './level/places'
import { makeArena, type Arena, type ArenaOptions } from './level/arena'
import type { MapText } from './level/map'
export { Level }
export { LevelHold } from './level/hold'
export { LevelThing } from './level/things'
export type { LevelMapOptions, LevelRoomOptions, LevelHoldOptions, Dungeon, DungeonOptions, City, CityOptions, Building, BuildingOptions, Village, VillageOptions, Arena, ArenaOptions }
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
  }
}
let live: Level[] = []
/** Did more than one eye look when all was worked out for this picture? Then each is told its own before its picture, also when a mirror has gone out of sight since. */
let several = false
export const levelPlugin: Plugin = {
  name: 'level', order: 0,
  install(g: Game) {
    const make = (map: MapText, o: LevelMapOptions = {}) => { const l = new Level(g, map, check(o, 'LevelMapOptions', 'g.level')); live.push(l); return l }
    ;(g as any)._levels = () => live.filter((l) => !l.gone); (g as any).roofAt = (p: Vector3) => { let y = Infinity; for (const l of live) if (!l.gone) { const c = l.ceiling(p); if (c > p.y /* not that of a cellar under him */ && c < y) y = c } return y }; g.level = make; g.dungeon = (o = {}) => makeDungeon(g, make, check(o, 'DungeonOptions', 'g.dungeon')); g.city = (o = {}) => makeCity(g, make, check(o, 'CityOptions', 'g.city'))
    g.building = ((o: BuildingOptions = {}) => makeBuilding(g, make, check(o, 'BuildingOptions', 'g.building'))) as Game['building']; g.village = (o = {}) => makeVillage(g, (b) => makeBuilding(g, make, b) as Building, check(o, 'VillageOptions', 'g.village'))
    g.arena = (o = {}) => makeArena(g, check(o, 'ArenaOptions', 'g.arena'))
  },
  sceneStart(g) { g.on('view', (_rig: unknown, eye: Eye) => { if (several) for (const l of live) if (!l.gone) l.viewed(eye) }); g.on('viewed', () => { if (several) for (const l of live) if (!l.gone && l.mine.length) return l.rested() }) },
  tick(_g, dt) { if (live.some((l) => l.gone)) live = live.filter((l) => !l.gone); for (const l of live) l.tick(dt) },
  frame(g, dt) {
    const { list } = g.render.eyes, { common } = g.render.gpu; several = list.length > 1; for (const l of live) l.mine.length = 0; if (common) { const { asks } = common; asks.LV_CUT = asks.LV_SUN = asks.LV_AGE = asks.LV_YEARS = false }
    for (const e of list) { let near: Level | undefined, d = Infinity; for (const l of live) { const q = l.gone ? Infinity : l.distanceTo(e.from); if (q < d) { d = q; near = l } } near?.mine.push(e) }
    const first = live.find((l) => l.mine[0] === list[0]); for (const l of live) if (!l.gone && l !== first) l.frame(dt); first?.frame(dt) /* last, for that of the first eye has the last word about the light */
  },
  draw(g) { if (g.render.jumped) this.frame!(g, 0, g.alpha) }, sceneEnd() { for (const l of live) if (!l.gone) l.dispose(); live = [] },
}
