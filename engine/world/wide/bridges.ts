// Bridges where ways go over rivers: planks on beams, with a rail on both sides; for roads broader and on posts.
import { Euler, Mesh, Quaternion, Vector3, type Material, type Object3D } from 'three'
import type { Game } from '../../game'
import { mixc, Shape } from '../flora'
import { beam, board, WOOD } from '../landmarks'
import type { Rng } from '../../core/math'
import type { Crossing } from './ways'

export function bridge(g: Game, root: Object3D, wood: Material, c: Crossing, rng: Rng) {
  const { a, b } = c, dx = b.x - a.x, dz = b.z - a.z, flat = Math.sqrt(dx * dx + dz * dz), long = Math.sqrt(flat * flat + (b.y - a.y) ** 2) + 1.2, W = c.width + 0.5, road = c.width >= 3.6, yaw = Math.atan2(dx, dz), pitch = -Math.atan2(b.y - a.y, flat), L = long / 2, s = new Shape(6, 0), R = road ? 0.2 : 0.13
  for (const q of [-1, 1]) beam(s, [q * W * 0.36, -0.1 - R, -L + 0.1], [q * W * 0.36, -0.1 - R, L - 0.1], R); if (long > 11) { const n = Math.ceil(long / 9); for (let i = 1; i < n; i++) { const z = -L + long * i / n; for (const q of [-1, 1]) beam(s, [q * W * 0.4, -0.1, z], [q * W * 0.47, -4.2, z], R * 1.1); beam(s, [-W * 0.5, -0.3 - R, z], [W * 0.5, -0.3 - R, z], R * 0.9) } }
  const planks = Math.round(long / 0.36); for (let i = 0; i < planks; i++) board(s, [rng.range(-0.05, 0.05), -0.05, -L + (i + 0.5) * long / planks], [W, 0.09, long / planks * 0.92], mixc(WOOD[0], WOOD[1], 0.45 + rng.range(0, 0.55)), rng.range(-0.015, 0.015))
  const posts = Math.max(2, Math.round(long / 2.1) + 1); for (const q of [-1, 1]) { const x = q * (W / 2 - 0.09); for (let i = 0; i < posts; i++) board(s, [x, 0.42, -L + 0.12 + (long - 0.24) * i / (posts - 1)], [0.13, 1.02, 0.13], mixc(WOOD[0], WOOD[1], rng.range(0.25, 0.7))); beam(s, [x, 0.94, -L], [x, 0.94, L], 0.065); beam(s, [x, 0.5, -L], [x, 0.5, L], 0.045) }
  const m = new Mesh(s.build(), wood), turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ')), mid = new Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); m.position.copy(mid); m.quaternion.copy(turn); m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.userData.noCollide = true; m.name = 'bridge'; root.add(m)
  // Feet and wheels go over one smooth deck, not over every plank.
  const D = g.physics.R.ColliderDesc, box = (x: number, y: number, hx: number, hy: number) => { const p = new Vector3(x, y, 0).applyQuaternion(turn).add(mid); g.physics.addWorld(D.cuboid(hx, hy, L).setTranslation(p.x, p.y, p.z).setRotation(turn)) }; box(0, -0.12, W / 2, 0.12); for (const q of [-1, 1]) box(q * (W / 2 - 0.09), 0.5, 0.07, 0.5)
}
