// Rough rock instead of straight walls, for caves and mines: one smooth surface that bulges out of the walls and closes over the rooms.
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { clamp, noise2, noise3 } from '../../core/math'
import { surfaceNets } from '../../render/sculpt'
import { DIRS } from './map'
import { Distance, HOLE, VOID } from './lattice'
import { Lighting } from './light'
import type { Dresser } from './dress'
import type { Shell } from './shell'

/** The rock of one storey: triangles to collide with, how high its ceiling is anywhere, and how far it bulges out of a wall in one direction. */
export interface Rock { points: Float32Array; index: Uint32Array; top: (x: number, z: number) => number; out: (x: number, y: number, z: number, nx: number, nz: number) => number; /** Is there room for a person, and not rock? */ open: (x: number, z: number) => boolean }
/** Builds the rock of every storey, adds it to the picture room by room, and returns the triangles to collide with. */
export function addRock(shell: Shell, o: { bulge: number; ceil: boolean }, fine: number): Rock[] {
  const k = shell.skin, out: Rock[] = []
  shell.lattices.forEach((L, f) => {
    const D = new Distance(L, 4, 3, Lighting.gaps), y0 = shell.o.y0 + f * shell.rise, H = k.tall, x0 = L.xs[0], z0 = L.zs[0], w = L.xs[L.N] - x0, d = L.zs[L.M] - z0, s = Math.max(fine, Math.cbrt(w * d * (H + 1) / 300000)), nx = Math.ceil(w / s) + 1, nz = Math.ceil(d / s) + 1, last = f === shell.lattices.length - 1, ny = last ? Math.ceil((H * 1.12 + 0.8) / s) + 5 : Math.floor((shell.rise - 0.1) / s + 1.5) + 1
    const doors = shell.read.storeys[f].cells.flatMap((c) => { const q = shell.opening(c); if (!q) return []; const [nx, nz] = DIRS[c.dir]; return [{ x: c.pos.x, z: c.pos.z, nx, nz, w: q.w / 2 + 0.05, h: q.h, sill: c.kind === 'window' ? q.sill ?? 0 : 0, reach: q.w / 2 + 1.6 }] })
    // A room that is there twice has the same rock both times.
    const e2 = k.cell / 2, twins = (shell.o.twins ?? []).filter((t) => t.room.floor === f).map(({ room: { min, max }, d }) => ({ x0: min.x - e2, x1: max.x + e2, z0: min.z - e2, z1: max.z + e2, d }))
    // Above stairs the rock is open; below another storey it ends under its floor.
    const out3 = last ? shell.exits : shell.lattices[f + 1].rects((x) => x === HOLE)
    const f3 = (x: number, y: number, z: number) => {
      const open = D.smooth(x, z); if (open < -1) return -1; const up = (y - y0) / H; let calm = 1, gate = 9
      for (const q of doors) { const dx = x - q.x, dz = z - q.z, r = Math.abs(dx) + Math.abs(dz); if (r > q.reach + 2) continue; const n = Math.abs(dx * q.nx + dz * q.nz), a = Math.abs(dx * q.nz - dz * q.nx); calm = Math.min(calm, clamp((Math.hypot(Math.max(0, a - q.w), Math.max(0, n - k.thick / 2)) - 0.2) / 1.5)); if (a < q.w + 0.4) gate = Math.min(gate, Math.max(n - k.thick / 2, Math.min(q.h - 0.1 - (y - y0), (y - y0) - q.sill + (q.sill ? 0 : 1)))) }
      let u = x, v = z; for (const t of twins) if (x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) { u -= t.d.x; v -= t.d.z; break }
      const big = noise3(u * 0.33 + 5, y * 0.42, v * 0.33), mid = noise3(u * 0.95, y * 1.05 + 9, v * 0.95), foot = Math.max(0, 0.32 - up) * 0.9, lean = Math.max(0, up - 0.55) * 1.3, b = o.bulge * calm, wall = open - 0.06 - b * (0.42 + 0.55 * big + 0.24 * mid + foot + lean)
      if (!o.ceil) return Math.min(wall, gate); const high = H * (0.95 + 0.12 * noise2(u * 0.17, v * 0.17, 3)) + 0.3 * o.bulge * mid, over = Math.max(0, high - H + 0.1), top = high - over + over / (1 + over * 2.8) - (y - y0), h = clamp(0.5 + (top - wall) / 2.4), m = top + (wall - top) * h - 1.2 * h * (1 - h) * calm; let up3 = -9; for (const q of out3) up3 = Math.max(up3, Math.min(q.x1 - 0.1 - x, x - q.x0 - 0.1, q.z1 - 0.1 - z, z - q.z0 - 0.1, y - y0 - 1)); return Math.max(Math.min(m, gate), up3)
    }
    // Rock is where the function is below 0; nothing below the floor is needed.
    const lo = new Vector3(x0, y0 - s * 1.5, z0), g = surfaceNets(nx, ny, nz, lo, s, (x, y, z) => f3(x, Math.max(y, y0 - 0.2), z)), p = g.attributes.position, n = new Float32Array(p.count * 3), e = s * 0.5
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = f3(x + e, y, z) - f3(x - e, y, z), b = f3(x, y + e, z) - f3(x, y - e, z), c = f3(x, y, z + e) - f3(x, y, z - e), l = Math.hypot(a, b, c) || 1; n[i * 3] = a / l; n[i * 3 + 1] = b / l; n[i * 3 + 2] = c / l }
    // Sort the triangles by the room they face.
    const idx = g.index!, by = new Map<number, number[]>(), kept: number[] = []; for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), x = p.getX(a) + n[a * 3] * 0.7, z = p.getZ(a) + n[a * 3 + 2] * 0.7, c = Math.floor((x - x0) / k.cell), r = Math.floor((z - z0) / k.cell), u = x - x0 - (c + 0.5) * k.cell, v = z - z0 - (r + 0.5) * k.cell, t = k.thick / 2, q = clamp(r * 3 + (v < -t ? 0 : v > t ? 2 : 1), 0, L.M - 1) * L.N + clamp(c * 3 + (u < -t ? 0 : u > t ? 2 : 1), 0, L.N - 1); if (!shell.o.outside && L.kind[q] === VOID) continue // a hill of its own stands there
      const tri = [a, idx.getX(i + 1), idx.getX(i + 2)], l = by.get(L.room[q]); kept.push(...tri); l ? l.push(...tri) : by.set(L.room[q], tri)
    }
    for (const [room, tri] of by) {
      const map = new Map<number, number>(), P: number[] = [], N: number[] = [], I = tri.map((v) => { let q = map.get(v); if (q === undefined) { map.set(v, q = P.length / 3); P.push(p.getX(v), p.getY(v), p.getZ(v)); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) } return q })
      const r = new BufferGeometry(); r.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); r.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); r.setIndex(I); shell.stills.geometry({ ...k.wall[0].s, solid: true }, r, new Matrix4(), { room, far: 400 })
    }
    out.push({ open: (x, z) => { const d = D.smooth(x, z); return d > 1.7 || (d > 0 && f3(x, y0 + 0.4, z) > 0.04 && f3(x, y0 + 1.3, z) > 0.04) }, points: new Float32Array(p.array as Float32Array), index: new Uint32Array(kept), top: (x, z) => { let y = y0 + 1.6; while (y < y0 + H + 0.4 && f3(x, y, z) > 0) y += 0.12; return y }, out: (x, y, z, nx, nz) => { let t = 2; while (t > 0 && f3(x + nx * t, y, z + nz * t) > 0) t -= 0.05; return t } })
  })
  return out
}
const spikes: BufferGeometry[] = []
/** A dripstone one metre long, hanging down: ringed, bent a little, wide where it leaves the rock. */
function spike(i: number): BufferGeometry {
  if (spikes[i]) return spikes[i]; const n = 10, m = 12, P: number[] = [], I: number[] = []
  for (let j = 0; j <= m; j++) { const t = (j / m) ** 0.85, r = 0.15 * (1 - t) ** 0.75 * (1 + 0.16 * Math.sin(t * 31 + i * 2)) + 0.26 * Math.exp(-t * 11), cx = 0.05 * noise2(t * 2.3, i * 7.1) * t, cz = 0.05 * noise2(t * 2.3, i * 7.1 + 40) * t; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, q = r * (1 + 0.28 * noise3(Math.sin(a) * 1.3, t * 2.2, Math.cos(a) * 1.3 + i * 9)); P.push(cx + Math.sin(a) * q, 0.06 - t * 1.06, cz + Math.cos(a) * q) } }
  for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + (k + 1) % n; I.push(a, a + n, b, b, a + n, b + n) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeVertexNormals(); return spikes[i] = g
}
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _p = new Vector3(), _s = new Vector3()
/** Dripstones in clusters: hanging from the ceiling, standing below, here and there grown together. */
export function dripstones(d: Dresser, rock: Rock) {
  const { level: l, room, rng } = d, S = { ...l.skin.wall[0].s, solid: true }, put = (x: number, y: number, z: number, long: number, wide: number, up: boolean) => { l.stills.geometry(S, spike(rng.int(0, 4)), _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set((up ? Math.PI : 0) + rng.range(-0.05, 0.05), rng.range(0, 6.3), rng.range(-0.05, 0.05))), _s.set(wide, long, wide)), { room: room.id, far: 70 }) }
  const cluster = (x: number, y: number, z: number, big: number, up: boolean) => { const n = rng.int(3, 7); for (let i = 0; i < n; i++) { const a = i * 2.4 + rng.range(0, 1), q = i ? rng.range(0.16, 0.5) * Math.sqrt(big) : 0, h = big * (i ? rng.range(0.25, 0.7) : 1); put(x + Math.sin(a) * q, y, z + Math.cos(a) * q, h, (up ? 1.5 : 0.95) * (0.45 + 0.55 * h), up) } }
  const cells = room.cells.filter((c) => c.kind !== 'stairs'); if (!cells.length) return; for (let i = 0, n = Math.round(d.w * d.d / 9); i < n; i++) { const c = rng.pick(cells), x = c.pos.x + rng.range(-1.3, 1.3), z = c.pos.z + rng.range(-1.3, 1.3), top = rock.top(x, z); if (top - d.y > l.skin.tall * 0.66 && top - d.y < l.skin.tall + 0.3) cluster(x, top + 0.05, z, rng.range(0.45, 1.5) * Math.min(1, l.skin.tall / 5), false) }
  for (const b of d.free()) if (rng.chance(0.55)) { const off = rng.range(0.7, 1.1), x = b.x + b.nx * off, z = b.z + b.nz * off, big = rng.range(0.5, 1.7), r = 0.16 + big * 0.14; if (d.space.box(x, z, r + 0.2, r + 0.2, 0)) continue; d.space.box(x, z, r, r, 0, 4); cluster(x, d.y - 0.03, z, big, true); l.bulk.push({ shape: 'drum', x, y: d.y, z, w: r * 2, h: big * 0.8, d: r * 2, yaw: 0 }); d.used.add(b) }
  if (d.big > 8) for (let i = 0; i < d.w * d.d / 70; i++) { const c = rng.pick(cells), x = c.pos.x + rng.range(-0.8, 0.8), z = c.pos.z + rng.range(-0.8, 0.8), top = rock.top(x, z), h = top - d.y; if (d.space.box(x, z, 1.1, 1.1, 0)) continue; d.space.box(x, z, 0.5, 0.5, 0, 4); put(x, top + 0.05, z, h * 0.78, 2.1, false); put(x, d.y - 0.03, z, h * 0.62, 2.6, true); cluster(x + 0.4, top + 0.05, z, 1, false); cluster(x - 0.3, d.y - 0.03, z + 0.3, 0.6, true); l.column(x, z, 0.38, true, room.floor) }
}
