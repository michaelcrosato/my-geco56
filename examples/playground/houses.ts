// Houses with timber in their walls: house(y, { size: [6.4, 5.2], walls: ['wxdxw', '/w\\', 'x.w.x', '/w\\'], rise: 2.3 }), and lanes with doors in them.
// One goes into them. What stands between whoever is inside and their view makes way, the roof as a whole and each wall down to its foot, and
// is there again behind them. For everybody outside a house is solid, for their view as well.
import type { DoorOptions, Entity, THREE } from 'geco'
import type { Yard } from './builder'
import type { V3, Way } from './mason'

/** Metres that their walls are high, and how much of a wall stays when it makes way. */ export const HIGH = 2.6
const FOOT = 0.36, ACROSS = Math.PI / 2, AIR = { air: true } as const
type XZ = readonly [number, number]; type Who = Entity & { height: number }

/** A room round the middle of y, so wide and so deep, its ridge so many metres over its walls: says of its roof and walls when they make way. */
export class Room {
  /** Where one goes in: the middle of a doorway, half as wide as it is, and which way out is, 0 along +z. */ readonly doors: (readonly [x: number, z: number, wide: number, out: number])[] = []
  constructor(private readonly y: Yard, private readonly w: number, private readonly d: number, private readonly rise = 0) {}
  /** Whoever is farther off than this is asked nothing more. */
  private far({ pos: { x, z } }: Who) { return Math.abs(x - this.y.at[0]) + Math.abs(z - this.y.at[1]) > 34 }
  /** Between its walls and under its slopes? more: metres that count as well all round. */
  private under(p: THREE.Vector3, more = 0) { const [x, up, z] = this.y.from(p); return Math.abs(x) < this.w / 2 + more && Math.abs(z) < this.d / 2 + more && up > -1 && up < HIGH + 0.2 + this.rise * Math.max(0, 1 - 2 * Math.abs(x) / this.w) + more }
  /** Is somebody in there, on its floor, or in a doorway? Whoever comes out has not left before he is two steps away from it. */
  private lets(p: THREE.Vector3, open: boolean) { const [x, up, z] = this.y.from(p); return up < HIGH - 0.3 && (this.under(p) || up > -1 && this.doors.some(([a, b, wide, out]) => { const s = Math.sin(out), c = Math.cos(out), far = (x - a) * s + (z - b) * c; return far > -0.1 && far < (open ? 1.9 : 0.35) && Math.abs((x - a) * c - (z - b) * s) < wide + (open ? 0.7 : 0.2) })) }
  /** The view of somebody who has just gone out is still in there. It comes after them; for whoever stands still outside all of it is solid again. */
  private leaves(eye: THREE.Vector3, who: Who, open: boolean) { return open && this.under(eye, 0.3) && Math.hypot(who.vel.x, who.vel.z) > 1 }
  private readonly past = (eye: THREE.Vector3, who: Who, open: boolean) => !this.far(who) && (this.lets(who.pos, open) || this.leaves(eye, who, open))
  /** The roof goes for whoever is under it, and stays away for as long as their eye is. */
  readonly roof: Way = { past: this.past, hides: (eye, who, open) => !this.far(who) && (this.lets(who.pos, open) || this.under(eye, open ? 0.4 : 0.1)) }
  /** A wall of it, along x and so long, by the middle of its foot: it goes while it stands before whoever is in the room, or has just gone out. */
  wall(at: Yard, long: number, high = HIGH): Way {
    return { past: this.past, hides: (eye, who, open) => {
      if (this.far(who) || !this.lets(who.pos, open) && !this.under(eye, open ? 0.4 : 0.1)) return false; const more = open ? 0.5 : 0.2, [x, up, z] = at.from(who.pos), [a, b, c] = at.from(eye); if (z > 0 === c > 0) return false; const u = c / (c - z); if (Math.abs(a + (x - a) * u) > long / 2 + 0.2 + more) return false
      return b + (up + 0.5 * who.height - b) * u < high + more || b + (up + 0.95 * who.height - b) * u < high + more
    } }
  }
}
/** A wall between two rooms goes for whoever is in either. */
export const either = (...ways: readonly Way[]): Way => ({ hides: (...of) => ways.some((w) => w.hides(...of)), past: (...of) => ways.some((w) => (w.past ?? w.hides)(...of)) })
/** A wall along x or z between two places, with holes for doors: where along it, how wide, how high. way: when all but its foot makes way, and dress what hangs on it and goes along. */
export function wall(y: Yard, [x0, z0]: XZ, [x1, z1]: XZ, holes: readonly (readonly [at: number, wide: number, high?: number])[] = [], { high = HIGH, way, dress }: { high?: number; way?: Way; dress?(): void } = {}) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), a = along ? Math.min(x0, x1) : Math.min(z0, z1), b = along ? Math.max(x0, x1) : Math.max(z0, z1), doors = [...holes].sort((p, q) => p[0] - q[0])
  const put = (mat: 'plaster' | 'rubble' | 'stone', from: number, to: number, low: number, top: number, thick: number) => { if (to - from > 0.02) y.block(mat, along ? [(from + to) / 2, (low + top) / 2, z0] : [x0, (low + top) / 2, (from + to) / 2], along ? [to - from, top - low, thick] : [thick, top - low, to - from]) }
  const between = (fn: (from: number, to: number) => void) => { let at = a; for (const [p, w] of doors) { fn(at, p - w / 2); at = p + w / 2 } fn(at, b) }
  between((from, to) => put('rubble', from, to, 0, FOOT, 0.34)); const rest = () => { between((from, to) => put('plaster', from, to, FOOT - 0.04, high, 0.26)); for (const [p, w, h = 2.2] of doors) put('plaster', p - w / 2, p + w / 2, h, high, 0.26); put('stone', a - 0.1, b + 0.1, high, high + 0.1, 0.42); dress?.() }
  if (way) y.over(way, rest); else rest()
}
/** A beam on a wall that looks along +z, from one place on it to another. z: how far it stands out; where two cross they differ in that, or they would flicker. */
const beam = (y: Yard, x0: number, y0: number, x1: number, y1: number, wide = 0.16, z = 0.02) => { y.block('oak', [(x0 + x1) / 2, (y0 + y1) / 2, z], [0.09, wide, Math.hypot(x1 - x0, y1 - y0) + wide], { ...AIR, round: 0, turn: ACROSS, tip: -Math.atan2(y1 - y0, x1 - x0) }) }
/** A window with shutters on such a wall, by its middle. */
export function casement(y: Yard, [x, up, z]: V3, w = 0.84, h = 0.92, shutters = false) {
  y.lit([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [x, up, z + 0.03]).block('glass', [x, up, z], [w, h, 0.05], AIR).block('oak', [x, up - h / 2 - 0.05, z + 0.06], [w + 0.24, 0.09, 0.22], AIR).block('trim', [x, up + h / 2 + 0.03, z + 0.02], [w + 0.14, 0.08, 0.1], AIR).block('trim', [x, up, z + 0.025], [0.05, h, 0.05], AIR).block('trim', [x, up + 0.1, z + 0.025], [w, 0.045, 0.05], AIR)
  for (const s of [-1, 1]) { y.block('trim', [x + s * w / 2, up, z + 0.02], [0.08, h + 0.08, 0.1], AIR); if (shutters) y.block('leaf', [x + s * (w / 2 + 0.27), up, z + 0.03], [0.44, h, 0.06], AIR) }
}
/** The timber of a wall that looks along +z, by the middle of its foot. A letter for each field from left to right, as one sees it: w window, / and \ and x braces, d the place of a door, . nothing. */
export function timber(y: Yard, w: number, fields: string, low = FOOT, high = HIGH) {
  const n = fields.length, at = (i: number) => (i / n - 0.5) * w; beam(y, -w / 2, high - 0.09, w / 2, high - 0.09, 0.16, 0.026); for (let i = 0; i <= n; i++) beam(y, at(i), low, at(i), high - 0.1)
  ;[...fields].forEach((c, i) => {
    const l = at(i), r = at(i + 1); if (c !== 'd') beam(y, l, low + 0.04, r, low + 0.04, 0.16, 0.017 - 0.001 * (i % 2)); if (c === '/' || c === 'x') beam(y, l, low, r, high - 0.1, 0.13, 0.012); if (c === '\\' || c === 'x') beam(y, l, high - 0.1, r, low, 0.13, 0.015); if (c === 'w') casement(y, [(l + r) / 2, 1.5, 0.02], Math.min(0.84, w / n - 0.36), 0.92, w / n > 1.75)
  })
}
/** A roof whose ridge runs along z, over a house by its middle, so wide and so deep; rise: metres from its walls to the ridge. porch: the side, 1 or -1 along x, on which its eaves go on as a flat roof on posts; from there one gets up. */
export function roof(y: Yard, [w, d]: readonly [number, number], rise: number, o: { porch?: 1 | -1; over?: number; chimney?: V3 } = {}) {
  const over = o.over ?? 0.55, tip = Math.atan2(rise, w / 2), far = w / 2 + over, long = far / Math.cos(tip), deep = d + 2 * over, slope = (x: number) => HIGH + 0.1 + rise * (1 - 2 * Math.abs(x) / w)
  for (const s of [-1, 1] as const) {
    y.block('tiles', [s * (far / 2 + 0.05), slope(far / 2) + 0.09, 0], [deep, 0.14, long + 0.06], { turn: s * ACROSS, tip }); for (const e of [-1, 1]) y.block('oak', [s * far / 2, slope(far / 2) - 0.05, e * (deep / 2 - 0.03)], [0.09, 0.24, long], { ...AIR, turn: s * ACROSS, tip })
    if (o.porch !== s) { y.block('oak', [s * (far + 0.02), slope(far) + 0.03, 0], [0.08, 0.16, deep], AIR); continue }
    // Hands need an edge that is flat behind it.
    const up = slope(far) + 0.02; y.block('oak', [s * (far + 0.42), up, 0], [1, 0.12, deep]).block('hands', [s * (far + 0.94), up + 0.01, 0], [0.16, 0.18, deep + 0.04], { round: 0.03 }); for (const k of [-0.48, -0.27, 0.27, 0.48]) y.block('oak', [s * (far + 0.8), up / 2, k * deep], [0.14, up, 0.14]).block('oak', [s * (far + 0.8), up - 0.32, k * deep + 0.24 * (k > 0 ? -1 : 1)], [0.1, 0.1, 0.7], { ...AIR, tip: k > 0 ? 0.8 : -0.8 })
  }
  y.block('tiles', [0, slope(0) + 0.14, 0], [0.3, 0.12, deep + 0.04], AIR); if (o.chimney) { const [x, up, z] = o.chimney; y.block('stone', [x, up - 0.9, z], [0.9, 2.6, 0.9]).block('trim', [x, up + 0.42, z], [1.1, 0.14, 1.1]).block('dark', [x, up + 0.5, z], [0.6, 0.04, 0.6], AIR) }
  for (const e of [0, 1]) {
    const f = y.turned([0, HIGH + 0.1, e ? -d / 2 : d / 2], e * Math.PI), h = rise - 0.16; f.prism('plaster', [[-w / 2, 0], [w / 2, 0], [0, rise]], 0.24, [0, 0, -0.02]); const g = f.turned([0, 0, 0.1], 0), k = w / 2
    beam(g, -k, 0.08, k, 0.08, 0.16, 0.026); beam(g, 0, 0, 0, h); if (w > 7) { beam(g, -k / 2, h / 2, k / 2, h / 2, 0.16, 0.023); for (const s of [-1, 1]) { beam(g, s * k / 2, 0, s * k / 2, h / 2); beam(g, s * k / 2, 0.1, s * 0.1, h / 2 - 0.1, 0.13, 0.012); casement(g, [s * k / 4, h * 0.27 + 0.12, 0.05], 0.66, 0.72) } } else for (const s of [-1, 1]) beam(g, s * k / 2, 0, 0, h * 0.62, 0.13, 0.012)
  }
}
export interface HouseOptions {
  /** Metres wide, along x, and deep. */ size: XZ
  /** Its walls in letters (timber), each from left to right as one sees it from outside: the front, which looks along +z, then the one to the right of it, the back, the left one. A d leaves room for y.door; '' is no wall. */ walls: readonly [string, string, string, string]
  /** Metres from its walls to the ridge, which runs along z. */ rise: number
  /** The side, 1 or -1 along x, on which the eaves go on as a flat roof on posts, from which one gets up. */ porch?: 1 | -1
  /** Metres the roof stands out. */ over?: number
  /** Its place. */ chimney?: V3
}
/** A house to go into, by its middle: walls, a floor, a roof. Doors and furniture come after it, and stand in its room. */
export function house(y: Yard, { size: [w, d], walls, rise, ...more }: HouseOptions): Room {
  const room = new Room(y, w, d, rise); y.block('oak', [0, 0.015, 0], [w - 0.2, 0.03, d - 0.2], { round: 0 })
  walls.forEach((letters, k) => {
    if (!letters) return; const a = k * ACROSS, deep = (k % 2 ? w : d) / 2, long = k % 2 ? d : w, at = y.turned([Math.sin(a) * deep, 0, Math.cos(a) * deep], a), n = letters.length, doors = [...letters].flatMap((c, i) => c === 'd' ? [((i + 0.5) / n - 0.5) * long] : []); for (const x of doors) room.doors.push([Math.sin(a) * deep + Math.cos(a) * x, Math.cos(a) * deep - Math.sin(a) * x, 0.6, a])
    wall(at, [-long / 2, 0], [long / 2, 0], doors.map((x) => [x, 1.2] as const), { way: room.wall(at, long), dress: () => timber(at.turned([0, 0, 0.13]), long, letters) })
  })
  y.over(room.roof, () => roof(y, [w, d], rise, more)); return room
}
/** A lane under a roof, so long, along z, with doors right across it: where along it, how each looks, how wide it is. Whoever sprints does not slow down for any of them. walls: as those of a house; '' where another wall stands already. */
export function lane(y: Yard, long: number, doors: readonly (readonly [at: number, look: DoorOptions['look'], wide: number])[], walls: HouseOptions['walls'] = ['', '........', '', '........']): Room {
  const w = 4.4, room = house(y, { size: [w, long], walls, rise: 1.7, over: 0.4 }); for (const s of [1, -1]) room.doors.push([0, s * long / 2, w / 2, s > 0 ? 0 : Math.PI])
  for (const [z, look, wide] of doors) { wall(y, [0.15 - w / 2, z], [w / 2 - 0.15, z], [[0, wide]], { way: room.wall(y.turned([0, 0, z]), w - 0.2) }); y.door({ at: [0, 0, z], look, size: [wide, 2.2] }) }
  y.hint({ at: [0, 1, 0], size: [w + 0.6, 4, long + 2], pitch: 0.42, distance: 5.4 }) /* over the walls, so that one sees the next door */; return room
}
/** Somebody who is there while anybody is near enough to see him, and costs nothing else. */
export function lives(y: Yard, at: V3, make: () => Entity, far = 30) {
  const { g } = y, [x, , z] = y.to(...at); let e: Entity | undefined; void g.prepare(make)
  g.update(() => { let d = Infinity; for (const { entity: p } of g.players) if (p) d = Math.min(d, Math.hypot(p.pos.x - x, p.pos.z - z)); if (!e && d < far) e = make(); else if (e && d > far + 8) { e.remove(); e = undefined } })
}
