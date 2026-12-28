// What a station is, and how the yard is put together from them. One record is five things: a place, a sign, an address (#flips), a test,
// and a double who shows how it is done. The yard is 88 x 76 m, walled, as he sees it from [0, -9] looking along +Z; left is +X.
// No move lives here: the engine brings them, and the signs say what the moves say about themselves.
import { fail, type Game, type Maker, type Prop, type PropOptions, type SculptOptions, type THREE } from 'geco'
import { along, garden } from './garden'
import { drive, release, showing, type Body } from './keys'
import { beyond, land, type Pit, type Plot } from './land'
import { LAP, run } from './lap'
import { Letters } from './letters'
import { Mason, type BlockOptions, type Mat, type V3 } from './mason'
import { Notes } from './notes'
import { signs } from './signs'

export interface Station {
  /** Also its address: #flips. */ id: string
  /** Its middle, and the way he looks there, in radians. */ at: readonly [number, number]; face?: number
  /** Where he begins, seen from the middle. */ from: readonly [number, number]
  /** Where the sign stands, seen from the middle. Default: to the right of where he begins. */ post?: readonly [number, number]
  /** Two or three words for the sign. */ sign: string
  /** What to do here, where the moves do not say it: below the sign's words come those of the moves. */ say?: string
  /** Moves and habits by name (engine/char/motion/law.ts, habits.ts). */ moves: string[]
  /** A bell that only the right move reaches. */ bell?: V3
  /** Holes in the ground, seen from the middle. */ pits?: readonly Pit[]
  build?(y: Yard): void
  /** The presses that do it, for the test, the film and the double: 'sprint 1, jump, until land' (keys.ts). */ show: string
  /** Is what moves there on its way as those presses need it? They wait for that. */ ready?(g: Game): boolean
}
/** One station. What it builds stands in the yard as soon as its file is in stations/index.ts. */
export const station = (s: Station): Station => s

/** Every place of the plan: middle x and z, size along x and along z. Nothing overlaps. */
export const PLACES = {
  green: [0, 0, 24, 24], trail: [19, -17, 16, 4], house: [35.5, -25, 17, 20], handwork: [20, -28, 14, 12], beams: [35, -9.5, 7, 6], vault: [35, -4.5, 7, 4], ditch: [35, 3, 7, 11], hoop: [35, 15, 7, 13],
  wallrun: [24, -4, 7, 16], gaps: [16.5, -9, 7, 8], narrow: [16.5, 0, 7, 8], jumps: [22, 12.5, 16, 13], shaft: [35, 29, 7, 12], roof: [10, 32.5, 42, 7], ledges: [24, 26, 14, 5], ladders: [9.5, 26, 14, 5], cliff: [-5, 26, 14, 5], swing: [1, 18.5, 24, 9],
  hill: [-29, 23, 24, 22], lip: [-29, 8.5, 10, 7], hedges: [-29, -5, 8, 20], beam: [29.5, -3.4, 3.8, 13.4], quiet: [-17.5, -9.8, 9.6, 4.2], ice: [-18, 7, 10, 9], drops: [-18, -3, 9, 9], pond: [-28.5, -26.5, 30, 19], moving: [-6, -26.5, 13, 19], racks: [6.5, -28, 11, 14], bump: [-14.2, 17.2, 3.4, 10], belt: [-24, -2, 1.9, 10.4],
} as const satisfies Record<string, Plot>
/** The place a station stands in. */
export const placeOf = (s: Station) => Object.values(PLACES).find((p) => beyond(p, s.at[0], s.at[1]) <= 0)

/** What a station builds with. All places are seen from its middle; heights count from the lawn. */
export class Yard {
  constructor(readonly g: Game, private readonly mason: Mason, private readonly letters: Letters, private readonly air: Notes, readonly at: readonly [number, number]) {}
  /** The same place in the world, for everything of g. */
  to(x: number, y: number, z: number): [number, number, number] { return [this.at[0] + x, y, this.at[1] + z] }
  /** A block that stands still, by its middle and its size: stone, rubble, plaster, oak; run (blue), hands (yellow), push (red), chalk. */
  block(mat: Mat, [x, y, z]: V3, size: V3, o?: BlockOptions) { this.mason.block(mat, this.to(x, y, z), size, o); return this }
  /** An outline of x and y with a depth along z, by its middle: ramps, gables. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], deep: number, [x, y, z]: V3, turn?: number, o?: { air?: boolean }) { this.mason.prism(mat, outline, deep, this.to(x, y, z), turn, o); return this }
  /** A shape of your own. air: only to be seen. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o?: { air?: boolean }) { this.mason.shape(mat, geo.translate(this.at[0], 0, this.at[1]), o); return this }
  /** Words in chalk on a wall, or flat on the ground: '1.4 m'. face: the way one looks who reads it. */
  paint(text: string, [x, y, z]: V3, o?: { tall?: number; face?: number; flat?: boolean }) { this.letters.paint(text, this.to(x, y, z), o); return this }
  /** Notes in the air, in the order in which a good leap passes them. whole: when he has taken all of them in one go. */
  notes(at: readonly V3[], whole?: () => void) { this.air.add(at.map((p) => this.to(...p)), whole); return this }
  /** A sculpted thing (docs: models) at a place. */
  model([x, y, z]: V3, make: (m: Maker) => void, o: PropOptions & { sculpt?: SculptOptions } = {}): Prop { const { sculpt, ...put } = o; return this.g.model(make, sculpt).put({ pos: this.to(x, y, z), ...put }) }
}

/** Where somebody begins: a place, and the way he looks. */
export interface Start { id: string; pos: [number, number, number]; yaw: number }
export interface Place {
  readonly stations: readonly Station[]
  /** The start of a station by its address, the one behind # if none is given, or that of the lawn. */ start(id?: string): Start
  /** Puts whoever is played there. */ begin(at: Start): void
  /** Does what a station shows, with the player's own buttons: its test and its film. */ show(id: string): Promise<void>
  /** Runs the lap, or runs it back. */ lap(back?: boolean): Promise<void>
}
/** The start of the lawn: the ring lies ahead, the town beyond it. */
const HOME: Start = { id: '', pos: [0, 0, -9], yaw: 0 }

export function yard(g: Game, stations: readonly Station[]): Place {
  const track = along(), clear: Plot[] = [PLACES.green, [-6.5, -19.6, 13, 5.4], [-20.8, 24.4, 9.6, 4.6], ...stations.map(placeOf).filter((p) => p !== undefined)]
  // Short grass on the green, before the raft and the steps, along the track and where stations stand; everywhere else the meadow grows.
  const mown = (x: number, z: number) => { let d = 99; for (const p of track) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - 2.7); for (const p of clear) d = Math.min(d, beyond(p, x, z) - 0.4); for (const s of stations) d = Math.min(d, Math.hypot(s.at[0] + s.from[0] - x, s.at[1] + s.from[1] - z) - 3); return d }
  // The trodden way from the green to the gate, and on to the town.
  const way = (x: number, z: number) => Math.abs(x + 14.5 + Math.sin(z / 6) * 0.5 + Math.max(0, z - 40) * 0.17) - 1.05 + Math.max(0, 11 - z) * 9 + Math.max(0, z - 70) * 9
  land(g, { mown, way, pits: stations.flatMap((s) => (s.pits ?? []).map((p) => ({ deep: p.deep, at: [p.at[0] + s.at[0], p.at[1] + s.at[1], p.at[2], p.at[3]] as Plot }))) })
  const mason = new Mason(g), letters = new Letters(g), notes = new Notes(g); garden(g, new Yard(g, mason, letters, notes, [0, 0]), mason); for (const s of stations) s.build?.(new Yard(g, mason, letters, notes, s.at))
  const start = (id = location.hash.slice(1)): Start => { const s = stations.find((x) => x.id === id); if (!s) return HOME; const x = s.at[0] + s.from[0], z = s.at[1] + s.from[1]; return { id, pos: [x, g.groundAt(x, z), z], yaw: s.face ?? 0 } }
  // The view begins behind his back, or turned by as little as it takes to see him from head to foot: a wall may stand there, or a sign.
  const seen = (e: Body, yaw: number) => {
    let best = yaw, least = Infinity; for (let i = 0; i < 12; i++) {
      const by = (i & 1 ? 1 : -1) * (i + 1 >> 1) * Math.PI / 6, a = yaw + by; let hidden = 0.4 * Math.abs(by)
      for (const high of [0.5, 1.1, 1.6]) if (g.physics.ray([e.pos.x, e.pos.y + high, e.pos.z], [-Math.sin(a), (2.4 - high) / 4.6, -Math.cos(a)], { max: 4.6, ignore: e })) hidden++; if (hidden < least) { least = hidden; best = a }
    } return best
  }
  const begin = ({ pos, yaw }: Start) => { const e = g.player.entity as Body, cam = g.player.camera; release(g.player); e.pos.set(...pos); e.vel.set(0, 0, 0); e.yaw = yaw; e._snap(); cam.yaw = seen(e, yaw); cam.cut() }
  const show = (id: string) => { const s = stations.find((x) => x.id === id) ?? fail(`There is no station "${id}".`, `Stations: ${stations.map((x) => x.id).join(', ')}.`); begin(start(id)); return drive(g, showing(g, s)) }
  const lap = (back = false) => { const [a, b] = back ? [LAP.at(-1)!.to, LAP.at(-2)!.to] : [HOME.pos.filter((_, i) => i !== 1), LAP[0].to]; begin({ id: '', pos: [a[0], g.groundAt(a[0], a[1]), a[1]], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); return drive(g, run(LAP, back ? 'back' : 'once')) }
  const place: Place = { stations, start, begin, show, lap }; signs(g, place, mason, letters); mason.done(); letters.done(); notes.done()
  // The address can change while one plays: #hill brings him there.
  const hear = () => begin(start()); addEventListener('hashchange', hear); g.onEnd(() => removeEventListener('hashchange', hear)); return g.state.yard = place
}
