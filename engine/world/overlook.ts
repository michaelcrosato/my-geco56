// Where the eye stands above a board: as near as it can be with everything in sight that counts, and with nothing of it under the display. Only numbers: metres to the right (x) and into the picture (z);
// places in the picture run from -1 to 1, to the right and up, so the t of a box is its lower edge and b its upper one.
import type { Box } from '../ui/room'

/** Something that has to be seen: its place, how wide and how tall it is, and how much it counts (a plot 1). */
export interface Sight { x: number; z: number; r: number; tall: number; counts?: number }
/** The picture: how steeply it looks down, half its height at a distance of one metre, width by height, and the shares of its upper and lower half that may be used. */
export interface Picture { pitch: number; half: number; aspect: number; top: number; low: number }
export interface Stand { /** Metres from the eye to what it looks at. */ dist: number; /** Where that is. */ x: number; z: number }

/** A place in the picture: -1 to 1 across and up. */
const place = (P: Picture, s: Stand, x: number, z: number, y: number): [number, number] => { const S = Math.sin(P.pitch), C = Math.cos(P.pitch), f = z - s.z, deep = Math.max(0.1, s.dist + f * C - y * S); return [(x - s.x) / deep / P.half / P.aspect, (f * S + y * C) / deep / P.half] }
/** The nearest stand from which all of them are in the picture. */
export function fit(P: Picture, all: readonly Sight[]): Stand {
  const l = all.flatMap((q) => [[q.x - q.r, q.z + q.r * 0.6, q.tall], [q.x + q.r, q.z + q.r * 0.6, q.tall], [q.x, q.z - q.r, 0]]), xs = l.map((q) => q[0]), x = (Math.max(...xs) + Math.min(...xs)) / 2, deep = Math.max(...l.map((q) => Math.abs(q[1]))) + 4
  const see = (s: Stand) => { let hi = -9, lo = 9, side = 0; for (const [a, z, y] of l) { const [u, v] = place(P, s, a, z, y); hi = Math.max(hi, v); lo = Math.min(lo, v); side = Math.max(side, Math.abs(u)) } return { hi, lo, side } }
  let s: Stand = { dist: 60, x, z: 0 }, near = 4, far = 160; for (let i = 0; i < 30; i++) { const dist = (near + far) / 2; let a = -deep, b = deep; for (let j = 0; j < 24; j++) { s = { dist, x, z: (a + b) / 2 }; const v = see(s); v.hi / P.top > -v.lo / P.low ? a = s.z : b = s.z } const v = see(s); v.hi > P.top || -v.lo > P.low || v.side > 0.97 ? near = dist : far = dist } return s
}
/** How much of what counts lies under boxes of the display or outside the picture. */
export function hidden(P: Picture, s: Stand, all: readonly Sight[], boxes: readonly Box[]): number {
  let sum = 0; for (const q of all) {
    const [u, low] = place(P, s, q.x, q.z - q.r, 0), [, high] = place(P, s, q.x, q.z + q.r * 0.6, q.tall), [side] = place(P, s, q.x + q.r, q.z, 0), w = Math.abs(side - u), area = Math.max(1e-4, w * 2 * (high - low)); let lost = 0
    for (const b of boxes) lost += Math.max(0, Math.min(u + w, b.r) - Math.max(u - w, b.l)) * Math.max(0, Math.min(high, b.b) - Math.max(low, b.t)); lost += Math.max(0, u + w - 1, -1 - u + w) * (high - low) + Math.max(0, high - 1, -1 - low) * w * 2
    if (lost > 0) sum += (q.counts ?? 1) * (0.35 + 0.65 * Math.min(1, lost / area))
  } return sum
}
/** The same stand moved aside and back, as little as will do, until nothing of what counts lies under the display. A plot that is covered is worth a quarter more distance. */
export function clearOf(P: Picture, from: Stand, all: readonly Sight[], boxes: readonly Box[], most = 1.45): Stand {
  let best = from, least = hidden(P, from, all, boxes); if (least <= 0) return from
  for (let k = 1; k <= most + 1e-6; k += 0.03) {
    const price = (k - 1) * 4; if (price >= least) break; const dist = from.dist * k, w = dist * P.half * P.aspect * 0.42, h = dist * P.half * 0.5
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const s = { dist, x: from.x + i / 7 * w, z: from.z + j / 7 * h }, aside = (Math.abs(i) + Math.abs(j)) * 0.004; if (price + aside >= least) continue; const v = price + aside + hidden(P, s, all, boxes); if (v < least) { least = v; best = s } }
  } return best
}
