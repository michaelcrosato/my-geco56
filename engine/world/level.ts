import type { Plugin } from '../game'
import { check } from '../core/errors'
import { Level, surfacesOf, type LevelOptions } from './level/level'
import { Door, doorMaker, type DoorOptions } from './level/doors'
import { patchLights } from './level/glsl'
import type { MapText } from './level/map'
export { Level, Door }
export type { LevelOptions, DoorOptions }
export type { LevelCell, LevelRoom } from './level/map'
export type { LevelLamp } from './level/light'
declare module '../game' {
  interface Game {
    /** Builds a place from a map drawn with letters: # wall, . floor, + door. See: ./geco docs levels */
    level(map: MapText, o?: LevelOptions): Level
    /** A door that opens for whoever comes near, or with a key. */
    door(o: DoorOptions): Door
  }
}
let live: Level[] = []
export const levelPlugin: Plugin = {
  name: 'level', order: 0,
  install(g) { patchLights(); g.level = (map, o = {}) => { const l = new Level(g, map, check(o, 'LevelOptions', 'g.level')); live.push(l); return l }; g.door = doorMaker(g, () => surfacesOf(g)) },
  tick() { for (const l of live) l.tick() }, frame(_g, dt) { for (const l of live) l.frame(dt) }, sceneEnd() { for (const l of live) l.dispose(); live = [] },
}
