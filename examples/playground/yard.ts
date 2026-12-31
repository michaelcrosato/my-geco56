// What a station is, and how the yard is put together from them. One record is five things: a place, a line for players, an address (#flips), a
// test, and a double who shows how it is done. The yard is 88 x 76 m, walled; the castle stands in the north (+Z), the lake in the south-west,
// and east is +X. No move lives here: the engine brings them.
import { fail, type Entity, type Game, type Player } from 'geco'
import { bell } from './bells'
import { site, type Yard } from './builder'
import { castle } from './castle'
import { garden, onPier, PIER, TRAILS } from './garden'
import { evening } from './hours'
import { drive, release, showing, type Body } from './keys'
import { beyond, HARBOUR, land, type Pit, type Plot } from './land'
import { LAP, LINE, run, WAYS } from './lap'
import type { Outline, V3 } from './mason'
import { signs } from './signs'
import { town } from './town'
export type { Yard } from './builder'

export interface Station {
  /** Also its address: #flips. */ id: string
  /** Its middle, and the way he looks there, in radians. */ at: readonly [number, number]; face?: number
  /** The way the view and its sign are turned, if that is another one: to look at what is behind his back. */ look?: number
  /** Where he begins, seen from the middle. */ from: readonly [number, number]
  /** Two or three words for a sign, and where it stands, seen from the middle: to the right of where he begins, if this does not say it. Few have one: what nobody would guess. One does for things that belong together, and the others say with whose sign they go. */ sign?: string; post?: readonly [number, number]; with?: string
  /** What to do here, for whoever plays: ten words at most, always "you", and buttons in brackets. Without a sign only somebody who stands still before it reads it. (What a move says of itself is for whoever builds games.) */ say?: string | string[]
  /** Moves and habits by name (engine/char/motion/law.ts, habits.ts). */ moves: string[]
  /** A bell that only the right move reaches. */ bell?: V3
  /** Holes in the ground, seen from the middle. */ pits?: readonly Pit[]
  build?(y: Yard): void
  /** The presses that do it, for the test, the film and the double: 'sprint 1, jump, until land' (keys.ts). */ show: string
  /** Is what moves there on its way as those presses need it? They wait for that. */ ready?(g: Game): boolean
}
/** One station. What it builds stands in the yard as soon as its file is in stations/index.ts. */
export const station = (s: Station): Station => s
/** Does anybody who plays stand within so many metres? What only sways, nods or flutters by itself rests while nobody does: from afar one does not see it, and it would cost as much. */
export const somebody = (g: Game, at: { x: number; z: number }, far = 34) => g.players.some((p) => !!p.entity && Math.hypot(p.entity.pos.x - at.x, p.entity.pos.z - at.z) < far)

/** Whoever of those who play is nearest to a place. */
export const nearest = (g: Game, [x, z]: readonly [number, number]) => { let best: Entity | undefined, d = Infinity; for (const { entity: e } of g.players) if (e?.alive) { const far = Math.hypot(e.pos.x - x, e.pos.z - z); if (far < d) { d = far; best = e } } return best }

/** Every place of the plan: middle x and z, size along x and along z. Nothing overlaps. */
export const PLACES = {
  green: [0, 0, 24, 24], trail: [19, -17, 16, 4], house: [35.5, -25, 17, 20], handwork: [20, -28, 14, 12], beams: [35, -9.5, 7, 6], vault: [35, -4.5, 7, 4], ditch: [35, 3, 7, 11], hoop: [35, 15, 7, 13],
  wallrun: [24, -4, 7, 16], gaps: [16.5, -9, 7, 8], narrow: [16.5, 0, 7, 8], jumps: [22, 11.2, 18, 10.2], shaft: [35, 29, 7, 12], roof: [10, 32.5, 42, 7], ledges: [24.5, 26, 13, 5], ladders: [11, 26, 8, 5], pole: [5.4, 26, 3, 5], ivy: [-3, 26.4, 11, 5.2], swing: [3, 19.4, 32, 6.2],
  hill: [-29, 23.1, 24, 21.8], lip: [-29, 8.5, 10, 7], hedges: [-29, -5, 8, 20], beam: [29.5, -3.4, 3.8, 13.4], quiet: [-38.2, -9.8, 9.6, 5], beds: [-18, -3.4, 10, 9.2], drops: [-18, 7.6, 9, 9], pond: [-28.5, -26.5, 30, 19], moving: [-6, -26.5, 13, 19], racks: [6.5, -28, 11, 14], bump: [-14, 32.5, 6, 4], belt: [-24, -2, 1.9, 10.4],
} as const satisfies Record<string, Plot>
/** The place a station stands in. */
export const placeOf = (s: Station) => Object.values(PLACES).find((p) => beyond(p, s.at[0], s.at[1]) <= 0)

/** Where somebody begins: a place, and the way he looks, and the view if that is another one. */
export interface Start { id: string; pos: [number, number, number]; yaw: number; look?: number; /** How far the view looks down, if it is not as usual. */ pitch?: number }
export interface Place {
  readonly stations: readonly Station[]
  /** The start of a station by its address, the one behind # if none is given, or that of the lawn. */ start(id?: string): Start
  /** Puts whoever is played there. */ begin(at: Start, who?: Player): void
  /** Does what a station shows, with the player's own buttons: its test and its film. */ show(id: string): Promise<void>
  /** Runs the lap, or runs it back. */ lap(back?: boolean): Promise<void>
  /** Goes one of the ways that no sign tells of (lap.ts). */ way(name: keyof typeof WAYS): Promise<void>
}
/** Where everything begins: at the end of the pier, the sun behind her shoulder, and the way goes ahead to the great tower. */
const HOME: Start = { id: '', pos: [onPier(-2.5)[0], 0.05, onPier(-2.5)[1]], yaw: PIER.turn, look: PIER.turn + 0.04, pitch: 0.02 }

export function yard(g: Game, stations: readonly Station[]): Place {
  const green: Plot = PLACES.green, clear: Plot[] = [green, [-6.5, -19.6, 13, 5.4], [-20.8, 24.4, 9.6, 4.6], ...stations.map(placeOf).filter((p) => p !== undefined)], round = TRAILS[0].line, starts = stations.map((s): [number, number] => [s.at[0] + s.from[0], s.at[1] + s.from[1]])
  // The lawn is mown on the green, before the raft and the steps, along the round and where stations stand; everywhere else the meadow grows.
  const mown = (x: number, z: number) => { let q = 1e4; for (const p of round) { const a = p.x - x, b = p.z - z; q = Math.min(q, a * a + b * b) } let d = Math.sqrt(q) - 2.7; for (const p of clear) d = Math.min(d, beyond(p, x, z) - 0.4); for (const [a, b] of starts) d = Math.min(d, Math.hypot(a - x, b - z) - 3); return d }
  const grass = land(g, { mown, trails: TRAILS, worn: starts.map(([x, z]) => [x, z, 0.9] as const), pits: stations.flatMap((s) => (s.pits ?? []).map((p) => ({ deep: p.deep, at: [p.at[0] + s.at[0], p.at[1] + s.at[1], p.at[2], p.at[3]] as Plot }))) })
  const all = site(g, { up: 0 }); garden(all); castle(all); town(all); for (const s of stations) { const y = all.turned([s.at[0], 0, s.at[1]]); s.build?.(y); if (s.bell) bell(y, s.bell, s.face) }
  const start = (id = location.hash.slice(1)): Start => { const s = stations.find((x) => x.id === id); if (!s) return HOME; const x = s.at[0] + s.from[0], z = s.at[1] + s.from[1]; return { id, pos: [x, g.groundAt(x, z), z], yaw: s.face ?? 0, look: s.look } }
  const begin = ({ pos, yaw, look = yaw, pitch = 0.15 }: Start, p = g.player) => { const e = p.entity as Body, cam = p.camera; release(p); e.pos.set(...pos); e.vel.set(0, 0, 0); e.yaw = yaw; e._snap(); cam.yaw = look; cam.pitch = pitch; cam.cut() }
  const show = (id: string) => { const s = stations.find((x) => x.id === id) ?? fail(`There is no station "${id}".`, `Stations: ${stations.map((x) => x.id).join(', ')}.`); begin(start(id)); return drive(g, showing(g, s)) }
  const lap = (back = false) => { const [a, b] = back ? [LAP.at(-1)!.to, LAP.at(-2)!.to] : [LINE, LAP[0].to]; begin({ id: '', pos: [a[0], g.groundAt(a[0], a[1]), a[1]], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); return drive(g, run(LAP, back ? 'back' : 'once')) }
  const way = (name: keyof typeof WAYS) => { begin(WAYS[name].from); return drive(g, run(WAYS[name].legs)) }, place: Place = { stations, start, begin, show, lap, way }
  signs(all, place); evening(all); all.done(); grass([...all.floors, ...[PLACES.beds, PLACES.belt, HARBOUR].map(([x, z, w, d]): Outline => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w / 2, z + b * d / 2] as const))])
  // The address can change while one plays: #hill brings him there.
  const hear = () => begin(start()); addEventListener('hashchange', hear); g.onEnd(() => removeEventListener('hashchange', hear)); return g.state.yard = place
}
