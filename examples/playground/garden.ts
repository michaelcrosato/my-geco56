// The garden the stations stand in: the old wall with its gate, the blue track that leads round, the ring on the green, trees.
import { THREE, type Game } from 'geco'
import { HALF, TOWN } from './land'
import type { Mason } from './mason'
import { HILL } from './sizes'
import type { Yard } from './yard'

/** The way of the track: its corners, which are rounded. One runs it in this order, from the chute to the shaft. */
export const TRACK: readonly (readonly [number, number])[] = [[HILL.slide, 4.4], [HILL.slide, -14], [35, -14], [35, 23]]
const WIDE = 3.2, ROUND = 5, GATE = -14.5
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
/** A flat strip along such points, from so many metres right of them to so many. */
export function strip(line: readonly Step[], from: number, to: number, y: number, tile = 1.4) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  line.forEach((p, i) => { for (const s of [from, to]) { pos.push(p.x - p.dz * s, y, p.z + p.dx * s); uv.push(s / tile, p.at / tile) } if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } })
  return sheet(pos, uv, idx)
}
/** Triangles as a shape. */
export function sheet(pos: number[], uv: number[], idx: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g
}
/** A flat figure on the ground: its outline, seen from the front, at a place and turned to the left. */
export function mark(outline: readonly (readonly [number, number])[], x: number, z: number, yaw = 0, y = 0.02) {
  const s = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b)))); return s.rotateX(-Math.PI / 2).rotateY(yaw + Math.PI).translate(x, y, z)
}
/** A painted ring. */
export const ring = (r: number, wide: number, y = 0.01) => new THREE.RingGeometry(r - wide / 2, r + wide / 2, 96).rotateX(-Math.PI / 2).translate(0, y, 0)

export function garden(g: Game, y: Yard, mason: Mason) {
  for (const [name, x, z, yaw] of TOWN) mason.model(name, x, z, yaw)
  track(g, y); wall(y); trees(g); y.shape('chalk', ring(8, 0.14), { air: true }).shape('chalk', ring(0.14, 0.28), { air: true })
}
/** Blue rubber between white lines, open where a station has dug. Arrows tell which way round. */
function track(g: Game, y: Yard) {
  const all = along(), parts: Step[][] = [[]]; for (const p of all) if (g.groundAt(p.x, p.z) < -0.05) { if (parts.at(-1)!.length) parts.push([]) } else parts.at(-1)!.push(p)
  for (const p of parts) if (p.length > 1) { y.shape('run', strip(p, -WIDE / 2, WIDE / 2, 0.012)); for (const s of [-1, 1]) y.shape('chalk', strip(p, s * WIDE / 2 - s * 0.12 - 0.04, s * WIDE / 2 - s * 0.12 + 0.04, 0.016), { air: true }) }
  const arrow = [[0, 0.55], [0.55, 0], [0.55, -0.28], [0, 0.27], [-0.55, -0.28], [-0.55, 0]] as const
  for (let i = 9; i < all.length - 4; i += 12) { const { x, z, dx, dz } = all[i]; y.shape('chalk', mark(arrow, x, z, Math.atan2(dx, dz)), { air: true }) }
}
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
function trees(g: Game) {
  const put = (name: string, x: number, z: number, scale: number) => g.land!.plants.put(name, x, z, g.rng, { scale })
  for (const [i, z] of [-3, 5, 13, 21, 29].entries()) put(i % 2 ? 'birch' : 'poplar', 42.1 - (i % 2) * 0.5, z, 0.85 + ((i + 1) % 3) * 0.08) // none before the lane of doors
  for (const [x, z, s] of [[-38, -9, 1], [-39.5, -3, 0.85], [-37.4, 3.4, 1.05], [-40.2, 8.6, 0.9]]) put('apple', x, z, s)
  put('oak', HILL.at[0] - 3.4, HILL.at[1] + 3.6, 0.95); put('willow', -41, -15.6, 0.8)
}
