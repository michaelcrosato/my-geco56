// Houses with timber in their walls, in the garden and up in the town. Their rooms are real; the roof over them thins out as soon as somebody
// comes in, for whoever looks from above has to see where he goes, and is there again when he leaves.
import { damp, type Entity } from 'geco'
import { beyond, type Plot } from './land'
import type { V3 } from './mason'
import type { Yard } from './yard'

/** Metres that their walls are high. */ export const HIGH = 2.6
const ACROSS = Math.PI / 2, AIR = { air: true } as const

/** A wall along x or z between two places, with holes for doors: where along it, how wide, how high. */
export function wall(y: Yard, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], holes: readonly (readonly [at: number, wide: number, high?: number])[] = [], high = HIGH) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), a = along ? Math.min(x0, x1) : Math.min(z0, z1), b = along ? Math.max(x0, x1) : Math.max(z0, z1)
  const put = (mat: 'plaster' | 'rubble' | 'stone', from: number, to: number, low: number, top: number, thick: number) => { if (to - from > 0.02) y.block(mat, along ? [(from + to) / 2, (low + top) / 2, z0] : [x0, (low + top) / 2, (from + to) / 2], along ? [to - from, top - low, thick] : [thick, top - low, to - from]) }
  let at = a; for (const [p, w, h = 2.2] of [...holes].sort((p, q) => p[0] - q[0])) { put('plaster', at, p - w / 2, 0, high, 0.26); put('rubble', at, p - w / 2, 0, 0.36, 0.34); put('plaster', p - w / 2, p + w / 2, h, high, 0.26); at = p + w / 2 } put('plaster', at, b, 0, high, 0.26); put('rubble', at, b, 0, 0.36, 0.34); put('stone', a - 0.1, b + 0.1, high, high + 0.1, 0.42)
}
/** A beam on a wall that looks along +z, from one place on it to another. */
const beam = (y: Yard, x0: number, y0: number, x1: number, y1: number, wide = 0.16, z = 0.02) => { y.block('oak', [(x0 + x1) / 2, (y0 + y1) / 2, z], [0.09, wide, Math.hypot(x1 - x0, y1 - y0) + wide], { ...AIR, turn: ACROSS, tip: -Math.atan2(y1 - y0, x1 - x0) }) }
/** A window with shutters on such a wall, by its middle. */
export function casement(y: Yard, [x, up, z]: V3, w = 0.84, h = 0.92, shutters = false) {
  y.block('glass', [x, up, z], [w, h, 0.05], AIR).block('oak', [x, up - h / 2 - 0.05, z + 0.06], [w + 0.24, 0.09, 0.22], AIR).block('trim', [x, up + h / 2 + 0.03, z + 0.02], [w + 0.14, 0.08, 0.1], AIR).block('trim', [x, up, z + 0.025], [0.05, h, 0.05], AIR).block('trim', [x, up + 0.1, z + 0.025], [w, 0.045, 0.05], AIR)
  for (const s of [-1, 1]) { y.block('trim', [x + s * w / 2, up, z + 0.02], [0.08, h + 0.08, 0.1], AIR); if (shutters) y.block('leaf', [x + s * (w / 2 + 0.27), up, z + 0.03], [0.44, h, 0.06], AIR) }
}
/** The timber of a wall that looks along +z, by the middle of its foot. A letter for each field from left to right, as one sees it: w window, / and \ and x braces, d the place of a door, . nothing. */
export function timber(y: Yard, w: number, fields: string, low = 0.36, high = HIGH) {
  const n = fields.length, at = (i: number) => (i / n - 0.5) * w; beam(y, -w / 2, high - 0.09, w / 2, high - 0.09); for (let i = 0; i <= n; i++) beam(y, at(i), low, at(i), high - 0.1)
  ;[...fields].forEach((c, i) => {
    const l = at(i), r = at(i + 1); if (c !== 'd') beam(y, l, low + 0.04, r, low + 0.04); if (c === '/' || c === 'x') beam(y, l, low, r, high - 0.1, 0.13, 0.012); if (c === '\\' || c === 'x') beam(y, l, high - 0.1, r, low, 0.13, 0.015); if (c === 'w') casement(y, [(l + r) / 2, 1.5, 0.02], Math.min(0.84, w / n - 0.36), 0.92, w / n > 1.75)
  })
}
/** A roof whose ridge runs along z, over a house by its middle, so wide and so deep; rise: metres from its walls to the ridge. porch: the side, 1 or -1 along x, on which its eaves go on as a flat roof on posts; from there one gets up. */
export function roof(y: Yard, [w, d]: readonly [number, number], rise: number, o: { porch?: 1 | -1; over?: number; chimney?: V3 } = {}) {
  const over = o.over ?? 0.55, tip = Math.atan2(rise, w / 2), far = w / 2 + over, long = far / Math.cos(tip), deep = d + 2 * over, slope = (x: number) => HIGH + 0.1 + rise * (1 - 2 * Math.abs(x) / w)
  for (const s of [-1, 1] as const) {
    y.block('tiles', [s * (far / 2 + 0.05), slope(far / 2) + 0.09, 0], [deep, 0.14, long + 0.06], { turn: s * ACROSS, tip }); for (const e of [-1, 1]) y.block('oak', [s * far / 2, slope(far / 2) - 0.05, e * (deep / 2 - 0.03)], [0.09, 0.24, long], { ...AIR, turn: s * ACROSS, tip })
    if (o.porch !== s) { y.block('oak', [s * (far + 0.02), slope(far) + 0.03, 0], [0.08, 0.16, deep], AIR); continue }
    // Hands need an edge that is flat behind it.
    const up = slope(far) + 0.02; y.block('oak', [s * (far + 0.42), up, 0], [1, 0.12, deep]).block('hands', [s * (far + 0.94), up + 0.01, 0], [0.16, 0.18, deep + 0.04], { round: 0.03 }); for (const k of [-0.48, -0.27, 0.27, 0.48]) y.block('oak', [s * (far + 0.8), up / 2, k * deep], [0.14, up, 0.14]).block('oak', [s * (far + 0.8), up - 0.32, k * deep + 0.24 * (k > 0 ? -1 : 1)], [0.1, 0.1, 0.7], { ...AIR, tip: k > 0 ? 0.8 : -0.8 })
  }
  y.block('tiles', [0, slope(0) + 0.14, 0], [0.3, 0.12, deep + 0.04], AIR); if (o.chimney) { const [x, up, z] = o.chimney; y.block('stone', [x, up - 0.9, z], [0.9, 2.6, 0.9]).block('trim', [x, up + 0.42, z], [1.1, 0.14, 1.1]).block('dark', [x, up + 0.5, z], [0.6, 0.04, 0.6], AIR) }
  for (const e of [0, 1]) {
    const f = y.turned([0, HIGH + 0.1, e ? -d / 2 : d / 2], e * Math.PI), h = rise - 0.16; f.prism('plaster', [[-w / 2, 0], [w / 2, 0], [0, rise]], 0.24, [0, 0, -0.02]); const g = f.turned([0, 0, 0.1], 0), k = w / 2
    beam(g, -k, 0.08, k, 0.08); beam(g, 0, 0, 0, h); if (w > 7) { beam(g, -k / 2, h / 2, k / 2, h / 2); for (const s of [-1, 1]) { beam(g, s * k / 2, 0, s * k / 2, h / 2); beam(g, s * k / 2, 0.1, s * 0.1, h / 2 - 0.1, 0.13, 0.012); casement(g, [s * k / 4, h * 0.27 + 0.12, 0.05], 0.66, 0.72) } } else for (const s of [-1, 1]) beam(g, s * k / 2, 0, 0, h * 0.62, 0.13, 0.012)
  }
}
/** What build() makes over a room is gone while somebody who plays is in it: so wide and so deep, round where y stands. */
export function lid(y: Yard, w: number, d: number, build: () => void) {
  const { g } = y, look = y.over(build), room: Plot = [0, 0, w, d]
  g.frame((dt) => {
    const on = g.players.some((p) => { const e = p.camera.target as Partial<Entity> | undefined; if (!e?.pos) return false; const [x, up, z] = y.from(e.pos); return up > -1 && up < HIGH - 0.3 && beyond(room, x, z) < 0 }), k = damp(look.there, +!on, on ? 9 : 5, dt); look.there = k < 0.02 && on ? 0 : k > 0.985 && !on ? 1 : k
  })
}
/** Somebody who is there while anybody is near enough to see him, and costs nothing else. */
export function lives(y: Yard, at: V3, make: () => Entity, far = 30) {
  const { g } = y, [x, , z] = y.to(...at); let e: Entity | undefined; void g.prepare(make)
  g.update(() => { const d = Math.min(...g.players.map((p) => p.entity ? Math.hypot(p.entity.pos.x - x, p.entity.pos.z - z) : Infinity)); if (!e && d < far) e = make(); else if (e && d > far + 8) { e.remove(); e = undefined } })
}
