// Where lamps go: along walls and over the middle of rooms.
import type { Dresser } from './dress'
import type { Bay } from './shell'

/** Lamps along the walls, as far from each other as they can be. */
export function wallLights(d: Dresser, kind: string, y: number, every: number, o: { power?: number; color?: string } = {}) {
  const all = d.free((b) => b.left > 0.45 && b.right > 0.45), picked: Bay[] = []; if (!all.length) return
  const near = (b: Bay) => picked.reduce((m, p) => Math.min(m, Math.hypot(p.x - b.x, p.z - b.z)), Infinity)
  // Start opposite the longest stretch of wall, then always take the bay furthest from the lamps there are.
  all.sort((a, b) => b.run.len - a.run.len || Math.abs(a.s - a.run.len / 2) - Math.abs(b.s - b.run.len / 2)); picked.push(all[0])
  for (;;) { let best: Bay | undefined, far = every; for (const b of all) { const q = near(b); if (q > far + 0.01) { far = q; best = b } } if (!best) break; picked.push(best) }
  const rock = d.level.rock[d.room.floor]; for (const b of picked) { d.used.add(b); const off = rock ? Math.max(0, rock.out(b.x, d.y + y + 0.2, b.z, b.nx, b.nz) - 0.12) : 0; d.lamp(kind, b.x + b.nx * off, y, b.z + b.nz * off, b.yaw, o) }
}
/** Lamps in the ceiling at even distances. */
export function ceilingLights(d: Dresser, kind: string, every: number, o: { power?: number; color?: string; turn?: boolean; min?: number } = {}) {
  if (d.big < (o.min ?? 0)) return; const nx = Math.max(1, Math.round(d.w / every)), nz = Math.max(1, Math.round(d.d / every)), y = d.level.style.skin.tall
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = d.room.min.x + (i + 0.5) * d.w / nx, z = d.room.min.z + (j + 0.5) * d.d / nz; if (d.level.under([x, z], d.room.floor)?.room === d.room) d.lamp(kind, x, y, z, o.turn === undefined ? d.w >= d.d ? 0 : Math.PI / 2 : o.turn ? Math.PI / 2 : 0, o) }
}
