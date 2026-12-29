// How a house stands in the landscape of g.world: what grows at the foot of its walls, and the trodden way that leads to its door.
import type { Rng } from '../../../core/math'
import type { PlantRule, Taken } from '../../plants'
import type { Species } from '../../species'
import { landOf } from '../land'
import { place, type Front } from './fronts'
import type { Outside } from './house'

type XZ = { x: number; z: number }
/** What of a land is asked here. */
interface Grounds { height(x: number, z: number): number; slope(x: number, z: number): number; level: number | null; path(points: [number, number][], o: { width: number }): unknown; built(x: number, z: number): boolean; land: { trails: { pts: XZ[]; width: number }[] }; def: { plants: PlantRule[] }; plants: { look(name: string): Species | undefined; free(x: number, z: number, r: number, sites?: boolean, weeds?: boolean): boolean; put(name: string, x: number, z: number, rng: Rng, o: { scale?: number; solid?: boolean }): Taken } }

export function grounds(H: Outside) {
  const land = landOf(H.g) as unknown as Grounds | undefined; if (!land?.plants) return; way(H, land); if (H.hill) boulders(H, land); if (H.look.green > 0) bushes(H, land)
}
const dry = (L: Grounds, x: number, z: number) => L.level === null || L.height(x, z) > L.level + 0.25
/** From the door to the nearest trail, if there is one near, else only as far as feet have worn the grass down before it. Trails that ran through here before go round the house and meet before its door. */
function way(H: Outside, L: Grounds) {
  const { main, rng } = H; if (!main) return; const { r, s, w } = main, at = (d: number): XZ => { const [x, , z] = place(r, s, 0, d); return { x, z } }, from = at(1.4), out = at(4.6), good = (x: number, z: number) => dry(L, x, z) && L.slope(x, z) < 0.6, clear = (x: number, z: number) => !H.taken(x, z) && good(x, z); if (!clear(out.x, out.z)) return
  const pts: [number, number][] = [[from.x, from.z], [out.x, out.z]], cut = round(H, L, out, (x, z) => good(x, z) && !L.built(x, z)); if (!cut) {
    let to: XZ | undefined, best = 34; for (const t of L.land.trails) for (const p of t.pts) { const d = Math.hypot(p.x - out.x, p.z - out.z) * (1.3 - 0.3 * ((p.x - out.x) * r.nx + (p.z - out.z) * r.nz) / Math.max(1, Math.hypot(p.x - out.x, p.z - out.z))); if (d < best && clear(p.x, p.z)) { best = d; to = p } }
    if (to) {
      // It leaves the door straight on and bends towards the trail.
      const e = to, l = Math.hypot(e.x - out.x, e.z - out.z), n = Math.max(1, Math.round(l / 4)), bend = rng.range(-0.12, 0.12) * l, k = Math.min(l * 0.4, 6), line: [number, number][] = []; for (let i = 1; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t, q = Math.sin(Math.PI * t) * bend; line.push([a * out.x + b * (out.x + r.nx * k) + c * e.x - (e.z - out.z) / Math.max(l, 1) * q, a * out.z + b * (out.z + r.nz * k) + c * e.z + (e.x - out.x) / Math.max(l, 1) * q]) }
      if (line.every(([x, z]) => clear(x, z))) pts.push(...line)
    }
  }
  L.path(pts, { width: Math.max(1.5, w + 0.5) })
}
/** Leads the ends of trails that a house has cut along its walls to the place before its door. Gives back whether there were any. */
function round(H: Outside, L: Grounds, out: XZ, clear: (x: number, z: number) => boolean): boolean {
  const on = H.l.on; if (!on) return false; const a = on.w / 2 + 2.9, b = on.d / 2 + 2.9, all = 4 * (a + b), within = (p: XZ) => Math.abs(p.x - on.x) < a - 0.4 && Math.abs(p.z - on.z) < b - 0.4, ends: { p: XZ; width: number }[] = []
  for (const { pts, width } of L.land.trails) pts.forEach((p, i) => { if (i && within(p) !== within(pts[i - 1])) ends.push({ p: within(p) ? pts[i - 1] : p, width }) }); if (!ends.length) return false
  // Once round its walls, from the corner of least x and z along x.
  const lies = (q: number): XZ => { q = (q % all + all) % all; const [x, z] = q < 2 * a ? [q - a, -b] : q < 2 * a + 2 * b ? [a, q - 2 * a - b] : q < 4 * a + 2 * b ? [3 * a + 2 * b - q, b] : [-a, 4 * a + 3 * b - q]; return { x: on.x + x, z: on.z + z } }, clampTo = (v: number, m: number) => Math.max(-m, Math.min(m, v))
  const along = (p: XZ) => { const x = p.x - on.x, z = p.z - on.z; return Math.abs(x) / a > Math.abs(z) / b ? x > 0 ? 2 * a + b + clampTo(z, b) : 4 * a + 3 * b - clampTo(z, b) : z > 0 ? 3 * a + 2 * b - clampTo(x, a) : a + clampTo(x, a) }, goal = along(out), corners = [0, 2 * a, 2 * a + 2 * b, 4 * a + 2 * b]
  for (const { p, width } of ends) {
    const from = along(p), ways = [1, -1].map((d) => { const long = (((goal - from) * d) % all + all) % all, stops = corners.map((c) => (((c - from) * d) % all + all) % all).filter((c) => c > 0.5 && c < long - 0.5).sort((x, y) => x - y); return { long, line: [p, ...stops.map((c) => lies(from + c * d)), ...(long > 3 ? [lies(from + (long - 1.5) * d)] : []), out], d, from } }).sort((x, y) => x.long - y.long)
    const free = ways.find(({ long, d }) => { for (let q = 0; q < long; q += 1) { const c = lies(from + q * d); if (!clear(c.x, c.z)) return false } return true }); if (free) L.path(free.line.map((q): [number, number] => [q.x, q.z]), { width: Math.min(2.2, width * 0.8) })
  } return true
}
/** Rocks lie at the foot of a hill, most of them beside the way in. */
function boulders(H: Outside, L: Grounds) {
  const { rng, hill, main } = H, own = [...new Set(L.def.plants.flatMap((r) => r.what))].filter((n) => /^(rock|slab)/.test(n)), names = own.length ? own : ['rock', 'rock_flat', 'rock_big'], big = names.filter((n) => /big|tall/.test(n)), some = (l: string[]) => rng.pick(l.length ? l : names)
  const put = (r: Front, s: number, d: number, scale: number, list: string[]) => { const [x, , z] = place(r, s, 0, d), room = (L.plants.look(list[0])?.room ?? 1) * scale; if (H.taken(x, z) || !dry(L, x, z) || main && r === main.r && Math.abs(s - main.s) < main.w / 2 + 0.9 + room * 0.6) return; H.planted.push(L.plants.put(some(list), x, z, rng, { scale: Math.round(scale * 256) / 256 })) }
  if (main) for (const e of [-1, 1]) { put(main.r, main.s + e * (main.w / 2 + 2.1), hill!.out * 0.86, rng.range(0.55, 0.8), big); put(main.r, main.s + e * (main.w / 2 + 1.7), hill!.out * 1.1, rng.range(0.4, 0.6), names) }
  for (const r of H.fronts) if (!r.f && !r.step) for (let s = rng.range(0, 4); s < r.len; s += rng.range(3, 7)) if (rng.chance(H.look.kind === 'bunker' ? 0.25 : 0.7)) put(r, s, hill!.out * rng.range(0.6, 1.05), rng.range(0.35, 0.95), names)
}
/** The undergrowth of the land comes up to the walls: thicker at corners, low under windows, none before doors. */
function bushes(H: Outside, L: Grounds) {
  const { rng, look: { green }, l } = H, names = [...new Set(L.def.plants.flatMap((r) => r.what))].filter((n) => { const s = /^(bush|fern|agave|heather|aloe|monstera|bird_flower|banana|hazel|real_(fern|shrub|bush))/.test(n) ? L.plants.look(n) : undefined; return !!s && !s.solid && !s.hull }); if (!names.length) return
  const low = names.filter((n) => !/^bush/.test(n)), high = names.filter((n) => /^bush/.test(n)), some = (list: string[]) => rng.pick(list.length ? list : names), doors = H.fronts.filter((r) => !r.f).flatMap((r) => r.holes.filter((h) => h.cell && h.cell.kind !== 'window').map((h) => ({ r, s: (h.s0 + h.s1) / 2, w: (h.s1 - h.s0) / 2 })))
  const near = (x: number, z: number, d: number) => doors.some(({ r, s, w }) => { const [a, , b] = place(r, s, 0, 1.2); return Math.hypot(x - a, z - b) < w + d + (r === H.main?.r ? 1 : 0.3) })
  const plant = (r: Front, s: number, d: number, scale: number, list: string[]) => {
    const [x, , z] = place(r, s, 0, d + (H.look.kind === 'temple' ? 3.3 : H.hill ? H.hill.out * rng.range(0.7, 1) : 0)), name = some(list), room = (L.plants.look(name)?.room ?? 0.6) * scale; if (near(x, z, room) || H.taken(x, z) || !dry(L, x, z) || Math.abs(L.height(x, z) - l.origin.y) > 1.2 || !L.plants.free(x, z, room * 0.55, false, true)) return; const t = L.plants.put(name, x, z, rng, { scale: Math.round(scale * 256) / 256, solid: false }); t.wild = true; H.planted.push(t)
  }
  for (const r of H.fronts) {
    if (r.f || r.step || r.len < 1.6) continue
    for (const [e, s] of [[r.left, 0.55], [r.right, r.len - 0.55]] as const) if (e === 'out' && rng.chance(green * 0.8)) plant(r, s, rng.range(0.6, 0.85), rng.range(0.6, 0.95), high)
    const n = Math.floor((r.len - 1.6) / 1.5); for (let i = 0; i < n; i++) { const s = 0.8 + (r.len - 1.6) * (i + rng.range(0.25, 0.75)) / n; if (!rng.chance(green * 0.62)) continue; const window = r.holes.some((h) => h.y0 > r.y + 0.3 && s > h.s0 - 0.5 && s < h.s1 + 0.5); plant(r, s, rng.range(0.55, 0.95), window ? rng.range(0.38, 0.52) : rng.range(0.5, 0.9), window || rng.chance(0.35) ? low : high) }
  }
}
