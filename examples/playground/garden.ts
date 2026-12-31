// The garden the stations stand in: the old wall with its gate, the pier where one arrives, the ways between things and what is left of their
// paving, the green with its sundial, trees.
import { Rng, THREE } from 'geco'
import type { Yard } from './builder'
import { HALF, TOWN, type Trail } from './land'
import type { V3 } from './mason'
import { HILL } from './sizes'

/** The round: its corners, which are rounded. One runs it in this order, from the chute to the shaft. */
export const TRACK: readonly (readonly [number, number])[] = [[HILL.slide, 4.4], [HILL.slide, -14], [35, -14], [35, 24.4]]
const ROUND = 5, GATE = -14.5
/** The pier, by its middle: it points at the great tower, and so does whoever arrives. */
export const PIER = { at: [-21.4, -20.6], turn: 0.72, long: 7.4 } as const
/** A place on it: metres from its middle towards the garden. */
export const onPier = (far: number, side = 0): [number, number] => { const s = Math.sin(PIER.turn), c = Math.cos(PIER.turn); return [PIER.at[0] + s * far + c * side, PIER.at[1] + c * far - s * side] }
export interface Step { x: number; z: number; /** The way it goes there. */ dx: number; dz: number; /** Metres from the start. */ at: number }

/** Points along a line about a metre apart, closer in its bends. */
export function along(corners = TRACK, round = ROUND): Step[] {
  const out: Step[] = []; let at = 0
  const add = (x: number, z: number, dx: number, dz: number) => { const l = out.at(-1), far = l ? Math.hypot(x - l.x, z - l.z) : 1; if (far < 1e-3) return; if (l) at += far; out.push({ x, z, dx, dz, at }) }
  const line = (ax: number, az: number, bx: number, bz: number) => { const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l)); for (let i = 0; i <= n; i++) add(ax + (bx - ax) * i / n, az + (bz - az) * i / n, (bx - ax) / l, (bz - az) / l) }
  let [x, z] = corners[0]
  corners.slice(1).forEach(([cx, cz], i) => {
    const next = corners[i + 2]; if (!next) return line(x, z, cx, cz)
    // Straight on until the bend, then a quarter of a circle, or less.
    const l = Math.hypot(cx - x, cz - z), ax = (cx - x) / l, az = (cz - z) / l, m = Math.hypot(next[0] - cx, next[1] - cz), bx = (next[0] - cx) / m, bz = (next[1] - cz) / m, sx = cx - ax * round, sz = cz - az * round; line(x, z, sx, sz)
    for (let k = 1; k <= 16; k++) { const a = k / 16 * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), px = sx + (ax * s + bx * (1 - c)) * round, pz = sz + (az * s + bz * (1 - c)) * round; add(px, pz, ax * c + bx * s, az * c + bz * s); [x, z] = [px, pz] }
  }); return out
}
/** Triangles as a shape. */
export function sheet(pos: number[], uv: number[], idx: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g
}
/** A flat figure on the ground: its outline, seen from the front, at a place and turned to the left. */
export function mark(outline: readonly (readonly [number, number])[], x: number, z: number, yaw = 0, y = 0.02) {
  const s = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b)))); return s.rotateX(-Math.PI / 2).rotateY(yaw + Math.PI).translate(x, y, z)
}

/** All the ways, as wide as many feet have made them: the round, one from the pier to the sundial and on to the castle, through the pergola, and to the gate and the town; short ones to the house, the workshop and the quiet place. */
export const TRAILS: readonly Trail[] = [
  { line: along(), wide: 1.5 }, { line: along([onPier(PIER.long / 2 + 0.2), [-15.4, -13], [-8.6, -6.4], [0, 0]], 2.4), wide: 1.25 }, { line: along([[0, 0], [1.4, 8], [4.5, 13], [4.5, 23.4]], 2), wide: 1 },
  { line: [{ x: 0, z: -0.3 }, { x: 0, z: 0.3 }], wide: 2.7 }, { line: along([[0, 0], [-6, 9.4], [-12.4, 14.6], [GATE, 20], [GATE, 40]], 2), wide: 1.05 }, { line: Array.from({ length: 34 }, (_, i) => ({ x: GATE - Math.sin((40 + i) / 6) * 0.5 + Math.sin(40 / 6) * 0.5 - i * 0.17, z: 40 + i })), wide: 1.05 },
  { line: along([[30, -13], [30, -19.4]]), wide: 1 }, { line: along([[36, -12.6], [41, -13.6], [41, -16.4]], 2), wide: 1.1 }, { line: along([[9.4, -14], [9.4, -19.6], [13.6, -24]], 2), wide: 0.9 }, { line: along([[-29, -9.4], [-34, -9.6]]), wide: 0.8 }, { line: along([[GATE, 24.4], [-16.6, 24.4]]), wide: 1 },
  ...([[0, 0, 7.2], [11.9, 7.2, 1], [9.6, -9, 1], [-4.7, -13.6, 1], [-12.8, 0.8, 1], [-9, -7.4, 1], [-4, 12, 1.2]] as const).map(([x, z, wide]): Trail => ({ line: x || z ? along([[TOWN[0], TOWN[1]], [TOWN[0] + x, TOWN[1] + z]]) : [{ x: TOWN[0], z: TOWN[1] - 0.5 }, { x: TOWN[0], z: TOWN[1] + 0.5 }], wide })), // the square, and to every door
]

/** Lanterns beside the ways, for whoever is still about in the evening. */
const LANTERNS = [[-14.4, -9.5], [3.3, 1], [-12.7, 21.6], [6.4, 20.9], [31.8, -18.4], [-34.6, -7.6], [32.2, 21.6], [11.2, -18.6]] as const
export function garden(y: Yard) { paving(y); wall(y); pier(y); trees(y); sundial(y); for (const [x, z] of LANTERNS) lantern(y, [x, 0, z]) }
/** Flagstones, worn round, no two alike. Weak phones get them plain. draw() lays them. */
function flagstones(y: Yard, seed: string) {
  const dice = new Rng(seed), plain = y.g.render.quality.name === 'low', tones = Array.from({ length: 6 }, () => ({ pos: [] as number[], tint: [] as number[], idx: [] as number[] })), up = 0.016, laid: [number, number, number][] = []
  return {
    dice,
    /** One, by its middle, how far it reaches along and across, and the way it lies. Its middle is worn light, its rim is dark and a little mossy. */
    stone(x: number, z: number, long: number, wide: number, a: number) {
      if (laid.some(([u, v, r]) => Math.hypot(u - x, v - z) < r + 0.46 * Math.min(long, wide))) return /* where two ways cross one does for both */; laid.push([x, z, 0.46 * Math.min(long, wide)]); const { pos, tint, idx } = dice.pick(tones), c = Math.cos(a), s = Math.sin(a), l = long / 2, w = wide / 2, cut = [1, 1, 1, 1].map(() => Math.min(l, w) * dice.range(0.15, 0.55)), rim: [number, number][] = plain ? [[-l, -w], [l, -w], [l, w], [-l, w]] : [[-l + cut[0], -w], [l - cut[1], -w], [l, -w + cut[1]], [l, w - cut[2]], [l - cut[2], w], [-l + cut[3], w], [-l, w - cut[3]], [-l, -w + cut[0]]]
      const tone = dice.range(0.82, 1.12), moss = dice.next() ** 2 * 0.3, put = (u: number, v: number, h: number, k: number) => { pos.push(x + u * s + v * c, h, z + u * c - v * s); tint.push(tone * k, tone * (k + moss * (1.1 - k)), tone * k * (1 - moss * 0.5)) }, n = rim.length, at = rim.map(([u, v]): [number, number] => [u + dice.range(-0.03, 0.03), v + dice.range(-0.03, 0.03)]), first = pos.length / 3
      put(0, 0, up, 1.12); for (const [u, v] of at) put(u * 0.86, v * 0.86, up, 1); for (const [u, v] of at) put(u, v, up - 0.008, 0.62); if (!plain) for (const [u, v] of at) put(u * 1.03, v * 1.03, -0.02, 0.4)
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(first, first + 1 + i, first + 1 + j); for (let r = 0; r < (plain ? 1 : 2); r++) { const o = first + 1 + r * n; idx.push(o + i, o + n + i, o + j, o + j, o + n + i, o + n + j) } }
    },
    draw() { for (const { pos, tint, idx } of tones) if (idx.length) { const s = sheet(pos, pos.flatMap((_, i) => i % 3 ? [] : [pos[i] / 1.4, pos[i + 2] / 1.4]), idx); s.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); y.shape('flag', s) } },
  }
}
/** What is left of the paving of the round and of the way to the castle, thick here and gone there. */
function paving(y: Yard) {
  const { dice, stone, draw } = flagstones(y, 'ways')
  for (const [line, wide, worn] of [[TRAILS[0].line, 2.4, 0.46], [TRAILS[1].line, 1.6, 0.3], [TRAILS[2].line, 1.4, 0.5]] as const) for (const p of line as readonly Step[]) {
    if (y.g.groundAt(p.x, p.z) < -0.05 || Math.hypot(p.x, p.z) < 3.6) continue; const a = Math.atan2(p.dx, p.dz), some = 0.5 + 0.5 * Math.sin(p.at / 7.3 + 1) * Math.cos(p.at / 3.1); let v = -wide / 2 + dice.range(-0.15, 0.15)
    while (v < wide / 2 - 0.25) { const w = Math.min(dice.range(0.55, 1.05), wide / 2 + 0.2 - v), out = Math.abs(v + w / 2) / wide; if (dice.next() > worn + out * 0.7 - some * 0.5) stone(p.x + p.dz * (v + w / 2) + dice.range(-0.05, 0.05), p.z - p.dx * (v + w / 2) + dice.range(-0.05, 0.05), dice.range(0.72, 0.92), w - 0.1, a + dice.range(-0.05, 0.05)); v += w }
  } draw(); setts(y, 2.8)
}
/** A round place, paved in rings about the middle of y, its outermost stones half gone. */
export function setts(y: Yard, far: number) {
  const { dice, stone, draw } = flagstones(y, `round ${far}`); for (let r = 1.12; r <= far; r += 0.82) { const n = Math.round(2 * Math.PI * r / 0.95), turn = dice.next(); for (let i = 0; i < n; i++) if (r < far - 1.4 && r < 6 || dice.next() < 0.72) { const a = (i + turn) / n * 2 * Math.PI; stone(Math.sin(a) * r, Math.cos(a) * r, 0.73, 2 * Math.PI * r / n - 0.09, a) } } draw()
}
/** Boards on piles, with an edge for hands where one climbs out of the water, and a lantern for whoever comes late. */
function pier(y: Yard) {
  const { at, turn, long } = PIER, p = y.turned([at[0], 0, at[1]], turn), e = long / 2; p.block('oak', [0, -0.03, 0], [1.9, 0.16, long], { round: 0.03 }).block('hands', [0, 0.056, -e + 0.08], [1.9, 0.02, 0.18], { round: 0.004 }).block('oak', [0, -0.75, -e + 0.2], [1.6, 1.1, 0.1])
  for (const z of [-e + 0.3, -0.9, e - 1.2]) for (const s of [-1, 1]) p.block('oak', [s * 0.86, -1.35, z], [0.2, 2.9, 0.2], { round: 0.03 }); lantern(p, [0.86, 0.05, -e + 0.3], 1.55)
}
/** A lantern on a post, by its foot. */
export function lantern(y: Yard, [x, up, z]: V3, high = 2) {
  const w = 0.085, tall = 0.24, top = up + high - tall - 0.16, wood = up + high - 0.45; y.block('oak', [x, up + wood / 2 - up / 2, z], [0.1, wood - up, 0.1]).block('dark', [x, top - 0.02, z], [0.21, 0.04, 0.21]).block('glass', [x, top + tall / 2, z], [w * 2 - 0.02, tall, w * 2 - 0.02], { air: true, round: 0 }).drum('dark', [x, top + tall, z], 0.17, 0.14, { top: 0.02, sides: 4 })
  for (const a of [0, 1, 2, 3]) { const t = a * Math.PI / 2; y.lit([[-w, 0], [w, 0], [w, tall], [-w, tall]], [x + Math.sin(t) * w, top, z + Math.cos(t) * w], t) } y.lamp([x, top + tall + 0.45 /* over the heads of those who stand beside it, or they are all gold */, z], { power: 1.35 })
}
/** In the middle of the green, where the ways meet: hours.ts turns it. */
function sundial(y: Yard) { y.drum('stone', [0, -0.1, 0], 0.62, 0.24, { sides: 8 }).drum('stone', [0, 0.14, 0], 0.27, 0.84, { top: 0.2, sides: 8 }).drum('trim', [0, 0.98, 0], 0.46, 0.09, { sides: 24 }) }
/** Old rubble with slabs on top: high towards the meadows, low towards the lake, so that one sees the water. */
function wall(y: Yard) {
  const [W, D] = HALF, T = 0.7, high = 2.2, low = 0.95, n = D + T / 2, e = W + T / 2
  const run = (from: readonly [number, number], to: readonly [number, number], h: number, deep: number) => {
    const x = (from[0] + to[0]) / 2, z = (from[1] + to[1]) / 2, w = Math.abs(to[0] - from[0]), d = Math.abs(to[1] - from[1])
    y.block('rubble', [x, (h - deep) / 2, z], [w || T, h + deep, d || T]).block('stone', [x, h + 0.07, z], [w || T + 0.18, 0.14, d || T + 0.18], { round: 0.03 })
  }
  const pier = (x: number, z: number, h: number, wide = 1) => y.block('rubble', [x, h / 2 - 1.6, z], [wide, h + 3.2, wide]).block('stone', [x, h + 0.1, z], [wide + 0.2, 0.2, wide + 0.2], { round: 0.05 })
  run([-e, n], [GATE - 1.9, n], high, 0.5); run([GATE + 1.9, n], [e, n], high, 0.5); run([e, -D], [e, D], high, 0.5); run([0.6, -n], [e, -n], high, 0.5); run([-e, -n], [0.6, -n], low, 3.4); run([-e, -D], [-e, D], low, 3.4)
  for (const [x, z] of [[-e, n], [e, n], [e, -n]]) pier(x, z, high + 0.45, 1.2); pier(-e, -n, low + 0.45, 1.2); pier(0.6, -n, high + 0.3)
  for (const x of [-33, 8, 20, 32]) pier(x, n, high + 0.3); for (const z of [-25, -12, 1, 14, 26]) pier(e, z, high + 0.3); for (const x of [12, 22.5, 33]) pier(x, -n, high + 0.3); for (const x of [-11, -22, -33]) pier(x, -n, low + 0.3); for (const z of [-26, -13, 0, 13, 26]) pier(-e, z, low + 0.3)
  for (const s of [-1, 1]) pier(GATE + s * 2, n, high + 1) // the gate stands open
}
function trees(y: Yard) {
  const put = (name: string, x: number, z: number, scale: number) => y.plant(name, [x, 0, z], scale)
  for (const [i, z] of [-3, 5, 13, 21, 29].entries()) put(i % 2 ? 'birch' : 'poplar', 42.1 - (i % 2) * 0.5, z, 0.85 + ((i + 1) % 3) * 0.08) // none before the lane of doors
  for (const [x, z, s] of [[-38, -9, 1], [-39.5, -3, 0.85], [-37.4, 3.4, 1.05], [-40.2, 8.6, 0.9]]) put('apple', x, z, s)
  put('oak', HILL.at[0] - 3.4, HILL.at[1] + 3.6, 0.95); put('willow', -41, -15.6, 0.8)
}
