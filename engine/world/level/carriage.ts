// A metro carriage that has stopped for good. One goes through it from end to end, and in and out by its doors where it stands at a platform.
// Its floor is as high as the platform; its origin lies in the middle of that floor, and it looks along +Z.
import type { Maker } from '../../render/sculpt'
import type { Level, PlaceOptions } from './level'
import type { LevelRoom } from './map'
import type { LevelThing } from './things'

/** Half as wide and half as long as it is; where its doors are along a side, and half as wide as they are. */
const WIDE = 1.4, LONG = 6.2, DOORS = [-3.9, 0, 3.9], DOOR = 0.65, ROOF = 2.12, SILL = 0.92, TOP = 1.76
/** Pieces of a side between its doors, and the windows in each. */
const SIDES: [from: number, to: number, windows: [number, number][]][] = [[-LONG, -4.55, [[-5.95, -4.8]]], [-3.25, -0.65, [[-3.07, -2.02], [-1.88, -0.83]]], [0.65, 3.25, [[0.83, 1.88], [2.02, 3.07]]], [4.55, LONG, [[4.8, 5.95]]]]
const LACQUER = '#6b221b', CREAM = '#b3a684', IRON = '#2f3131', STEEL = '#84898a', LEATHER = '#4e2a1c', LINING = '#6d5437', X = Math.PI / 2

/** Its body, with the doors of the sides that are named standing open: 1 to its left, which is +X, -1 to its right. */
const body = (open: number[]) => (m: Maker) => {
  const bar = (w: number, h: number, a: number, b: number, x: number, y: number, bevel = 0.006) => m.box(w, h, b - a, bevel).at(x, y + h / 2, (a + b) / 2)
  m.paint('#3b332b', 'wood'); m.box(2.7, 0.1, LONG * 2, 0.01).at(0, -0.05, 0); for (let i = 0; i < 9; i++) m.box(0.03, 0.012, LONG * 2 - 0.2, 0).at(-0.48 + i * 0.12, 0.003, 0)
  for (const s of [-1, 1]) {
    for (const [a, b, windows] of SIDES) {
      m.paint(LACQUER, 'paint'); bar(0.05, SILL + 0.32, a, b, s * (WIDE - 0.025), -0.32); m.paint(CREAM, 'paint'); bar(0.056, 0.05, a, b, s * (WIDE - 0.022), SILL - 0.06, 0.004); bar(0.05, ROOF - TOP, a, b, s * (WIDE - 0.025), TOP); m.paint(LINING, 'wood'); bar(0.03, SILL, a, b, s * (WIDE - 0.066), 0); bar(0.03, ROOF - TOP, a, b, s * (WIDE - 0.066), TOP)
      const posts = [a, ...windows.flat(), b]; for (let i = 0; i < posts.length; i += 2) { m.paint(CREAM, 'paint'); bar(0.05, TOP - SILL, posts[i], posts[i + 1], s * (WIDE - 0.025), SILL); m.paint(LINING, 'wood'); bar(0.03, TOP - SILL, posts[i], posts[i + 1], s * (WIDE - 0.066), SILL) }
      // Benches along the sides, one for each piece.
      const c = (a + b) / 2, l = b - a - 0.16; m.paint(LEATHER, 'gloss'); m.box(0.46, 0.12, l, 0.035).at(s * 1.08, 0.42, c); m.box(0.1, 0.4, l, 0.035).turn(0, 0, s * -0.12).at(s * 1.27, 0.68, c); m.paint(LINING, 'wood'); m.box(0.4, 0.34, l - 0.04, 0.006).at(s * 1.1, 0.19, c); for (const e of [a + 0.06, b - 0.06]) { m.paint(STEEL, 'metal'); m.pipe([[s * 0.84, 0.02, e], [s * 0.84, 1.35, e], [s * 1.3, 1.35, e]], 0.015, 0.1) }
    }
    for (const z of DOORS) { // two leaves, shut or pushed into the sides
      m.paint(CREAM, 'paint'); m.box(0.05, ROOF - 1.98, DOOR * 2, 0.004).at(s * (WIDE - 0.025), (ROOF + 1.98) / 2, z); m.paint(STEEL, 'metal'); m.box(0.1, 0.02, DOOR * 2, 0.003).at(s * (WIDE - 0.03), 0.005, z)
      for (const e of [-1, 1]) { const at = z + e * (open.includes(s) ? DOOR * 1.32 : DOOR / 2), x = s * (WIDE - (open.includes(s) ? 0.1 : 0.03)); m.paint(LACQUER, 'paint'); m.box(0.036, 0.95, DOOR - 0.01, 0.006).at(x, 0.485, at); m.box(0.036, 0.22, DOOR - 0.01, 0.006).at(x, 1.86, at); for (const q of [-1, 1]) m.box(0.036, 0.8, 0.09, 0.006).at(x, 1.35, at + q * (DOOR / 2 - 0.05)) }
      m.paint(STEEL, 'metal'); for (const e of [-1, 1]) m.cylinder(0.018, 2.3).at(s * 0.7, 1.15, z + e * 0.72)
    }
    // Rails with straps to hold on to.
    m.paint(STEEL, 'metal'); m.cylinder(0.014, LONG * 2 - 0.5).turn(X, 0, 0).at(s * 0.62, 1.96, 0); for (let i = 0; i < 15; i++) { const z = -5.4 + i * 0.77 + (i % 3) * 0.06, lean = m.rng.range(-0.12, 0.12); m.paint(LEATHER); m.box(0.022, 0.2, 0.006, 0).turn(lean, 0, 0).at(s * 0.62, 1.86, z); m.paint(CREAM, 'plastic'); m.ring(0.055, 0.009).turn(X + lean, 0, 0).at(s * 0.62, 1.71, z + lean * 0.2) }
    m.paint('#8a7a58', 'print'); for (const z of [-2, 2, -5.4, 5.4]) m.box(0.006, 0.24, 0.8, 0).at(s * (WIDE - 0.085), 1.93, z)
  }
  for (const e of [-1, 1]) { // its ends: a door in the middle that stands open, a window on both sides of it, lamps
    const z = e * (LONG - 0.03); for (const s of [-1, 1]) { m.paint(LACQUER, 'paint'); m.box(1.0, SILL + 0.32, 0.06, 0.008).at(s * 0.89, (SILL - 0.32) / 2, z); m.paint(CREAM, 'paint'); m.box(1.0, ROOF - TOP + 0.2, 0.06, 0.008).at(s * 0.89, (ROOF + TOP + 0.2) / 2, z); for (const x of [0.44, 1.32]) m.box(0.12, TOP - SILL, 0.06, 0.006).at(s * x, (TOP + SILL) / 2, z); m.paint(IRON, 'metal'); m.cylinder(0.12, 0.08).turn(X, 0, 0).at(s * 1.05, 0.42, z + e * 0.05); m.paint('#c9c4ae', 'gloss'); m.cylinder(0.095, 0.02).turn(X, 0, 0).at(s * 1.05, 0.42, z + e * 0.09) }
    m.paint(CREAM, 'paint'); m.box(0.8, 0.36, 0.06, 0.006).at(0, ROOF + 0.02, z); m.paint(LACQUER, 'paint'); m.group(() => { m.box(0.72, 0.95, 0.04, 0.006).at(0.36, 0.49, 0); m.box(0.72, 0.2, 0.04, 0.006).at(0.36, 1.85, 0); for (const x of [0.05, 0.67]) m.box(0.1, 0.8, 0.04, 0.006).at(x, 1.35, 0) }).turn(0, e * 1.75 + (e < 0 ? Math.PI : 0), 0).at(-0.39, 0, z - e * 0.05)
    m.paint(IRON, 'metal'); m.box(2.5, 0.2, 0.16, 0.02).at(0, -0.3, e * (LONG + 0.06)); m.cylinder(0.09, 0.3).turn(X, 0, 0).at(0, -0.34, e * (LONG + 0.2)); m.box(0.26, 0.3, 0.12, 0.03).at(0, -0.34, e * (LONG + 0.36))
  }
  // Bogies, wheels on the rails, and what hangs between them.
  m.paint(IRON, 'metal'); for (const c of [-4.1, 4.1]) { for (const s of [-1, 1]) { m.box(0.12, 0.24, 2.5, 0.02).at(s * 0.98, -0.36, c); for (const z of [-0.8, 0.8]) { m.cylinder(0.38, 0.12, { sides: 22 }).turn(0, 0, X).at(s * 0.76, -0.33, c + z); m.cylinder(0.1, 0.12).turn(0, 0, X).at(s * 1.07, -0.33, c + z) } } for (const z of [-0.8, 0.8]) m.cylinder(0.07, 1.6).turn(0, 0, X).at(0, -0.33, c + z); m.box(1.9, 0.18, 0.4, 0.02).at(0, -0.3, c) }
  m.paint('#3a3d3b', 'paint'); for (const [x, z, w, l] of [[-0.7, -0.9, 1, 1.5], [0.72, 0.5, 0.9, 2], [-0.75, 1.3, 0.8, 0.9]]) m.box(w, 0.4, l, 0.03).at(x, -0.36, z); m.paint(IRON, 'metal'); m.cylinder(0.16, 1.4).turn(X, 0, 0).at(0.1, -0.36, -1.9)
}
/** Its roof goes when somebody looks in from above. */
const roof = (m: Maker) => {
  const arc = (r: number, h: number, y: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12); return [Math.cos(a) * r, y + Math.sin(a) ** 0.8 * h] }), long = LONG * 2 + 0.1; m.paint('#43474a', 'paint'); m.plate([...arc(WIDE + 0.02, 0.5, ROOF - 0.02), ...arc(WIDE - 0.04, 0.46, ROOF - 0.02).reverse()], long, 0.004); m.paint(CREAM, 'paint'); m.plate([...arc(WIDE - 0.045, 0.45, ROOF - 0.02), ...arc(WIDE - 0.08, 0.42, ROOF - 0.02).reverse()], long - 0.12, 0.002)
  m.paint('#43474a', 'paint'); for (const z of [-4, -1.4, 1.4, 4]) { m.box(0.5, 0.16, 0.9, 0.04).at(0, ROOF + 0.53, z); m.paint(IRON, 'metal'); m.box(0.3, 0.02, 0.5, 0.004).at(0, ROOF + 0.4, z); m.paint('#43474a', 'paint') }
}
export const CARRIAGE: Record<string, (m: Maker) => void> = { carriage: body([]), carriage_open: body([1]), carriage_through: body([1, -1]), carriage_roof: roof }

/** Stands one on a track: x, z its middle, floor the height of its floor. open: the sides with a platform. */
export function standCarriage(l: Level, room: LevelRoom, x: number, floor: number, z: number, alongX: boolean, open: number[], bed: number): LevelThing {
  // The side that opens is turned to the platform: +X of the model.
  const turn = open.length === 1 && open[0] < 0, yaw = (alongX ? Math.PI / 2 : 0) + (turn ? Math.PI : 0), c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw)), at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c], put: PlaceOptions = { room: room.id, floor: room.floor }, own = open.length ? [1, -1].slice(0, open.length) : []
  const t = l.place(own.length > 1 ? 'carriage_through' : own.length ? 'carriage_open' : 'carriage', x, floor, z, yaw, put)!; t.stills.push(...l.stills.object('furniture:carriage_roof', () => l.furniture('carriage_roof').root, l.stills.matrix(x, floor, z, yaw), { room: room.id, top: true }))
  const solid = (u: number, v: number, w: number, y: number, h: number, d: number) => { const [px, pz] = at(u, v); t.solids.push(l.bulk.length); l.bulk.push({ shape: 'box', x: px, y: floor + y, z: pz, w, h, d, yaw }) }, shade = (u: number, v: number, hx: number, hz: number, h: number) => { const [px, pz] = at(u, v); l.lows.push({ x: px, z: pz, hx, hz, yaw, h, round: false, floor: room.floor }) }
  solid(0, 0, WIDE * 2 - 0.04, -bed, bed, LONG * 2); solid(0, 0, WIDE * 2, ROOF + 0.24, 0.2, LONG * 2); shade(0, 0, WIDE - 0.1, LONG, 0.02)
  for (const e of [1, -1]) {
    const walls: [number, number][] = own.includes(e) ? SIDES.map(([a, b]) => [a, b]) : [[-LONG, LONG]]; for (const [a, b] of walls) { solid(e * (WIDE - 0.05), (a + b) / 2, 0.1, 0, ROOF + 0.3, b - a); shade(e * (WIDE - 0.05), (a + b) / 2, 0.04, (b - a) / 2, SILL) }
    for (const [a, b, windows] of SIDES) { solid(e * 1.1, (a + b) / 2, 0.52, 0, 0.46, b - a - 0.1); for (const [p, q] of windows) { const [px, pz] = at(e * (WIDE - 0.045), (p + q) / 2); t.stills.push(...l.stills.box({ tint: '#8fa5a0', rough: 0.1, opacity: 0.16 }, 0.012, TOP - SILL, q - p, px, floor + (TOP + SILL) / 2, pz, { yaw, room: room.id, round: 0, cast: false, far: 60 })) } }
    for (const q of [-1, 1]) solid(q * 0.98, e * (LONG - 0.04), 0.88, 0, ROOF + 0.3, 0.1); /* a little wider than it looks: people turn a shoulder */ { const [px, pz] = at(0, e * (LONG + 0.02)); l.tracks!.stile(px, pz, s * e, c * e, floor, room, room.floor) }
  }
  for (const v of [-3.9, -1.3, 1.3, 3.9]) { const [px, pz] = at(0, v); l.fixture('bulkhead', px, floor + ROOF + 0.36, pz, yaw, room, { power: 0.42 }) }
  return t
}
/** How long a stretch of straight track it takes, with the steps at both of its ends. */
export const CARRIAGE_ROOM = LONG * 2 + 2
