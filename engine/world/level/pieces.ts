// Builds places from the whole pieces of a toy kit: walls that join by themselves, floors laid cell by cell, and worlds of blocks.
import { Box3, Color, Matrix4, Quaternion, Vector3, type Mesh } from 'three'
import type { Game } from '../../game'
import { Rng } from '../../core/math'
import type { Level } from './level'
import { DIRS, isOpen, isWall, type LevelCell } from './map'

/** Names to choose from; repeat one to see it more often. */
type Names = string[]
export interface Pieces {
  /** Walls as wide as a cell. Which way a piece reaches is read from its shape. */
  walls?: { straight: Names; corner: string; tee: string; cross: string; end: string; post: string; door: string; window: string; /** Parts of the door piece to leave out. */ skip?: RegExp; /** Makes the walls lighter. */ light?: number }
  /** Floor pieces for rooms by theme, '' for the rest: as large as a cell, and as large as a quarter of one for the edges. */ floors?: Record<string, [Names, Names]>
  ceil?: string
  /** Stacks of blocks: how wide and how high a block is, what the ground and what walls are made of, from the bottom up. */
  blocks?: { size: number; high?: number; ground: Names; /** Where the map says _. */ other?: Names; /** At the edge of the world. */ edge?: Names; below?: Names; /** How many lie below the edge. */ deep?: number; walls: Names[]; top?: Names }
}
const boxes = new Map<string, Box3>(), reach = new Map<string, number>(), UP = new Vector3(0, 1, 0)
export const boundsOf = (g: Game, name: string): Box3 => { let b = boxes.get(name); if (!b) { const r = g.assets.model(name, 'level').root; r.updateMatrixWorld(true); boxes.set(name, b = new Box3().setFromObject(r)) } return b }
/** The sides a wall piece reaches, one bit for each direction of the map. */
function armsOf(g: Game, name: string): number {
  let bits = reach.get(name); if (bits !== undefined) return bits; bits = 0; const r = g.assets.model(name, 'level').root, v = new Vector3(), b = boundsOf(g, name), far = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 0.92; r.updateMatrixWorld(true)
  r.traverse((o) => { const m = o as Mesh; if (!m.isMesh || /_lod/.test(m.name)) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as any, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.x) < far * 0.45) { if (v.z < -far) bits! |= 1; if (v.z > far) bits! |= 4 } if (Math.abs(v.z) < far * 0.45) { if (v.x > far) bits! |= 2; if (v.x < -far) bits! |= 8 } } })
  reach.set(name, bits); return bits
}
/** Quarter turns that bring the arms of a piece onto the arms wanted, or -1. */
const turn = (have: number, want: number) => { for (let r = 0; r < 4; r++) if ((((have >> r) | (have << (4 - r))) & 15) === want) return r; return -1 }
const count = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1)

export function addPieces(level: Level, p: Pieces) {
  const { g, shell, stills } = level, C = level.cell, rng = new Rng(`${level.seed}/pieces`), q = new Quaternion(), tall = level.skin.tall
  const put = (name: string, x: number, y: number, z: number, turns: number, room: number, s = 1, top = false, skip?: RegExp, fine = 1, tint?: Color) => stills.model(name, new Matrix4().compose(new Vector3(x, y, z), q.setFromAxisAngle(UP, turns * Math.PI / 2), new Vector3(s, s, s)), { room, top, far: 260, fine, tint }, skip)
  const bright = p.walls?.light ? new Color().setScalar(p.walls.light) : undefined
  level.read.storeys.forEach((s, f) => {
    const y = shell.o.y0 + f * shell.rise, W = (c: LevelCell, x: number, z: number) => s.wall(c.col + x, c.row + z), used = (c: LevelCell) => c.kind !== 'void' && c.kind !== 'hole', K = p.walls, B = p.blocks
    for (const c of s.cells) {
      if (!used(c)) continue; const { x, z } = c.pos, wall = isWall(c.kind), inner = wall && [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => W(c, a, b))), room = c.room?.id ?? -1, L = shell.lattices[f], rooms = level.rooms
      if (p.floors && !inner && c.kind !== 'pool' && !(c.kind === 'stairs' && f > 0)) {
        const lay = (theme: string | undefined, x: number, z: number, w: number, small: boolean) => { const l = (c.other ? p.floors!._ : undefined) ?? p.floors![theme ?? ''] ?? p.floors![''], name = rng.pick(l[small ? 1 : 0]), b = boundsOf(g, name), k = w / (b.max.x - b.min.x); put(name, x, y - Math.min(b.max.y, 0.06) * k, z, rng.int(0, 3), wall ? -1 : room, k) }
        // Under a wall each quarter belongs to the room on its side.
        if (!wall) lay(c.room?.theme, x, z, C, false); else for (const a of [-1, 1]) for (const b of [-1, 1]) lay(rooms[L.room[L.id(c.col, c.row, a, b)]]?.theme ?? rooms[L.room[L.id(c.col, c.row, a, 0)]]?.theme ?? rooms[L.room[L.id(c.col, c.row, 0, b)]]?.theme, x + a * C / 4, z + b * C / 4, C / 2, true)
      }
      if (p.ceil && !inner && level.shell.o.ceil && !(c.kind === 'stairs' && f === level.read.storeys.length - 1)) { const b = boundsOf(g, p.ceil), k = C / (b.max.x - b.min.x), r = wall ? -1 : room; put(p.ceil, x, y + tall - b.min.y, z, 0, r, k, true); stills.sheet(level.skin.ceil!, r, true, false).slab(x - C / 2, z - C / 2, x + C / 2, z + C / 2, y + tall - b.min.y * 0.6, false) }
      if (K && wall && !inner) {
        const want = DIRS.reduce((m, [a, b], i) => m | (W(c, a, b) ? 1 << i : 0), 0), n = count(want), open = c.kind !== 'wall', k = C / 4
        let name = open ? c.kind === 'window' ? K.window : K.door : n === 4 ? K.cross : n === 3 ? K.tee : n === 2 ? want === 5 || want === 10 ? rng.pick(K.straight) : K.corner : n === 1 ? K.end : K.post, r = 0
        if (open) r = c.dir % 2 ? 1 : 0; else if (n && n < 4) { r = turn(armsOf(g, name), want); if (r < 0) { name = K.cross; r = 0 } else if (n === 2 && (want === 5 || want === 10)) { const [a, b] = DIRS[r === 0 ? 2 : 1], front = isOpen(s.kind(c.col + a, c.row + b)), back = isOpen(s.kind(c.col - a, c.row - b)); if (!front || (back && rng.chance(0.5))) r += 2 } }
        put(name, x, y, z, r, -1, k, false, open ? K.skip : undefined, 1, bright); level.pieces.set(`${c.col},${c.row},${f}`, { name, turns: ((r % 4) + 4) % 4 })
      }
      if (B) {
        const S = B.size, per = Math.max(1, Math.round(C / S)), k = C / per / S, u = C / per, H = (B.high ?? S) * k, edge = DIRS.some(([a, b]) => !used(s.at(c.col + a, c.row + b) ?? c) || !s.at(c.col + a, c.row + b))
        for (let i = 0; i < per; i++) for (let j = 0; j < per; j++) {
          const bx = x + (i - (per - 1) / 2) * u, bz = z + (j - (per - 1) / 2) * u, at = (name: string, top: number) => { const b = boundsOf(g, name); put(name, bx, top - (b.min.y < -0.5 ? Math.min(1, b.max.y) : b.max.y) * k, bz, rng.int(0, 3), wall ? -1 : room, k, false, undefined, 0.4) }
          if (wall ? c.kind !== 'wall' || edge : c.kind !== 'pool') at(rng.pick(c.other && B.other ? B.other : edge && B.edge ? B.edge : B.ground), y); if (c.kind === 'pool') at(rng.pick(B.below ?? B.ground), y - level.skin.pool.depth)
          if (edge && B.below) for (let d = 1; d <= (B.deep ?? 1); d++) if (d === 1 || rng.chance(0.6)) at(rng.pick(B.below), y - d * H)
          if (c.kind === 'wall') { const n = Math.max(1, Math.round(tall / H)); for (let h = 0; h < n; h++) if (!inner || h === n - 1) at(rng.pick(h === n - 1 && B.top ? B.top : B.walls[Math.min(h, B.walls.length - 1)]), y + (h + 1) * H) }
          else if (wall) { const o = shell.opening(c)!; for (let h = 0; h < Math.round(tall / H); h++) if ((h + 0.5) * H > o.h || (h + 0.5) * H < (o.sill ?? 0)) at(rng.pick(B.walls[Math.min(h, B.walls.length - 1)]), y + (h + 1) * H) }
        }
      }
    }
  })
}
