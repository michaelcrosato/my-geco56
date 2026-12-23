// The skeleton of a wall: posts from floor to ceiling where the cells of the map meet, in line with the beams, with bolts on them.
import { BufferGeometry, Matrix4 } from 'three'
import type { Run } from './lattice'
import { Sheet, type P3 } from './mesh'
import type { Shell } from './shell'
import type { Surf } from './surface'

export interface Frame { s: Surf; /** Width and how far it stands out. */ w: number; d: number; /** Only up to this height. */ to?: number; bolts?: boolean; /** Also in the middle of every cell. */ half?: boolean }

const _b = new Map<number, BufferGeometry>()
/** Pairs of bolts up a post: at the foot, at the head and between. */
function boltsFor(tall: number): BufferGeometry {
  let g = _b.get(tall); if (g) return g; const S = new Sheet(1), r = 0.012, d = 0.009, ys = [0.2, ...(tall > 1.5 ? [tall * 0.5 - 0.06, tall * 0.5 + 0.06] : []), tall - 0.16]
  for (const y of ys) for (const x of [-0.026, 0.026]) { const P = (i: number, z: number, k = r): P3 => { const a = i * Math.PI / 3 + y * 9; return [x + Math.cos(a) * k, y + Math.sin(a) * k, z] }; for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3 + y * 9; S.quad(P(i, 0), P(i + 1, 0), P(i + 1, d, r * 0.85), P(i, d, r * 0.85), [Math.cos(a), Math.sin(a), 0.4], [0, 0, 0.01, 0, 0.01, 0.01, 0, 0.01]) } const k = S.vert(x, y, d, 0, 0, 1, 0, 0); for (let i = 0; i < 6; i++) S.vert(...P(i, d, r * 0.85), 0, 0, 1, 0, 0); for (let i = 0; i < 6; i++) S.idx.push(k, k + 1 + i, k + 1 + (i + 1) % 6) }
  _b.set(tall, g = S.geometry()); return g
}
const BOLT: Surf = { tint: '#6b6660', metal: 0.3, rough: 0.55 }

export function addFrames(shell: Shell) {
  const { stills, read, skin } = shell, C = skin.cell; if (shell.o.bare) return
  shell.runs.forEach((runs, f) => { const y = shell.o.y0 + f * shell.rise, zero = read.storeys[f].cells[0].pos
    for (const r of runs) {
      const paint = shell.paint(r.room), F = paint?.frame === false ? undefined : paint?.frame ?? skin.frame; if (r.room < 0 || !F || paint?.fall || shell.behind(r)?.kind === 'mass') continue
      const tall = Math.min(F.to ?? 99, shell.tall(r.room)), out = Math.max(0, ...(paint?.wall ?? skin.wall).map((b) => b.out ?? 0)), S = stills.sheet(F.s, r.room), first = (r.dx ? r.x - zero.x : r.z - zero.z) * (r.dx + r.dz), step = F.half ? C / 2 : C
      // Where cells meet: half a cell from their middles.
      for (let k = Math.ceil((first - C / 2) / step - 1e-6); ; k++) { const s = k * step + C / 2 - first; if (s > r.len) break; if (s > F.w * 0.7 && s < r.len - F.w * 0.7 && !r.holes.some((h) => s > h.s0 - (skin.door.frame?.w ?? 0) - F.w * 0.6 && s < h.s1 + (skin.door.frame?.w ?? 0) + F.w * 0.6 && h.y0 < y + tall)) one(r, s, F.w, k) }
      // Corners get a narrower one on both sides.
      if (!F.half) { if (r.left === 'in') one(r, F.w * 0.3 + F.d * 0.5, F.w * 0.6, 91, false); if (r.right === 'in') one(r, r.len - F.w * 0.3 - F.d * 0.5, F.w * 0.6, 92, false) }
      function one(r: Run, s: number, w: number, seed: number, bolts = true) {
        const h = w / 2, b = Math.min(0.012, F!.d * 0.4), d = out + F!.d, at = (a: number, v: number, q: number): P3 => [r.x + r.dx * (s + a) + r.nx * q, y + v, r.z + r.dz * (s + a) + r.nz * q], u0 = ((seed * 0.37) % 1 + 1) % 1 * 0.9 + s * 0.13, v0 = (seed * 0.61) % 1 * 0.8
        // Flange, two broken edges, two sides.
        for (const [a0, q0, a1, q1] of [[-h, 0, -h, d - b], [-h, d - b, -h + b, d], [-h + b, d, h - b, d], [h - b, d, h, d - b], [h, d - b, h, 0]]) { const l = Math.hypot(a1 - a0, q1 - q0), na = (q0 - q1) / l, nq = (a1 - a0) / l, u = u0 + a0 + (a0 === a1 ? (a0 < 0 ? q0 - d : d - q0) : 0); S.quad(at(a0, 0, q0), at(a1, 0, q1), at(a1, tall, q1), at(a0, tall, q0), [r.dx * na + r.nx * nq, 0, r.dz * na + r.nz * nq], [u, v0, u + l, v0, u + l, v0 + tall, u, v0 + tall]) }
        if (bolts && F!.bolts) stills.geometry(BOLT, boltsFor(tall), new Matrix4().makeRotationY(Math.atan2(r.nx, r.nz)).setPosition(...at(0, 0, d - 0.001)), { room: r.room, far: 9 }, 'bolts' + tall)
      }
    } })
}
