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
/** No place in a room is far from a lamp that works: where one is, another hangs from the ceiling. */
export function moreLight(d: Dresser, [kind, every, power, color]: [string, number, number, string?]) {
  const { room, level } = d, far = (x: number, z: number) => level.lamps.reduce((m, l) => l.room === room.id && l.on && !l.backup && !l.always && l.flicker < 0.9 ? Math.min(m, Math.hypot(l.pos.x - x, l.pos.z - z)) : m, 99)
  for (let n = 0; n < 5; n++) {
    let best: { x: number; z: number } | undefined, top = 0, worst = 0
    for (const c of room.cells) { if (c.kind !== 'floor') continue; const { x, z } = c.pos, q = far(x, z), rim = Math.min(x - room.min.x, room.max.x - x, z - room.min.z, room.max.z - z); worst = Math.max(worst, q); if (q < every * 0.6) continue; const s = Math.min(q, every * 1.4) + Math.min(rim, 2.6) * 0.9; if (s > top + 0.01) { top = s; best = c.pos } }
    if (!best || worst < every) return; d.lamp(kind, best.x, level.skin.tall, best.z, d.w >= d.d ? 0 : Math.PI / 2, { power, color, sure: true })
  }
}
/** A sign that shines over each door from a room into a corridor; a room without such a door gets one over its first. */
export function wayOut(d: Dresser) {
  const doors = d.bays.filter((b) => b.hole?.cell.kind === 'door' && b.hole.cell.ch !== '%'); if (!doors.length || d.room.kind === 'corridor') return
  const beyond = (b: Bay) => d.level.under([b.x - b.nx * (d.level.skin.thick + 0.9), b.z - b.nz * (d.level.skin.thick + 0.9)], d.room.floor)?.room, out = doors.filter((b) => { const r = beyond(b); return !r || r.kind === 'corridor' })
  for (const b of out.length ? out : doors.slice(0, 1)) { const y = b.hole!.y1 - d.y + (d.level.skin.door.frame?.w ?? 0.1) + 0.15; if (y < d.level.skin.tall - 0.12) d.lamp('exit', b.x + b.nx * 0.03, y, b.z + b.nz * 0.03, b.yaw, { sure: true, always: true }) }
}
