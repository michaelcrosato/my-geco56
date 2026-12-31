// What one sees of an airstrip besides its bare ground: whitewashed boards along both sides, and at each end a row of them and two posts in red and white, by which a pilot finds it from afar.
import { Mesh, type Material, type Object3D } from 'three'
import { Shape } from './flora'
import { board } from './landmarks'
import type { Land, XZ } from './land'

type P3 = [number, number, number]
const WHITE: P3 = [0.8, 0.79, 0.74], RED: P3 = [0.62, 0.09, 0.05], /** Metres from one board to the next. */ GAP = 25
export function marks(root: Object3D, paint: Material, { a, b, width, y }: Land['strips'][number]) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.sqrt(dx * dx + dz * dz), ux = dx / l, uz = dz / l, yaw = Math.atan2(ux, uz), s = new Shape(2, 0), at = (f: number, side: number, up: number): P3 => [ux * f - uz * side, up, uz * f + ux * side], n = Math.round(l / GAP), half = width / 2 + 1.2
  for (let i = 0; i <= n; i++) for (const q of [-1, 1]) board(s, at(l * i / n, q * half, 0.12), [0.5, 0.3, 2.2], WHITE, yaw)
  for (const end of [0, l]) { for (let k = 0; k < 6; k++) board(s, at(end + (end ? -4 : 4), (k - 2.5) * width / 7, 0.02), [width / 14, 0.05, 6], WHITE, yaw); for (const q of [-1, 1]) for (let k = 0; k < 4; k++) board(s, at(end, q * (half + 1.6), 0.3 + k * 0.55), [0.24, 0.55, 0.24], k % 2 ? WHITE : RED, yaw) }
  const m = new Mesh(s.build(), paint); m.position.set(a.x, y, a.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.userData.noCollide = true; m.name = 'airstrip'; root.add(m)
}
/** Round places in which nothing grows as high as a wing: all along it, and wider ones before its ends, over which one comes in. */
export function clearings({ a, b, width }: { a: XZ; b: XZ; width: number }): { x: number; z: number; r: number }[] {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.sqrt(dx * dx + dz * dz), r = width / 2 + 11, n = Math.max(1, Math.ceil(l / (r * 0.8))), out = Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + dx * i / n, z: a.z + dz * i / n, r })); for (const [f, wide] of [[-28, 4], [-62, 9], [l + 28, 4], [l + 62, 9]]) out.push({ x: a.x + dx / l * f, z: a.z + dz / l * f, r: r + wide }); return out
}
