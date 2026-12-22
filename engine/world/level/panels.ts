// Covers walls with the pieces of a building kit: as many as fit between doors, windows and corners, stretched a little to end exactly there.
import { Matrix4, Quaternion, Vector3 } from 'three'
import { Rng } from '../../core/math'
import type { Level } from './level'
import { FLOOR } from './lattice'
import { DIRS } from './map'
import type { Surf } from './surface'

export interface Panels {
  /** Metres a piece is wide, and how much all pieces are scaled. */ wide: number; scale?: number
  /** Pieces from the floor up: names to choose from (repeat one to see it more often) and the height they stand at. */ rows: [string[], number][]
  /** Piece that frames a door, its scale, and how many metres of wall it covers to each side of the middle. */ door?: [string, number, number]
  /** Piece that frames a window. */ window?: string
  /** Post that stands where a wall turns away from you. */ corner?: string
  /** What is behind the pieces and in gaps too narrow for one. */ fill: Surf
}
const UP = new Vector3(0, 1, 0)
export function addPanels(level: Level, p: Panels) {
  const { shell, stills } = level, rng = new Rng(`${level.seed}/panels`), tall = level.skin.tall, k = p.scale ?? 1, wide = p.wide * k, q = new Quaternion()
  const put = (name: string, x: number, y: number, z: number, yaw: number, sx: number, sy: number, room: number) => stills.model(name, new Matrix4().compose(new Vector3(x, y, z), q.setFromAxisAngle(UP, yaw), new Vector3(sx, sy, sy)), { room })
  shell.runs.forEach((runs, f) => {
    const y = shell.o.y0 + f * shell.rise
    for (const r of runs) {
      if (r.room < 0 || r.kind !== FLOOR) continue; const yaw = Math.atan2(r.nx, r.nz), at = (s: number, d = 0) => [r.x + r.dx * s + r.nx * d, r.z + r.dz * s + r.nz * d]; shell.face(r, 0, r.len, y, y + tall, -0.21, p.fill)
      const cuts = r.holes.map((h) => { const c = (h.s0 + h.s1) / 2, door = h.cell.kind !== 'window', half = door ? p.door?.[2] ?? (h.s1 - h.s0) / 2 + (level.skin.door.frame?.w ?? 0) : p.window ? wide / 2 : (h.s1 - h.s0) / 2 + (level.skin.window.frame?.w ?? 0); return { a: Math.max(0, c - half), b: Math.min(r.len, c + half), c, h, door } }).sort((a, b) => a.a - b.a)
      const own = p.rows.map(([names]) => rng.pick(names)); let s = 0; const parts: [number, number][] = []; for (const c of cuts) { parts.push([s, c.a]); s = c.b } parts.push([s, r.len])
      for (const [a, b] of parts) {
        const len = b - a; if (len < 0.02) continue; const n = Math.max(1, Math.round(len / wide)), w = len / n
        if (len < wide * 0.42) { shell.face(r, a, b, y, y + tall, 0.004, p.fill); continue }
        for (let i = 0; i < n; i++) { const [x, z] = at(a + (i + 0.5) * w); p.rows.forEach(([, h], j) => put(own[j], x, y + h * k, z, yaw, w / p.wide, k, r.room)) }
      }
      for (const c of cuts) {
        const [x, z] = at(c.c)
        if (!c.door && p.window) { put(p.window, x, y, z, yaw, k, k, r.room); p.rows.forEach(([names, h], j) => { if (h > 0 || /_top_/.test(names[0])) put(own[j], x, y + h * k, z, yaw, k, k, r.room) }) } else if (!c.door || !p.door) { shell.face(r, c.a, c.h.s0, y, y + tall, 0, p.fill); shell.face(r, c.h.s1, c.b, y, y + tall, 0, p.fill); shell.face(r, c.h.s0, c.h.s1, c.h.y1, y + tall, 0, p.fill); if (c.h.y0 > y) shell.face(r, c.h.s0, c.h.s1, y, c.h.y0, 0, p.fill) } else if (tall > 5.02 * p.door[1]) shell.face(r, c.a, c.b, y + 5 * p.door[1], y + tall, 0, p.fill)
      }
      if (p.corner && r.right === 'out') { const [x, z] = at(r.len, 0); put(p.corner, x - (r.nx - r.dx) * 0.05, y, z - (r.nz - r.dz) * 0.05, Math.atan2(r.nx + r.dx, r.nz + r.dz), k, tall / 5, r.room) }
    }
    if (p.door) for (const c of shell.read.storeys[f].cells) if (c.kind === 'door' || c.kind === 'arch') put(p.door[0], c.pos.x, y, c.pos.z, Math.atan2(DIRS[c.dir][0], DIRS[c.dir][1]), p.door[1], p.door[1], -1)
  })
}
