// The land: a walled garden on the shore of a lake, a small town on a hill, mountains behind. Everything outside the wall is only to be
// looked at (and to be walked on, for whoever climbs over). Inside, the old meadow stays long where nobody runs; elsewhere it is a lawn,
// bare where feet have gone for years.
import { noise2, smooth, THREE, type Game } from 'geco'
import type { Outline } from './mason'
import { chute, climb, HILL, SEA } from './sizes'

/** Half the width and half the depth of the garden, inside its wall. */
export const HALF = [44, 38] as const
/** A rectangle: middle x and z, size along x and along z. */
export type Plot = readonly [number, number, number, number]
/** Metres from a place to the edge of a rectangle, below 0 inside. */
export const beyond = ([x0, z0, w, d]: Plot, x: number, z: number) => Math.max(Math.abs(x - x0) - w / 2, Math.abs(z - z0) - d / 2)

/** The pond, shallow in the north-east and deep in the west, and the harbour of the raft, which has quays of stone. */
const POND: Plot = [-28.5, -27.6, 31, 20.8]
export const HARBOUR: Plot = [-7, -27, 13, 8]
const bed = (x: number, z: number) => {
  const p = -beyond(POND, x, z) + noise2(x / 5, z / 5, 3) * 0.7, deep = smooth(-15, -30, x), h = beyond(HARBOUR, x, z) < 0.5 || Math.abs(x + 15) < 2 && Math.abs(z - HARBOUR[1]) < 3.6 ? -2.4 : 0
  return Math.min(h, p > 0 ? -(0.2 + 0.7 * deep) * smooth(0, 1.4 + deep, p) - (1 + 1.9 * deep) * smooth(deep, 6.5 + 1.5 * deep, p) : 0) // one can walk out anywhere
}
/** The hill: level on top, and no side steeper than one can walk. It makes room for the steps and the chute that are built into it. */
const hill = (x: number, z: number) => {
  const a = Math.max(Math.abs(x - HILL.at[0]) - 4, 0) / 9.6, b = Math.max(Math.abs(z - HILL.at[1]) - 4, 0) / 9.2; let y = HILL.top * (1 - smooth(0, 1, Math.hypot(a, b)))
  if (Math.abs(z - HILL.at[1]) < 2 && x > HILL.stairs[1] + 0.5) y = Math.min(y, Math.max(0, climb(x) - 0.35))
  if (Math.abs(x - HILL.slide) < 2.1 && z < 19.5) y = Math.min(y, Math.max(0, chute(z) - 0.4)); return y
}

/** Heights of the ground, inside and out. pits: what stations dig, each a rectangle and its depth. */
const heights = (pits: readonly Pit[]) => (x: number, z: number, natural: number) => {
  const out = beyond([0, 0, HALF[0] * 2, HALF[1] * 2], x, z)
  if (out < 0.9) { for (const p of pits) if (beyond(p.at, x, z) < 0.5) return -p.deep; return hill(x, z) + bed(x, z) }
  // Water in the south and west, meadows that rise to the hills in the north and east; and all round the cliffs at which the valley ends.
  const far = smooth(8, 50, out), end = smooth(92, 104, Math.max(Math.abs(x), Math.abs(z))), lake = smooth(-10, 14, -x * 0.62 - z * 0.78 - 20 + noise2(x / 30, z / 30, 5) * 9) * (1 - end)
  const meadow = 0.25 * smooth(0.9, 4, out) + far * (4 + natural * 1.1), water = SEA - 0.9 - 2.4 * smooth(0.9, 5, out) + 9 * smooth(29, 47, out + noise2(x / 24, z / 24, 8) * 6)
  return meadow + (water - meadow) * lake
}
export interface Pit { at: Plot; /** Metres. */ deep: number }
/** A way that feet have trodden: places along it, and half its width. */
export interface Trail { line: readonly { x: number; z: number }[]; wide: number }
export interface LandOptions {
  /** Metres to where the lawn is mown, below 0 within. */ mown(x: number, z: number): number
  trails: readonly Trail[]
  /** Places where many have stood, run up and landed: middle x and z, metres to the edge. */ worn: readonly (readonly [number, number, number])[]
  pits: readonly Pit[]
}
/** The middle of the town beyond the gate, to which the way leads. */
export const TOWN = [-22, 80] as const
/** How much grows, 0 to 255, where it is mown, and where it is let alone. */ const LAWN = 76, MEADOW = 235
/** Makes it. What it gives back keeps the grass from what stands or lies on it, by the lines round that. */
export function land(g: Game, o: LandOptions): (floors: readonly Outline[]) => void {
  const world = g.world({ biome: 'meadow', seed: 3, sky: false, water: false, paths: false, landmarks: false, trees: 0.85, details: 1.2, height: heights(o.pits), edge: 'cliffs', rain: 0.25, lawn: 0.13 })
  g.sky({ time: 15, sunYaw: 3.75, weather: 'fair', clouds: 0.34, motes: 'pollen', moteAmount: 0.4, ground: '#6d8a4a' })
  g.water({ level: SEA, kind: 'lake', clear: 4, area: { at: [-15, -27], size: [186, 152] }, dig: false, plants: false })
  world.flatten([...TOWN], 19)
  const t = world.terrain, m = t.mask, yard: Plot = [0, 0, HALF[0] * 2, HALF[1] * 2], way = new Float32Array(m.length / 4).fill(9), ragged = (x: number, z: number) => noise2(x / 1.7, z / 1.7, 4) * 0.45
  // Metres to the edge of what is trodden, below 0 on it. Where many have only stood it is half bare and half green.
  for (const { line, wide } of o.trails) t.along([...line], wide + 2, (k, d, _s, x, z) => { way[k] = Math.min(way[k], d - wide + ragged(x, z)) })
  for (const [x0, z0, r] of o.worn) t.each(x0 - r - 2, z0 - r - 2, x0 + r + 2, z0 + r + 2, (k, x, z) => { way[k] = Math.min(way[k], Math.hypot(x - x0, z - z0) - r + 0.28 + ragged(x, z)) })
  // Of plants there are few kinds, and few shapes of each: every one is two to four draws, however many of it stand there.
  world.plants.cut((p) => /^(log|bush_white|rock_flat|rock_big|stones|fern\w*|shroom\w*)\/|^(oak|birch|poplar)\/2|^(bush|bush_flower|reeds|rock)\/[1-9]/.test(p.item?.group.name ?? '') || beyond(yard, p.x, p.z) < 1.6 || world.height(p.x, p.z) < SEA + 0.35 || p.z > HALF[1] && o.trails.some(({ line, wide }) => line.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < wide + 1.6)))
  // What the ground is painted with: 0 which of two greens, 1 path, 2 shingle, 3 grass and flowers.
  t.each(-140, -140, 140, 140, (k, x, z) => {
    const y = t.h[k], up = y - SEA, inside = beyond(yard, x, z) < 1, d = way[k]; if (up < 2) t.sea[k] = SEA
    m[k * 4 + 1] = 255 * (1 - smooth(-0.35, 0.45, d)); m[k * 4 + 2] = 255 * (inside ? smooth(-0.12, -0.45, y) : 0.9 * (1 - smooth(0.1, 0.8, up)))
    if (!inside) { m[k * 4 + 3] = Math.max(m[k * 4 + 3] * smooth(0.15, 0.7, up) * smooth(0, 1.2, d), LAWN * smooth(-0.25, 0.5, d) * smooth(21, 19.5, Math.hypot(x - TOWN[0], z - TOWN[1])) /* round the houses, too */); return }
    const cut = Math.min(o.mown(x, z), d); m[k * 4] *= 0.75 + 0.25 * smooth(0, 2, cut)
    m[k * 4 + 3] = (LAWN * smooth(-0.25, 0.5, d) + (MEADOW - LAWN) * smooth(0, 1.2, cut)) * smooth(-0.3, -0.05, y)
  })
  world.ground.wet(0.03); gulls(g)
  return (floors) => {
    const near = 0.3; for (const l of floors) {
      const xs = l.map((p) => p[0]), zs = l.map((p) => p[1]), edges = l.map(([a, b], i) => { const [c, d] = l[(i + 1) % l.length], long = Math.hypot(c - a, d - b) || 1; return [a, b, (d - b) / long, (a - c) / long] as const })
      t.each(Math.min(...xs) - near, Math.min(...zs) - near, Math.max(...xs) + near, Math.max(...zs) + near, (k, x, z) => { if (edges.every(([a, b, nx, nz]) => (x - a) * nx + (z - b) * nz < near)) m[k * 4 + 3] = 0 })
    } world.clear([0, 0], 0.5)
  }
}
/** Gulls over the shore. They glide in wide rings, lean into the turn, and beat their wings now and then. */
function gulls(g: Game) {
  const N = 6, half = [[0, 0, 0.36], [0, 0.07, 0], [0.07, 0.01, 0.02], [0, 0.01, -0.34], [0.04, 0.03, 0.14], [0.04, 0.03, -0.09], [0.4, 0.15, 0.2], [0.4, 0.14, 0.01], [1, 0.03, -0.12]], tris = [0, 1, 2, 3, 2, 1, 4, 5, 7, 4, 7, 6, 6, 7, 8]
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([1, -1].flatMap((s) => tris.flatMap((i) => [half[i][0] * s, half[i][1], half[i][2]])), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute([1, -1].flatMap(() => tris.flatMap((i) => i === 8 ? [0.1, 0.12, 0.15] : i > 3 ? [0.72, 0.76, 0.8] : [0.95, 0.96, 0.97])), 3))
  geo.computeVertexNormals(); const all = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), N), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; all.frustumCulled = false; g.scene.add(all)
  g.frame(() => { if (all.instanceMatrix.version && !g.render.eyes.sees(-13, 11, -36, 41)) return /* nobody looks that way */; for (let i = 0; i < N; i++) { const t = g.time + i * 37, r = 11 + (i * 7) % 12, a = t * 3.4 / r + i * 2.1, beat = Math.max(0, Math.sin(t * 0.7) - 0.6) * 2.5; o.position.set(-24 + (i % 3) * 11 + Math.cos(a) * r, 8 + (i * 5) % 7 + Math.sin(t * 0.3) * 1.5, -36 + Math.sin(a) * r); o.rotation.set(0, -a, 0.35); o.scale.set(1.3, 1.3 + beat * 4 * Math.sin(t * 11), 1.3); o.updateMatrix(); all.setMatrixAt(i, o.matrix) } all.instanceMatrix.needsUpdate = true })
}
