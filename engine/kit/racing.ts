// Racing: tracks, races with computer drivers and items, cups and the podium.
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import { forgetTrack, installTrack, trackOf } from '../world/track'
import { teach } from '../ai/bots'
import { installCeremony } from './ceremony'
import type { Player } from '../input/input'
import { Pilot, type PilotOptions } from './race/pilot'
import { Vehicle } from './vehicle'
import type { Match } from './match'
import { Cup, Race, type CupOptions, type RaceOptions } from './race/race'

export * from '../world/track'
export { Race, Racer, Cup } from './race/race'
export type { CupOptions, Difficulty, Entrant, FeelOptions, RaceOptions, RaceResult, RacerOptions, Standing } from './race/race'
export { Course } from './race/course'
export type { Gate, GateOptions, Ground } from './race/course'
export type { GateLook } from './race/posts'
export type { CeremonyOptions, HonourOptions } from './ceremony'
export type { Figure } from './figure'
export type { PilotOptions, RaceReport } from './race/pilot'
export { Danger } from './race/hazards'
export type { DangerPlace, RoadHazardOptions, SweepOptions } from './race/hazards'
export type { ItemOptions, ItemsOptions } from './race/items'
export { ITEMS } from './race/items'
export { Driver } from './race/driver'

export interface RaceCall {
  /** Starts a race: g.race({ track }) puts eight karts on the grid, counts down and runs it to the results. People take the last places of the grid. Without a road: g.race({ gates: [[0, 40], [60, 80], [20, 120]] }). */
  (o?: RaceOptions): Race
  /** The race of this scene, if there is one. */ readonly now?: Race
  /** Lets the computer press a person's own buttons, in a race or on any track: g.race.drive({ skill: 0.4 }) is somebody's first evening, 0.75 knows the game, 1 is an expert. For tests, films and to find out whether a race is close; in a script it is t.drive(). rest() lets go of the wheel, report tells how the race goes. */
  drive(o?: PilotOptions, player?: Player): Pilot
}
declare module '../game' {
  interface Game {
    /** Starts a race: g.race({ track }) puts eight karts on the grid, counts down and runs it to the results. People take the last places of the grid. g.race({ gates: [[0, 40], [60, 80], [20, 120]] }) is one without a road, over water, snow or grass or through the air. g.race.now is the one that is on. */
    race: RaceCall
    /** Several races for points: const cup = g.cup({ races: ['beach', 'snow'] }), then g.race({ track: g.track({ style: cup.now }), cup }). Tables, the next race and the podium follow by themselves. */
    cup(o: CupOptions): Cup
  }
}
const races = new WeakMap<Game, Race[]>(), loose = new WeakMap<Game, Map<Player, Pilot>>(), cups = new WeakMap<Game, { cup?: Cup; from: string; now: string; /** Pictures drawn of this scene. */ drawn: number }>()
export const racingPlugin: Plugin = {
  name: 'racing', order: 4,
  install(g) {
    installTrack(g); cups.set(g, { from: '', now: '', drawn: 0 })
    g.race = Object.defineProperty(((o = {}) => { check(o, 'RaceOptions', 'g.race'); const m = (g as { _round?: Match })._round, onGrid = (o: RaceOptions) => { const r = new Race(g, o, !!m); races.get(g)!.push(r); return r }; return m ? m._race(o, onGrid) : onGrid(o) }) as RaceCall, 'now', { get: () => races.get(g)?.filter((r) => !r.gone).at(-1) })
    g.race.drive = (o = {}, p = g.player) => { const r = g.race.now; if (r?.of(p)) return r.drive(o, p); const v = p.entity; if (!(v instanceof Vehicle)) fail(`g.race.drive(): ${p.name} drives nothing, and is in no race.`, "Give them something: g.vehicle('kart', { control: true }), or start a race: g.race({ gates: […] })."); const l = loose.get(g)!, was = l.get(p); if (was?.v === v && (o.skill === undefined || o.skill === was.skill)) { was.on = true; return was } const x = new Pilot(v, p, o); l.set(p, x); return x }
    teach('racer', (a, o, dt, mem) => { const v = g.race.now?.of(a.player)?.vehicle ?? a.e; if (v instanceof Vehicle || g.race.now?.of(a.player)) (mem.pilot ??= new Pilot(v as Vehicle, a.player, { skill: o.skill ?? a.skill }, g.race.now)).tick(dt) })
    g.cup = (o) => {
      check(o, 'CupOptions', 'g.cup'); if (!o?.races?.length) fail('g.cup() needs a list of races.', "Example: g.cup({ races: ['asphalt', 'beach', 'neon'] }).")
      // Coming from another race or a restart it goes on; from the title it begins anew.
      const c = cups.get(g)!; if (c.cup && c.from === g.sceneName && c.cup.o.races.length === o.races.length) { c.cup.o = o; return c.cup } return c.cup = new Cup(g, o)
    }
    installCeremony(g)
  },
  sceneStart(g) { races.set(g, []); loose.set(g, new Map()); const c = cups.get(g)!; c.drawn = 0; c.from = c.now; c.now = g.sceneName },
  sceneReady(g) { trackOf(g)?.dress() },
  tick(g, dt) { const t = trackOf(g); if (t) { t.dress(); t.tick(dt) } const l = races.get(g) ?? []; for (const r of [...l]) r.gone ? l.splice(l.indexOf(r), 1) : r.tick(dt); for (const x of loose.get(g)?.values() ?? []) x.tick(dt) },
  frame(g, dt) {
    trackOf(g)?.frame()
    const c = cups.get(g)!, e = c.cup?.cover; if (e && ++c.drawn > 2) { c.cup!.cover = undefined; e.classList.add('ui-out'); setTimeout(() => e.remove(), 450) }
    for (const r of races.get(g) ?? []) if (!r.gone) r.frame(dt)
  },
  sceneEnd(g) { races.set(g, []); forgetTrack(g) },
}
