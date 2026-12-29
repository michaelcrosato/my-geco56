// What stands in barns and stables: hay in bales and heaps, the sides of stalls, mangers, troughs, churns, tack and tools. Metres; things look along +Z.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three'
import type { Maker } from '../../render/sculpt'
import { merge } from '../flora'
import type { Surf } from './surface'

type P = [number, number, number]
const X = Math.PI / 2, WOOD = '#7d6044', OLD = '#8f7452', IRON = '#3f403f', LEATHER = '#5b3a24', STRAWS = '#c8a453', shades: P[] = [[1, 1, 1], [0.8, 0.77, 0.7], [1.16, 1.14, 1.02], [0.92, 0.98, 0.8], [0.68, 0.62, 0.5]]
const bump = (x: number, y: number, z: number) => Math.sin(x * 31 + 2 * Math.sin(y * 17 + z * 5)) * 0.5 + Math.sin(z * 37 + x * 9) * 0.3 + Math.sin(y * 43 + z * 13 + x * 4) * 0.2
/** Loose straws: each a thin blade, seen from both sides. at() says where one lies and which way it points. */
function straws(m: Maker, n: number, at: (i: number) => { p: P; d: P }, long = 0.16) {
  const pos: number[] = [], hue: number[] = [], idx: number[] = [], r = m.rng; for (let i = 0; i < n; i++) {
    const { p, d } = at(i), l = long * r.range(0.6, 1.3) / (Math.hypot(...d) || 1), w = r.range(0.0022, 0.004), a = r.range(0, 6.28), s: P = [Math.cos(a) * w, Math.sin(a) * w * 0.6, Math.sin(a) * w], c = r.pick(shades), k = pos.length / 3
    for (const t of [0, 1]) for (const e of [-1, 1]) { pos.push(p[0] + d[0] * l * t + s[0] * e, p[1] + d[1] * l * t + s[1] * e, p[2] + d[2] * l * t + s[2] * e); hue.push(...c) }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const q = m.geometry(g); q.geos[0].shade = new Float32Array(hue); return q
}
const W = 0.94, H = 0.42, D = 0.46
/** The body of a bale along X, tied twice: laid over with scanned straw. */
function bale() {
  const g = new BoxGeometry(W, H, D, 9, 4, 4), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), tie = Math.exp(-(((Math.abs(x) - 0.22) / 0.035) ** 2)) * 0.05, k = 1 - tie - 0.07 * (Math.abs(x) / W * 2) ** 9, round = 1 - 0.05 * (Math.abs(y) / H * 2) ** 6 * (Math.abs(z) / D * 2) ** 6, b = bump(x, y, z); p.setXYZ(i, x * round + b * 0.012, y * k * round + b * 0.012, z * k * round + b * 0.012) }
  g.computeVertexNormals(); return g
}
/** What a bale has besides: its twine, and straws that stand out. */
function tied(m: Maker, fine: number) {
  m.paint(STRAWS, 'wood'); straws(m, fine, () => { const a = m.rng.int(0, 3), u = m.rng.range(-0.46, 0.46), v = m.rng.range(-0.95, 0.95), o: P = a === 0 ? [u, H / 2 - 0.004, v * D / 2] : a === 1 ? [u, v * H / 2, D / 2 - 0.004] : a === 2 ? [u, v * H / 2, -D / 2 + 0.004] : [Math.sign(u) * W / 2 * 0.985, v * H / 2, m.rng.range(-0.2, 0.2)]; return { p: o, d: [m.rng.range(-1, 1), a ? m.rng.range(-0.3, 0.3) : 0.12, a === 2 ? -0.25 : a === 1 ? 0.25 : m.rng.range(-0.6, 0.6)] } }, 0.12)
  m.paint('#6d5230', 'cloth'); for (const s of [-0.22, 0.22]) for (const e of [-1, 1]) { m.box(0.008, 0.008, D * 0.95, 0).at(s, e * H * 0.473, 0); m.box(0.008, H * 0.94, 0.008, 0).at(s, 0, e * D * 0.473) }
}
/** Where bales lie: x, layer, z, yaw. */
const PILES: Record<string, [x: number, layer: number, z: number, yaw: number][]> = {
  hay: [[0, 0, 0, 0]], hay_stack: [[-0.48, 0, -0.24, 0], [0.48, 0, -0.24, 0], [-0.48, 0, 0.24, 0], [0.48, 0, 0.24, 0], [-0.71, 1, 0, X], [-0.24, 1, 0, X], [0.24, 1, 0, X], [-0.45, 2, -0.22, 0], [-0.4, 2, 0.25, 0.06]],
  hay_wall: [[-0.72, 0, 0, 0], [0.24, 0, 0, 0], [0.96, 0, 0, X], [-0.96, 1, 0, X], [-0.24, 1, 0, 0], [0.72, 1, 0, 0], [-0.72, 2, 0, 0], [0.24, 2, 0, 0], [0.96, 2, 0, X], [-0.24, 3, 0.01, 0], [0.7, 3, 0, 0.05]],
}
const lies = ([x, y, z, a]: number[], i: number): { at: P; rot: P } => ({ at: [x, 0.21 + y * 0.412, z], rot: [0, a + 0.035 * Math.sin(i * 7.3 + x), 0] }), pile = (name: string) => (m: Maker) => PILES[name].forEach((b, i) => { const { at, rot } = lies(b, i); m.group(() => tied(m, name === 'hay' ? 80 : 16)).turn(...rot).at(...at) })
/** Loose hay: a round heap w wide, h high and d deep. */
const mound = (w: number, h: number, d: number, at: P = [0, 0, 0], ragged = 0) => (a: number, r: number): P => { const q = 1 + 0.1 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 5) + ragged * (Math.sin(a * 9 + 2) + 0.7 * Math.sin(a * 14)), f = Math.min(1, r * 3); return [at[0] + Math.sin(a) * r * q * w / 2, at[1] + h * (1 - r * r) ** 0.8 * (1 + f * (0.13 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7 + r * 9))), at[2] + Math.cos(a) * r * q * d / 2] }
const HEAPS = { hay_heap: mound(2.1, 0.85, 1.7), manger: mound(1.32, 0.24, 0.44, [0, 0.72, 0]), straw_bed: mound(1.95, 0.09, 1.8, [0, 0, 0], 0.05) }
function heap(on: ReturnType<typeof mound>, lump: number) {
  const g = new PlaneGeometry(1, 1, 24, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = (p.getX(i) + 0.5) * 6.28318, r = 0.5 - p.getY(i), [x, y, z] = on(a, r), b = bump(x, y, z) * lump * Math.min(1, (1 - r) * 4); p.setXYZ(i, x + b, y + b, z + b) }
  g.computeVertexNormals(); return g
}
const strewn = (m: Maker, on: ReturnType<typeof mound>, n: number, long = 0.2, /** How far round it: 1 is its rim. */ out = 1.06) => { m.paint(STRAWS, 'wood'); return straws(m, n, () => { const a = m.rng.range(0, 6.283), r = Math.sqrt(m.rng.next()) * out, [x, y, z] = on(a, Math.min(0.995, r)), f = Math.max(1, r), b = m.rng.range(0, 6.28); return { p: [x * f, y + 0.004, z * f], d: [Math.cos(b), m.rng.range(-0.05, 0.42) * Math.max(0.03, 1 - r * 0.8), Math.sin(b)] } }, long) }
/** Scanned straw. */
export const STRAW: Surf = { map: 'thatch', tile: 0.9, tint: '#ffe2a0', tone: 0.35, solid: true }
const HAY: Record<string, () => BufferGeometry> = {
  ...Object.fromEntries(Object.entries(PILES).map(([n, l]) => [n, () => { const g = bale(); return merge(l.map((b, i) => ({ geo: g, ...lies(b, i) }))) }])),
  hay_heap: () => heap(HEAPS.hay_heap, 0.03), manger: () => heap(HEAPS.manger, 0.02), straw_bed: () => heap(HEAPS.straw_bed, 0.012),
}
const made = new Map<string, BufferGeometry>()
/** The shape that straw is laid over for a piece of furniture, if it has hay. */
export function hayOf(name: string): BufferGeometry | undefined { let g = made.get(name); if (!g && HAY[name]) made.set(name, g = HAY[name]()); return g }
/** Pitchfork, rake or shovel, upright with its iron at the top, along Y from 0. */
function tool(m: Maker, kind: 'fork' | 'rake' | 'shovel') {
  m.paint('#a5845a', 'wood'); m.cylinder(0.016, 1.3, { sides: 8 }).at(0, 0.65, 0); m.paint(IRON, 'metal')
  if (kind === 'fork') { m.cylinder(0.02, 0.1, { sides: 8 }).at(0, 1.32, 0); m.box(0.17, 0.014, 0.014, 0.004).at(0, 1.38, 0); for (const x of [-0.08, 0, 0.08]) m.tube([[x, 1.38, 0], [x * 1.08, 1.52, 0.018], [x * 1.05, 1.7, -0.012]], (t) => 0.0075 * (1 - t * 0.8), 6) }
  else if (kind === 'rake') { m.box(0.42, 0.03, 0.03, 0.006).at(0, 1.33, 0); for (let i = 0; i < 9; i++) m.cone(0.008, 0.09, 6).turn(X, 0, 0).at(-0.19 + i * 0.0475, 1.33, 0.05) }
  else { m.cylinder(0.021, 0.16, { sides: 8 }).at(0, 1.33, 0); m.plate([[-0.11, 0], [0.11, 0], [0.12, 0.2], [0.07, 0.3], [0, 0.33], [-0.07, 0.3], [-0.12, 0.2]], 0.006).at(0, 1.38, 0.008) }
}
const post = (m: Maker, h: number, x: number, z: number, w = 0.13) => { m.paint(WOOD, 'wood'); m.box(w, h, w, 0.014).at(x, h / 2, z); m.box(w * 0.7, 0.03, w * 0.7, 0.01).at(x, h + 0.012, z) }

export const FARM: Record<string, (m: Maker) => void> = {
  hay: pile('hay'), hay_stack: pile('hay_stack'), hay_wall: pile('hay_wall'),
  hay_heap(m) { strewn(m, HEAPS.hay_heap, 320); m.group(() => tool(m, 'fork')).turn(Math.PI + 0.42, 0.5, 0).at(0.35, 1.8, 0.85) },
  /** One side of a stall: it stands across from the wall behind it, 2.3 m long. */
  stall_side(m) {
    post(m, 1.72, 0, -1.09, 0.12); post(m, 1.42, 0, 1.08); for (let i = 0; i < 5; i++) { m.paint(m.rng.pick([OLD, '#856a4a', '#9a7e5a', '#7c6243']), 'wood'); m.box(0.036, 0.212, 2.12, 0.005).turn(m.rng.range(-0.003, 0.003), 0, 0).at(0, 0.21 + i * 0.23, 0) }
    m.paint(WOOD, 'wood'); m.box(0.08, 0.065, 2.2, 0.012).turn(0.1, 0, 0).at(0, 1.43, 0)
  },
  manger(m) {
    for (const x of [-0.62, 0.62]) for (const z of [-0.2, 0.2]) { m.paint(WOOD, 'wood'); m.box(0.08, 0.86, 0.08, 0.01).at(x, 0.43, z) } m.paint(OLD, 'wood'); m.box(1.36, 0.035, 0.36, 0.006).at(0, 0.5, 0); for (const s of [-1, 1]) { m.box(1.42, 0.34, 0.032, 0.006).turn(s * 0.22, 0, 0).at(0, 0.67, s * 0.23); m.box(0.032, 0.36, 0.48, 0.006).at(s * 0.69, 0.68, 0) }
    strewn(m, HEAPS.manger, 120, 0.16)
  },
  trough(m) {
    m.paint(OLD, 'wood'); for (const s of [-1, 1]) { m.box(1.6, 0.42, 0.05, 0.01).at(0, 0.29, s * 0.24); m.box(0.05, 0.42, 0.5, 0.01).at(s * 0.78, 0.29, 0); m.paint(WOOD, 'wood'); m.box(0.14, 0.09, 0.62, 0.012).at(s * 0.56, 0.045, 0); m.paint(OLD, 'wood') } m.box(1.56, 0.04, 0.48, 0).at(0, 0.11, 0); m.paint('#2f4a50', 'gloss'); m.box(1.5, 0.008, 0.42, 0).at(0, 0.42, 0)
  },
  churns(m) {
    for (const [x, z, k, a] of [[-0.24, -0.03, 1, 0.3], [0.2, 0.05, 0.86, 1.2]]) m.group(() => {
      m.paint('#a9adab', 'metal'); m.lathe([[0.001, 0.01], [0.165, 0.012], [0.172, 0.04], [0.168, 0.4], [0.16, 0.46], [0.098, 0.56], [0.094, 0.62], [0.112, 0.635], [0.112, 0.65]], 24); m.paint('#8e9391', 'metal'); m.lathe([[0.118, 0.63], [0.122, 0.655], [0.08, 0.69], [0.03, 0.7], [0.001, 0.7]], 24); m.cylinder(0.018, 0.03).at(0, 0.71, 0); for (const y of [0.06, 0.38]) m.ring(0.17, 0.006).at(0, y, 0)
      for (const s of [-1, 1]) m.pipe([[s * 0.13, 0.5, 0], [s * 0.2, 0.53, 0], [s * 0.2, 0.42, 0], [s * 0.16, 0.4, 0]], 0.008, 0.03)
    }).scale(k).turn(0, a, 0).at(x, 0, z)
  },
  /** A bed of straw on the floor. */
  straw_bed(m) { strewn(m, HEAPS.straw_bed, 380, 0.24, 1.22) },
  /** A few wisps of it. */
  straw(m) { m.paint(STRAWS, 'wood'); straws(m, 70, () => { const a = m.rng.range(0, 6.283), r = m.rng.next() ** 0.8 * 0.55, b = m.rng.range(0, 6.28); return { p: [Math.sin(a) * r, 0.006, Math.cos(a) * r * 0.8], d: [Math.cos(b), m.rng.range(0, 0.06), Math.sin(b)] } }, 0.17) },
  /** Tools on a board. */
  farm_tools(m) { m.paint(WOOD, 'wood'); m.box(1.25, 0.12, 0.028, 0.006).at(0, 0, 0.014); for (const [i, k] of (['fork', 'shovel', 'rake'] as const).entries()) { const x = -0.42 + i * 0.42; m.paint(IRON, 'metal'); for (const s of [-1, 1]) m.box(0.014, 0.014, 0.09, 0.003).at(x + s * 0.035, 0.0, 0.07); m.group(() => tool(m, k)).turn(0, m.rng.range(-0.1, 0.1), m.rng.range(-0.03, 0.03)).at(x, -1.33, 0.085) } },
  /** What a horse wears, on pegs. */
  tack(m) {
    m.paint(WOOD, 'wood'); m.box(1.3, 0.13, 0.028, 0.006).at(0, 0, 0.014); for (const x of [-0.42, 0.05, 0.45]) m.cylinder(0.014, 0.13, { sides: 8 }).turn(X - 0.15, 0, 0).at(x, 0, 0.08)
    m.paint(LEATHER, 'leather'); m.tube(Array.from({ length: 13 }, (_, i): P => { const a = i / 12 * 6.283; return [-0.42 + Math.sin(a) * 0.17, -0.27 + Math.cos(a) * 0.27, 0.1] }), 0.045, 10); m.paint('#8f7340', 'metal'); for (const s of [-1, 1]) m.tube([[-0.42 + s * 0.12, -0.5, 0.14], [-0.42 + s * 0.2, -0.27, 0.15], [-0.42 + s * 0.09, -0.0, 0.14]], 0.014, 7)
    m.paint(LEATHER, 'leather'); for (const [a, b, c] of [[0.02, 0.62, 0.09], [0.1, 0.5, 0.13]]) m.pipe([[0.05 - a, 0.01, 0.13], [0.05 - a - 0.05, -b * 0.6, c], [0.05, -b, c], [0.05 + a + 0.05, -b * 0.55, c], [0.05 + a, 0.01, 0.13]], 0.009, 0.08); m.paint('#8f7340', 'metal'); m.ring(0.03, 0.006).turn(X, 0, 0).at(0.05, -0.62, 0.095)
    m.paint('#b59a6a', 'cloth'); for (let i = 0; i < 4; i++) m.ring(0.13 + (i % 2) * 0.012, 0.012).turn(X, 0, 0).scale(0.8, 1.25, 1).at(0.45, -0.16, 0.06 + i * 0.024)
  },
  horseshoe(m) { m.paint(IRON, 'metal'); m.tube(Array.from({ length: 11 }, (_, i): P => { const a = -2.4 + i * 0.48; return [Math.sin(a) * 0.058, -Math.cos(a) * 0.07, 0.008] }), 0.0095, 6) },
}
/** Those that hang on a wall. */
export const FARM_WALL = ['farm_tools', 'tack', 'horseshoe']
