// Where one builds: const y = site(g, { at: [0, 40], turn: 0.6 }); tower(y); y.done(). Everything is given by its place as it is seen from the
// middle of the site, in metres: x to the left of whoever looks along its front, y up from its floor, z ahead; and all of it turns along.
import { type Entity, type Game, type Maker, type Prop, type PropOptions, type SculptOptions, type THREE } from 'geco'
import type { LampOptions } from './lights'
import { Letters, type Board } from './letters'
import { Mason, type BlockOptions, type Mat, type Outline, type V3, type Way } from './mason'
import { Notes } from './notes'

/** Options of g with a place as it is seen from here. */
type Here<K extends 'ivy' | 'ladder' | 'pole' | 'rope' | 'bar' | 'door'> = Omit<Parameters<Game[K]>[0], 'at'> & { at: V3 }
type Hint = Omit<Parameters<Game['camera']['hint']>[0], 'at' | 'look'> & { at: V3; look?: V3 }
/** Those who draw what lies ready. */
interface Tools { mason: Mason; letters: Letters; notes: Notes }

export class Yard {
  private readonly c: number; private readonly s: number
  constructor(readonly g: Game, private readonly tools: Tools, /** Its middle in the world. */ readonly at: readonly [number, number], /** Height of its floor. */ readonly up = 0, /** How far it is turned to the left. */ readonly turn = 0) { this.c = Math.cos(turn); this.s = Math.sin(turn) }
  /** A place in the world, for everything of g. */
  to(x: number, y: number, z: number): [number, number, number] { return [this.at[0] + x * this.c + z * this.s, this.up + y, this.at[1] - x * this.s + z * this.c] }
  /** And a place in the world as it is seen from here. */
  from({ x, y, z }: { x: number; y: number; z: number }): [number, number, number] { const a = x - this.at[0], b = z - this.at[1]; return [a * this.c - b * this.s, y - this.up, a * this.s + b * this.c] }
  /** The site as seen from another place in it, turned to the left: for houses that stand askew, or higher up. */
  turned([x, y, z]: V3, turn = 0) { const [a, b, c] = this.to(x, y, z); return new Yard(this.g, this.tools, [a, c], b, this.turn + turn) }

  // ---- what stands still: a wall more is no draw more (mason.ts) ----
  /** A block, by its middle and its size: stone, rubble, plaster, oak; run (blue), hands (yellow), push (red), chalk. */
  block(mat: Mat, [x, y, z]: V3, size: V3, o: BlockOptions = {}) { this.tools.mason.block(mat, this.to(x, y, z), size, { ...o, turn: (o.turn ?? 0) + this.turn }); return this }
  /** Something round that stands upright, by the middle of its foot: a tower, or with { top: 0 } a pointed roof. */
  drum(mat: Mat, [x, y, z]: V3, r: number, h: number, o?: { top?: number; sides?: number; air?: boolean }) { this.tools.mason.drum(mat, this.to(x, y, z), r, h, o); return this }
  /** A ledge round a tower, from one radius to another, which may change along the way (u: 0 to 1); part: from which way to which, as yaw is. */
  ring(mat: Mat, [x, y, z]: V3, r: readonly [number, number | ((u: number) => number)], h: number, part?: readonly [number, number], o?: { air?: boolean }) { this.tools.mason.ring(mat, this.to(x, y, z), r, h, part && [part[0] + this.turn, part[1] + this.turn], o); return this }
  /** An outline of x and y with a depth along z, by its middle: ramps, gables, and walls with holes in them. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], deep: number, [x, y, z]: V3, turn = 0, o?: { air?: boolean; holes?: readonly (readonly (readonly [number, number])[])[] }) { this.tools.mason.prism(mat, outline, deep, this.to(x, y, z), turn + this.turn, o); return this }
  /** A shape of your own, in metres from here. air: only to be seen. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o?: { air?: boolean }) { this.tools.mason.shape(mat, geo.rotateY(this.turn).translate(this.at[0], this.up, this.at[1]), o); return this }
  /** What build() makes thins out before every eye from which it hides somebody, all of it together: a roof, a wall. */
  over(way: Way, build: () => void) { this.tools.mason.over(way, build); return this }
  /** Words in chalk on a wall, or flat on the ground: '6 m'. face: the way one looks who reads it. */
  paint(text: string, [x, y, z]: V3, o: { tall?: number; face?: number; flat?: boolean } = {}) { this.tools.letters.paint(text, this.to(x, y, z), { ...o, face: (o.face ?? 0) + this.turn }); return this }
  /** A wooden sign with these words, which hardly shows while it is in somebody's way. It goes where stand() puts it, in the world. */
  board(text: string, way: Way): Board { return this.tools.letters.board(text, way) }
  /** Notes in the air, in the order in which a good leap passes them. whole: when somebody has taken all of them in one go. */
  notes(at: readonly V3[], whole?: () => void) { this.tools.notes.add(at.map((p) => this.to(...p)), whole); return this }
  /** Glass that shines from dusk on, by the middle of its foot: an outline of x and y on a wall that looks along face. */
  lit(outline: readonly (readonly [number, number])[], [x, y, z]: V3, face = 0) { this.tools.mason.pane(outline, this.to(x, y, z), face + this.turn); return this }
  /** A flag that waves, by the top of its pole. */
  flag(at: V3) { this.tools.mason.flag(this.to(...at)); return this }
  /** The light of a lamp from dusk on. */
  lamp([x, y, z]: V3, o?: LampOptions) { this.tools.mason.lights.lamp(this.to(x, y, z), o); return this }

  // ---- what g makes ----
  ivy(o: Here<'ivy'>) { return this.g.ivy({ ...o, at: this.to(...o.at), rot: (o.rot ?? 0) + this.turn }) }
  ladder(o: Here<'ladder'>) { return this.g.ladder({ ...o, at: this.to(...o.at), rot: (o.rot ?? 0) + this.turn }) }
  pole(o: Here<'pole'>) { return this.g.pole({ ...o, at: this.to(...o.at) }) }
  rope(o: Here<'rope'>) { return this.g.rope({ ...o, at: this.to(...o.at) }) }
  bar(o: Here<'bar'>) { return this.g.bar({ ...o, at: this.to(...o.at), rot: (o.rot ?? 0) + this.turn }) }
  bars(from: V3, to: V3, o?: Parameters<Game['bars']>[2]) { return this.g.bars(this.to(...from), this.to(...to), o) }
  rail(points: readonly V3[], o?: Parameters<Game['rail']>[1]) { return this.g.rail(points.map((p) => this.to(...p)), o) }
  door(o: Here<'door'>) { return this.g.door({ ...o, at: this.to(...o.at), rot: (o.rot ?? 0) + this.turn }) }
  /** Another view for whoever is there. */
  hint({ at, look, yaw, ...o }: Hint) { return this.g.camera.hint({ ...o, at: this.to(...at), ...(look && { look: this.to(...look) }), ...(o.size && { rot: (o.rot ?? 0) + this.turn }), ...(yaw !== undefined && { yaw: Array.isArray(yaw) ? yaw.map((a) => a + this.turn) : yaw + this.turn }) }) }
  /** A bush, a tree: something that grows, on a trellis too. All of a kind have one shape, which is one draw. */
  plant(name: string, [x, y, z]: V3, scale = 1, solid = true) { const [a, b, c] = this.to(x, y, z); return this.g.land!.plants.put(name, a, c, this.g.rng, { scale, variant: 0, ...(solid ? {} : { solid, y: b }) }) }
  /** A sculpted thing (docs: models) at a place. On a weak device it casts no shadow, and from 60 m on, where it is a few points of the picture, nobody draws it. */
  model([x, y, z]: V3, make: (m: Maker) => void, o: PropOptions & { sculpt?: SculptOptions } = {}): Prop { const { sculpt, ...put } = o, weak = this.g.render.quality.name === 'low' && { far: Math.min(put.far ?? 60, 60), shadow: false }; return this.g.model(make, sculpt).put({ ...put, pos: this.to(x, y, z), rot: (typeof put.rot === 'number' ? put.rot : 0) + this.turn, ...weak }) }

  /** All of it stands: now it is drawn, and no grass grows through it. Call it once, at the end; an error tells whoever forgets. */
  done() { const { mason, letters, notes } = this.tools; mason.done(); letters.done(); notes.done(); bare(this.g, mason.floors) }
}

/** A place to build on: its middle, how far it is turned to the left, and how high its floor lies (that of the ground there). The land has to be level so far round as one builds: g.world({ flat: [{ at: [0, 40], r: 12 }] }). */
export function site(g: Game, { at = [0, 0], turn = 0, up = g.groundAt(at[0], at[1]) }: { at?: readonly [number, number]; turn?: number; up?: number } = {}): Yard { return new Yard(g, { mason: new Mason(g), letters: new Letters(g), notes: new Notes(g) }, at, up, turn) }
/** The grass goes from within these lines, and from a hand's breadth beside them. */
export function bare({ land }: Game, lines: readonly Outline[]) {
  if (!land || !lines.length) return; const { terrain: t } = land, near = 0.3
  for (const l of lines) {
    const xs = l.map((p) => p[0]), zs = l.map((p) => p[1]), edges = l.map(([a, b], i) => { const [c, d] = l[(i + 1) % l.length], long = Math.hypot(c - a, d - b) || 1; return [a, b, (d - b) / long, (a - c) / long] as const })
    t.each(Math.min(...xs) - near, Math.min(...zs) - near, Math.max(...xs) + near, Math.max(...zs) + near, (k, x, z) => { if (edges.every(([a, b, nx, nz]) => (x - a) * nx + (z - b) * nz < near)) t.mask[k * 4 + 3] = 0 })
  } land.clear([...lines[0][0]], 0.1) // the land looks at its map again
}
/** Does anybody who plays stand within so many metres? What only sways, nods or flutters by itself rests while nobody does: from afar one does not see it, and it would cost as much. */
export const somebody = (g: Game, at: { x: number; z: number }, far = 34) => g.players.some((p) => !!p.entity && Math.hypot(p.entity.pos.x - at.x, p.entity.pos.z - at.z) < far)
/** Whoever of those who play is nearest to a place. */
export const nearest = (g: Game, [x, z]: readonly [number, number]) => { let best: Entity | undefined, d = Infinity; for (const { entity: e } of g.players) if (e?.alive) { const far = Math.hypot(e.pos.x - x, e.pos.z - z); if (far < d) { d = far; best = e } } return best }
