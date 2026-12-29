// The land: a walled garden on the shore of a lake, a small town on a hill, mountains behind. Everything outside the wall is only to be
// looked at (and to be walked on, for whoever climbs over). Inside, the old meadow stays long where nobody runs, and is mown elsewhere.
import { noise2, smooth, THREE, type Game } from 'geco'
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
  // Water in the south and west, meadows that rise to the hills in the north and east.
  const lake = smooth(-10, 14, -x * 0.62 - z * 0.78 - 20 + noise2(x / 30, z / 30, 5) * 9), far = smooth(8, 50, out)
  const meadow = 0.25 * smooth(0.9, 4, out) + far * (4 + natural * 1.1), water = SEA - 0.9 - 2.4 * smooth(0.9, 5, out) + 9 * smooth(36, 58, out + noise2(x / 24, z / 24, 8) * 6)
  return meadow + (water - meadow) * lake
}
export interface Pit { at: Plot; /** Metres. */ deep: number }
export interface LandOptions {
  /** Metres to what is mown, below 0 within. */ mown(x: number, z: number): number
  /** Metres to the trodden way. */ way(x: number, z: number): number
  pits: readonly Pit[]
}
/** Houses beyond the gate, which give the way a goal: name, x, z, turn. */
export const TOWN: readonly (readonly [string, number, number, number])[] = [['chapel', -22, 82, 3.4], ['tavern', -34, 78, 2.9], ['house_1', -12, 84, 3.5], ['house_2', -44, 82, 2.6], ['house_3', -28, 90, 3.2], ['house_4', -2, 88, 3.6], ['house_small_1', -26, 72, 2.9], ['house_small_2', -12, 73, 3.4], ['house_small_3', -52, 74, 2.4]]
export function land(g: Game, o: LandOptions) {
  const world = g.world({ biome: 'meadow', seed: 3, sky: false, water: false, paths: false, landmarks: false, trees: 0.6, height: heights(o.pits) })
  g.sky({ time: 15, sunYaw: -1.1, weather: 'fair', clouds: 0.34, motes: 'pollen', moteAmount: 0.4, ground: '#6d8a4a' })
  g.water({ level: SEA, kind: 'lake', clear: 4, area: { at: [-15, -27], size: [186, 152] }, dig: false, plants: false })
  for (const [, x, z] of TOWN) world.flatten([x, z], 4.5)
  const t = world.terrain, yard: Plot = [0, 0, HALF[0] * 2, HALF[1] * 2]
  world.plants.cut((p) => beyond(yard, p.x, p.z) < 1.6 || world.height(p.x, p.z) < SEA + 0.35 || o.way(p.x, p.z) < 1.5)
  // What the ground is painted with: 0 which of two greens, 1 path, 2 shingle, 3 long grass and flowers.
  t.each(-140, -140, 140, 140, (k, x, z) => {
    const m = t.mask, y = t.h[k], up = y - SEA, inside = beyond(yard, x, z) < 1, way = o.way(x, z); if (up < 2) t.sea[k] = SEA
    m[k * 4 + 1] = 255 * (1 - smooth(-0.2, 0.5, way)); m[k * 4 + 2] = 255 * (inside ? smooth(-0.12, -0.45, y) : 0.9 * (1 - smooth(0.1, 0.8, up)))
    if (!inside) { m[k * 4 + 3] *= smooth(0.15, 0.7, up) * smooth(0, 1.2, way); return }
    const cut = Math.min(o.mown(x, z), way); m[k * 4] *= 0.75 + 0.25 * smooth(0, 2, cut)
    m[k * 4 + 3] = 235 * smooth(0, 1.2, cut) * smooth(-0.3, -0.05, y)
  })
  world.ground.wet(0.03); world.clear([0, 0], 1); gulls(g); if (g.render.quality.name !== 'low') g.fx('smoke', [-31.4, world.height(-34, 78) + 9.4, 79], { scale: 0.9, color: '#f2eee8' })
}
/** Gulls over the shore. They glide in wide rings, lean into the turn, and beat their wings now and then. */
function gulls(g: Game) {
  const N = 6, half = [[0, 0, 0.36], [0, 0.07, 0], [0.07, 0.01, 0.02], [0, 0.01, -0.34], [0.04, 0.03, 0.14], [0.04, 0.03, -0.09], [0.4, 0.15, 0.2], [0.4, 0.14, 0.01], [1, 0.03, -0.12]], tris = [0, 1, 2, 3, 2, 1, 4, 5, 7, 4, 7, 6, 6, 7, 8]
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([1, -1].flatMap((s) => tris.flatMap((i) => [half[i][0] * s, half[i][1], half[i][2]])), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute([1, -1].flatMap(() => tris.flatMap((i) => i === 8 ? [0.1, 0.12, 0.15] : i > 3 ? [0.72, 0.76, 0.8] : [0.95, 0.96, 0.97])), 3))
  const all = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), N), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; all.frustumCulled = false; g.scene.add(all)
  g.frame(() => { for (let i = 0; i < N; i++) { const t = g.time + i * 37, r = 11 + (i * 7) % 12, a = t * 3.4 / r + i * 2.1, beat = Math.max(0, Math.sin(t * 0.7) - 0.6) * 2.5; o.position.set(-24 + (i % 3) * 11 + Math.cos(a) * r, 8 + (i * 5) % 7 + Math.sin(t * 0.3) * 1.5, -36 + Math.sin(a) * r); o.rotation.set(0, -a, 0.35); o.scale.set(1.3, 1.3 + beat * 4 * Math.sin(t * 11), 1.3); o.updateMatrix(); all.setMatrixAt(i, o.matrix) } all.instanceMatrix.needsUpdate = true })
}
