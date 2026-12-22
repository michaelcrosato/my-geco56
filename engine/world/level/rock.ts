// Rough rock instead of straight walls, for caves and mines: one smooth surface that bulges out of the walls and closes over the rooms.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import { clamp, noise2, noise3 } from '../../core/math'
import { surfaceNets } from '../../render/sculpt'
import { DIRS } from './map'
import { Distance } from './lattice'
import { Lighting } from './light'
import type { Shell } from './shell'

/** Builds the rock of every storey, adds it to the picture room by room, and returns the triangles to collide with. */
export function addRock(shell: Shell, o: { bulge: number; ceil: boolean }, fine: number): { points: Float32Array; index: Uint32Array }[] {
  const k = shell.skin, out: { points: Float32Array; index: Uint32Array }[] = []
  shell.lattices.forEach((L, f) => {
    const D = new Distance(L, 4, 3, Lighting.gaps), y0 = shell.o.y0 + f * shell.rise, H = k.tall, x0 = L.xs[0], z0 = L.zs[0], w = L.xs[L.N] - x0, d = L.zs[L.M] - z0, s = Math.max(fine, Math.cbrt(w * d * (H + 1) / 300000)), nx = Math.ceil(w / s) + 1, nz = Math.ceil(d / s) + 1, ny = Math.ceil((H + 1.6) / s) + 1
    const doors = shell.read.storeys[f].cells.flatMap((c) => { const q = shell.opening(c); if (!q) return []; const [nx, nz] = DIRS[c.dir]; return [{ x: c.pos.x, z: c.pos.z, nx, nz, w: q.w / 2 + 0.05, h: q.h, sill: c.kind === 'window' ? q.sill ?? 0 : 0, reach: q.w / 2 + 1.6 }] }), posts = shell.read.storeys[f].cells.filter((c) => c.kind === 'pillar')
    const f3 = (x: number, y: number, z: number) => {
      const open = D.smooth(x, z); if (open < -1) return -1; const up = (y - y0) / H; let calm = 1, gate = 9
      for (const q of doors) { const dx = x - q.x, dz = z - q.z, r = Math.abs(dx) + Math.abs(dz); if (r > q.reach + 2) continue; const n = Math.abs(dx * q.nx + dz * q.nz), a = Math.abs(dx * q.nz - dz * q.nx); calm = Math.min(calm, clamp((Math.hypot(Math.max(0, a - q.w), Math.max(0, n - k.thick / 2)) - 0.2) / 1.5)); if (a < q.w + 0.4) gate = Math.min(gate, Math.max(n - k.thick / 2, Math.min(q.h - 0.1 - (y - y0), (y - y0) - q.sill + (q.sill ? 0 : 1)))) }
      const big = noise3(x * 0.33 + 5, y * 0.42, z * 0.33), mid = noise3(x * 0.95, y * 1.05 + 9, z * 0.95), foot = Math.max(0, 0.32 - up) * 0.9, lean = Math.max(0, up - 0.55) * 1.3, b = o.bulge * calm, wall = open - 0.06 - b * (0.42 + 0.55 * big + 0.24 * mid + foot + lean)
      if (!o.ceil) return Math.min(wall, gate); const top = H * (0.95 + 0.12 * noise2(x * 0.17, z * 0.17, 3)) + 0.3 * o.bulge * mid - (y - y0), h = clamp(0.5 + (top - wall) / 2.4), m = top + (wall - top) * h - 1.2 * h * (1 - h) * calm; return Math.min(m, gate)
    }
    // Rock is where the function is below 0; nothing below the floor is needed.
    const lo = new Vector3(x0, y0 - s * 1.5, z0), g = surfaceNets(nx, ny, nz, lo, s, (x, y, z) => f3(x, Math.max(y, y0 - 0.2), z)), p = g.attributes.position, n = new Float32Array(p.count * 3), e = s * 0.5
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = f3(x + e, y, z) - f3(x - e, y, z), b = f3(x, y + e, z) - f3(x, y - e, z), c = f3(x, y, z + e) - f3(x, y, z - e), l = Math.hypot(a, b, c) || 1; n[i * 3] = a / l; n[i * 3 + 1] = b / l; n[i * 3 + 2] = c / l }
    // Sort the triangles by the room they face.
    const idx = g.index!, by = new Map<number, number[]>(); for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i), x = p.getX(a) + n[a * 3] * 0.7, z = p.getZ(a) + n[a * 3 + 2] * 0.7, c = Math.floor((x - x0) / k.cell), r = Math.floor((z - z0) / k.cell), u = x - x0 - (c + 0.5) * k.cell, v = z - z0 - (r + 0.5) * k.cell, t = k.thick / 2, room = L.room[clamp(r * 3 + (v < -t ? 0 : v > t ? 2 : 1), 0, L.M - 1) * L.N + clamp(c * 3 + (u < -t ? 0 : u > t ? 2 : 1), 0, L.N - 1)], l = by.get(room); l ? l.push(a, idx.getX(i + 1), idx.getX(i + 2)) : by.set(room, [a, idx.getX(i + 1), idx.getX(i + 2)]) }
    for (const [room, tri] of by) {
      const map = new Map<number, number>(), P: number[] = [], N: number[] = [], I = tri.map((v) => { let q = map.get(v); if (q === undefined) { map.set(v, q = P.length / 3); P.push(p.getX(v), p.getY(v), p.getZ(v)); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) } return q })
      const r = new BufferGeometry(); r.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); r.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); r.setIndex(I); shell.stills.geometry({ ...k.wall[0].s, solid: true }, r, new Matrix4(), { room, far: 400 })
    }
    out.push({ points: new Float32Array(p.array as Float32Array), index: new Uint32Array(idx.array) }); void posts
  })
  return out
}
