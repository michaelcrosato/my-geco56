// What a station is, and how the yard is put together from them. One record is five things: a place, a line on a sign, an address (#flips), a
// test, and a double who shows how it is done. The yard is 88 x 76 m, walled; the castle stands in the north (+Z), the lake in the south-west,
// and east is +X. No move lives here: the engine brings them.
import { fail, type Game, type Maker, type Prop, type PropOptions, type SculptOptions, type THREE } from 'geco'
import { bell } from './bells'
import { castle } from './castle'
import { along, garden } from './garden'
import { drive, release, showing, type Body } from './keys'
import { beyond, land, type Pit, type Plot } from './land'
import { LAP, run, WAYS } from './lap'
import { Letters } from './letters'
import { Mason, type BlockOptions, type Mat, type V3 } from './mason'
import { Notes } from './notes'
import { signs } from './signs'
import { town } from './town'

export interface Station {
  /** Also its address: #flips. */ id: string
  /** Its middle, and the way he looks there, in radians. */ at: readonly [number, number]; face?: number
  /** The way the view and its sign are turned, if that is another one: to look at what is behind his back. */ look?: number
  /** Where he begins, seen from the middle. */ from: readonly [number, number]
  /** Two or three words for a sign, and where it stands, seen from the middle: to the right of where he begins, if this does not say it. One sign does for things that belong together: the others say with whose sign they go. A surprise has none. */ sign?: string; post?: readonly [number, number]; with?: string
  /** What to do here, for whoever plays: ten words at most, always "you", and buttons in brackets. (What a move says of itself is for whoever builds games.) */ say?: string | string[]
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

/** Every place of the plan: middle x and z, size along x and along z. Nothing overlaps. */
export const PLACES = {
  green: [0, 0, 24, 24], trail: [19, -17, 16, 4], house: [35.5, -25, 17, 20], handwork: [20, -28, 14, 12], beams: [35, -9.5, 7, 6], vault: [35, -4.5, 7, 4], ditch: [35, 3, 7, 11], hoop: [35, 15, 7, 13],
  wallrun: [24, -4, 7, 16], gaps: [16.5, -9, 7, 8], narrow: [16.5, 0, 7, 8], jumps: [22, 11.2, 18, 10.2], shaft: [35, 29, 7, 12], roof: [10, 32.5, 42, 7], ledges: [24.5, 26, 13, 5], ladders: [11, 26, 8, 5], pole: [5.4, 26, 3, 5], ivy: [-3, 26.4, 11, 5.2], swing: [3, 19.4, 32, 6.2],
  hill: [-29, 23.1, 24, 21.8], lip: [-29, 8.5, 10, 7], hedges: [-29, -5, 8, 20], beam: [29.5, -3.4, 3.8, 13.4], quiet: [-38.2, -9.8, 9.6, 5], beds: [-18, -3.4, 10, 9.2], drops: [-18, 7.6, 9, 9], pond: [-28.5, -26.5, 30, 19], moving: [-6, -26.5, 13, 19], racks: [6.5, -28, 11, 14], bump: [-14, 32.5, 6, 4], belt: [-24, -2, 1.9, 10.4],
} as const satisfies Record<string, Plot>
/** The place a station stands in. */
export const placeOf = (s: Station) => Object.values(PLACES).find((p) => beyond(p, s.at[0], s.at[1]) <= 0)

/** What a station builds with. All places are seen from its middle; heights count from the lawn. */
export class Yard {
  constructor(readonly g: Game, private readonly mason: Mason, private readonly letters: Letters, private readonly air: Notes, readonly at: readonly [number, number], private readonly up = 0, readonly turn = 0) {}
  /** The same place in the world, for everything of g. */
  to(x: number, y: number, z: number): [number, number, number] { const c = Math.cos(this.turn), s = Math.sin(this.turn); return [this.at[0] + x * c + z * s, this.up + y, this.at[1] - x * s + z * c] }
  /** And a place in the world as it is seen from here. */
  from({ x, y, z }: { x: number; y: number; z: number }): [number, number, number] { const c = Math.cos(this.turn), s = Math.sin(this.turn), a = x - this.at[0], b = z - this.at[1]; return [a * c - b * s, y - this.up, a * s + b * c] }
  /** The yard as seen from another place, turned to the left: for houses that stand askew, or higher up. */
  turned([x, y, z]: V3, turn: number) { const [a, b, c] = this.to(x, y, z); return new Yard(this.g, this.mason, this.letters, this.air, [a, c], b, this.turn + turn) }
  /** A block that stands still, by its middle and its size: stone, rubble, plaster, oak; run (blue), hands (yellow), push (red), chalk. */
  block(mat: Mat, [x, y, z]: V3, size: V3, o: BlockOptions = {}) { this.mason.block(mat, this.to(x, y, z), size, { ...o, turn: (o.turn ?? 0) + this.turn }); return this }
  /** Something round that stands upright, by the middle of its foot: a tower, or with { top: 0 } a pointed roof. */
  drum(mat: Mat, [x, y, z]: V3, r: number, h: number, o?: { top?: number; sides?: number; air?: boolean }) { this.mason.drum(mat, this.to(x, y, z), r, h, o); return this }
  /** A ledge round a tower, from one radius to another, which may change along the way (u: 0 to 1); part: from which way to which, as yaw is. */
  ring(mat: Mat, [x, y, z]: V3, r: readonly [number, number | ((u: number) => number)], h: number, part?: readonly [number, number], o?: { air?: boolean }) { this.mason.ring(mat, this.to(x, y, z), r, h, part && [part[0] + this.turn, part[1] + this.turn], o); return this }
  /** An outline of x and y with a depth along z, by its middle: ramps, gables, and walls with holes in them. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], deep: number, [x, y, z]: V3, turn = 0, o?: { air?: boolean; holes?: readonly (readonly (readonly [number, number])[])[] }) { this.mason.prism(mat, outline, deep, this.to(x, y, z), turn + this.turn, o); return this }
  /** A shape of your own. air: only to be seen. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o?: { air?: boolean }) { this.mason.shape(mat, geo.rotateY(this.turn).translate(this.at[0], this.up, this.at[1]), o); return this }
  /** What build() makes can thin out as a whole, as a roof does over whoever comes in: set there, 0 to 1. */
  over(build: () => void) { return this.mason.over(build) }
  /** Words in chalk on a wall, or flat on the ground: '1.4 m'. face: the way one looks who reads it. */
  paint(text: string, [x, y, z]: V3, o: { tall?: number; face?: number; flat?: boolean } = {}) { this.letters.paint(text, this.to(x, y, z), { ...o, face: (o.face ?? 0) + this.turn }); return this }
  /** Notes in the air, in the order in which a good leap passes them. whole: when he has taken all of them in one go. */
  notes(at: readonly V3[], whole?: () => void) { this.air.add(at.map((p) => this.to(...p)), whole); return this }
  /** A sculpted thing (docs: models) at a place. */
  model([x, y, z]: V3, make: (m: Maker) => void, o: PropOptions & { sculpt?: SculptOptions } = {}): Prop { const { sculpt, ...put } = o; return this.g.model(make, sculpt).put({ ...put, pos: this.to(x, y, z), rot: (typeof put.rot === 'number' ? put.rot : 0) + this.turn, ...(this.g.render.quality.name === 'low' && { shadow: false }) }) }
}

/** Where somebody begins: a place, and the way he looks, and the view if that is another one. */
export interface Start { id: string; pos: [number, number, number]; yaw: number; look?: number; /** How far the view looks down, if it is not as usual. */ pitch?: number }
export interface Place {
  readonly stations: readonly Station[]
  /** The start of a station by its address, the one behind # if none is given, or that of the lawn. */ start(id?: string): Start
  /** Puts whoever is played there. */ begin(at: Start): void
  /** Does what a station shows, with the player's own buttons: its test and its film. */ show(id: string): Promise<void>
  /** Runs the lap, or runs it back. */ lap(back?: boolean): Promise<void>
  /** Goes one of the ways that no sign tells of (lap.ts). */ way(name: keyof typeof WAYS): Promise<void>
}
/** Where everything begins: on the blue track, the sun behind her shoulder, arrows ahead, the great tower to the right. */
const HOME: Start = { id: '', pos: [-21.5, 0, -14], yaw: Math.PI / 2, look: 0.95, pitch: 0.01 }

export function yard(g: Game, stations: readonly Station[]): Place {
  const track = along(), clear: Plot[] = [PLACES.green, [-6.5, -19.6, 13, 5.4], [-20.8, 24.4, 9.6, 4.6], ...stations.map(placeOf).filter((p) => p !== undefined)]
  // Short grass on the green, before the raft and the steps, along the track and where stations stand; everywhere else the meadow grows.
  const mown = (x: number, z: number) => { let q = 1e4; for (const p of track) { const a = p.x - x, b = p.z - z; q = Math.min(q, a * a + b * b) } let d = Math.sqrt(q) - 2.7; for (const p of clear) d = Math.min(d, beyond(p, x, z) - 0.4); for (const s of stations) d = Math.min(d, Math.hypot(s.at[0] + s.from[0] - x, s.at[1] + s.from[1] - z) - 3); return d }
  // The trodden way from the green to the gate, and on to the town.
  const trodden = (x: number, z: number) => Math.abs(x + 14.5 + Math.sin(z / 6) * 0.5 + Math.max(0, z - 40) * 0.17) - 1.05 + Math.max(0, 11 - z) * 9 + Math.max(0, z - 70) * 9
  land(g, { mown, way: trodden, pits: stations.flatMap((s) => (s.pits ?? []).map((p) => ({ deep: p.deep, at: [p.at[0] + s.at[0], p.at[1] + s.at[1], p.at[2], p.at[3]] as Plot }))) })
  const mason = new Mason(g), letters = new Letters(g), notes = new Notes(g); const all = new Yard(g, mason, letters, notes, [0, 0]); garden(g, all); castle(all); town(all); for (const s of stations) { const y = new Yard(g, mason, letters, notes, s.at); s.build?.(y); if (s.bell) bell(y, s.bell, s.face) }
  const start = (id = location.hash.slice(1)): Start => { const s = stations.find((x) => x.id === id); if (!s) return HOME; const x = s.at[0] + s.from[0], z = s.at[1] + s.from[1]; return { id, pos: [x, g.groundAt(x, z), z], yaw: s.face ?? 0, look: s.look } }
  const begin = ({ pos, yaw, look = yaw, pitch = 0.15 }: Start) => { const e = g.player.entity as Body, cam = g.player.camera; release(g.player); e.pos.set(...pos); e.vel.set(0, 0, 0); e.yaw = yaw; e._snap(); cam.yaw = look; cam.pitch = pitch; cam.cut() }
  const show = (id: string) => { const s = stations.find((x) => x.id === id) ?? fail(`There is no station "${id}".`, `Stations: ${stations.map((x) => x.id).join(', ')}.`); begin(start(id)); return drive(g, showing(g, s)) }
  const lap = (back = false) => { const [a, b] = back ? [LAP.at(-1)!.to, LAP.at(-2)!.to] : [HOME.pos.filter((_, i) => i !== 1), LAP[0].to]; begin({ id: '', pos: [a[0], g.groundAt(a[0], a[1]), a[1]], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); return drive(g, run(LAP, back ? 'back' : 'once')) }
  const way = (name: keyof typeof WAYS) => { begin(WAYS[name].from); return drive(g, run(WAYS[name].legs)) }, place: Place = { stations, start, begin, show, lap, way }; signs(g, place, letters); mason.done(); notes.done()
  // The address can change while one plays: #hill brings him there.
  const hear = () => begin(start()); addEventListener('hashchange', hear); g.onEnd(() => removeEventListener('hashchange', hear)); return g.state.yard = place
}
