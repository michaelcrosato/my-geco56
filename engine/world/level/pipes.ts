// Pipes that come from somewhere and go somewhere: along the walls of a tunnel from one end to the other, up from the floor into the ceiling; and a grating to walk on over a canal.
import type { Object3D } from 'three'
import { finishSculpt, Maker } from '../../render/sculpt'
import type { Dresser } from './dress'
import type { Bay } from './shell'
import type { Surf } from './surface'
import { markAt, sweep, tube } from './track'

const OLD: Surf = { map: 'steel_dark_worn', tile: 1.1, tint: '#8a7462', tone: 0.3 }, GREEN: Surf = { map: 'steel_dark_worn', tile: 0.9, tint: '#7f9488', tone: 0.3 }, IRON: Surf = { tint: '#33352f', metal: 0.4, rough: 0.6 }
/** Metres over the floor at which they run, over the lamps. */
const HIGH = 2.72, OFF = 0.18
/** How far the walls of a room have come in so high up. */
const inward = (d: Dresser, y: number) => d.bays.reduce((m, b) => Math.max(m, d.lean(b, y)), 0)
/** Two pipes on hooks along the longest walls of a tunnel under a round ceiling. Where a door or another tunnel opens they go into the wall. */
export function wallPipes(d: Dresser): boolean {
  const { level: l, room } = d, lines = l.vaults?.trace(room.id, 0) ?? [], { stills } = l; if (!lines.length || inward(d, HIGH) > 1) return false; const put = { room: room.id, far: 60, top: true } /* they stand far out of a wall that leans */, sheet = (s: Surf) => stills.sheet(s, room.id, true, false, 90)
  for (const [i, way] of lines.entries()) {
    const a = way[0].at, b = way[way.length - 1].at; if (i % 2 || b - a < 3) continue
    for (const [s, r, y, more] of [[OLD, 0.11, HIGH, 0], [GREEN, 0.065, HIGH - 0.27, 0.03]] as const) { const off = inward(d, y + r) + r + 0.15 + more; sweep(way, d.y + y, off, tube(r, 10), () => sheet(s)); for (const t of [a, b]) { const m = markAt(way, t); stills.box(IRON, off + 0.3, r * 3, r * 3, m.x + m.sx * (off - 0.3) / 2, d.y + y, m.z + m.sz * (off - 0.3) / 2, { ...put, yaw: Math.atan2(-m.sz, m.sx), round: 0.02 }) } }
    for (let t = a + 0.8; t < b - 0.4; t += 2.4) { const m = markAt(way, t), yaw = Math.atan2(-m.sz, m.sx), w = inward(d, HIGH) + 0.41; stills.box(IRON, w, 0.035, 0.05, m.x + m.sx * w / 2, d.y + HIGH - 0.128, m.z + m.sz * w / 2, { ...put, yaw, far: 30, round: 0.004 }); stills.box(IRON, 0.02, 0.32, 0.05, m.x + m.sx * (w - 0.01), d.y + HIGH - 0.24, m.z + m.sz * (w - 0.01), { ...put, yaw, far: 30, round: 0 }) }
  } return true
}
const made = new Map<number, Object3D>()
/** A pipe from the floor up to the ceiling, or to where a round one meets it, with a valve where a hand reaches it. */
export function riser(d: Dresser, b: Bay): boolean {
  if (!d.hang('pipe_valve', b, 1.25)) return false; let top = 0.5; while (top < d.tall && d.lean(b, top) < OFF + 0.16) top += 0.1; const h = Math.round(Math.min(top, d.tall) * 10) / 10
  const make = () => { let o = made.get(h); if (!o) { const m = new Maker(5); m.paint('#6a7a72', 'metal'); m.cylinder(0.09, h, { bevel: 0 }).at(0, h / 2, OFF); m.paint('iron'); for (const y of [0.05, 0.62, 1.88, h - 0.05]) if (y < h) m.cylinder(0.125, 0.06).at(0, y, OFF); for (const y of [0.4, 2.15]) if (y < h - 0.2) m.box(0.24, 0.05, OFF, 0.006).at(0, y, OFF / 2); made.set(h, o = finishSculpt(m, { shade: 0.85, fade: 0.18, seed: 3 }, 6)) } return o }
  d.level.stills.object(`riser ${h}`, make, d.level.stills.matrix(b.x, d.y, b.z, b.yaw), { room: d.room.id, far: 70 }); return true
}
/** Gratings across the water of a hall, from bank to bank: one in the middle, more where it is long. False where there is none to cross. */
export function crossings(d: Dresser): boolean {
  const { level: l, room } = d, s = l.read.storeys[room.floor], wet = room.cells.filter((c) => c.kind === 'pool'); if (!wet.length) return false; const C = l.cell, done: { x: number; z: number }[] = []
  const land = (c: (typeof wet)[0], dx: number, dz: number) => { for (let i = 1; i < 4; i++) { const q = s.at(c.col + dx * i, c.row + dz * i); if (q?.kind !== 'pool') return q?.kind === 'floor' ? i : 0 } return 0 }, spots = wet.flatMap((c) => [[1, 0], [0, 1]].flatMap(([dx, dz]) => { const on = land(c, dx, dz), back = land(c, -dx, -dz); return on && back === 1 ? [{ x: c.pos.x + dx * (on - 1) * C / 2, z: c.pos.z + dz * (on - 1) * C / 2, long: on * C, yaw: dx ? 0 : Math.PI / 2 }] : [] }))
  spots.sort((a, b) => Math.hypot(a.x - room.center.x, a.z - room.center.z) - Math.hypot(b.x - room.center.x, b.z - room.center.z))
  for (const q of spots) { if (q.long > 9 || done.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 13)) continue; const bank = (e: number, mark = 0) => { const o = e * (q.long / 2 + 0.55); return d.space.box(q.x + (q.yaw ? 0 : o), q.z + (q.yaw ? o : 0), 0.5, 0.5, 0, mark) }; if (bank(-1) & 5 || bank(1) & 5) continue; if (!l.place('grating', q.x, d.y, q.z, q.yaw, { room: room.id, floor: room.floor, solid: true, stretch: (q.long + 0.7) / 3.7 })) break; done.push(q); bank(-1, 2); bank(1, 2) } return true
}
