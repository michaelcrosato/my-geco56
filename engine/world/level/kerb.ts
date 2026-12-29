// A kerb of stone along the edges of a basin or a channel: it follows the plan, round the bends of a channel too, and ends where that meets a wall.
import { FLOOR, POOL } from './lattice'
import type { Sheet } from './mesh'
import type { Shell } from './shell'
import type { Surf } from './surface'
import { face, type Vert } from './vault'

type P = [x: number, z: number]
/** Metres away from the water and up from the floor, from its face over the water to its back. */
const PROFILE: P[] = [[-0.03, -0.16], [-0.03, 0.03], [-0.012, 0.046], [0.2, 0.046], [0.216, 0.03], [0.216, -0.01]]

/** Lines along which the floor of a storey ends at water, that on the left of whoever follows them. */
function edges(shell: Shell, f: number): P[][] {
  const { N, M, kind, xs, zs } = shell.lattices[f], next = new Map<string, P[]>(), ends = new Set<string>(), key = ([x, z]: P) => `${x.toFixed(2)},${z.toFixed(2)}`, add = (a: P, b: P) => { if (key(a) === key(b)) return; const l = next.get(key(a)); l ? l.push(b) : next.set(key(a), [b]); starts.set(key(a), a); ends.add(key(b)) }, starts = new Map<string, P>()
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = j * N + i; if (kind[k] !== POOL) continue; const a: P = [xs[i], zs[j]], b: P = [xs[i + 1], zs[j]], c: P = [xs[i + 1], zs[j + 1]], d: P = [xs[i], zs[j + 1]]
    if (kind[k - N] === FLOOR) add(a, b); if (kind[k + 1] === FLOOR) add(b, c); if (kind[k + N] === FLOOR) add(c, d); if (kind[k - 1] === FLOOR) add(d, a)
  }
  const out: P[][] = [], take = (from: string) => { const l = [starts.get(from)!]; for (let q = from, to; (to = next.get(q)?.shift()); q = key(to)) l.push(to); if (l.length > 1) out.push(l) }
  for (const k of next.keys()) if (!ends.has(k)) take(k); for (const k of next.keys()) while (next.get(k)!.length) take(k); return out
}
export function addKerbs(shell: Shell, f: number, y: number, s: Surf) {
  const { N, xs, zs, room } = shell.lattices[f], gap = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]), roomAt = (x: number, z: number) => room[(zs.findIndex((v) => v > z) - 1) * N + xs.findIndex((v) => v > x) - 1], sheets = new Map<number, Sheet>()
  const bends = shell.rounds.filter((r) => r.cell.floor === f).flatMap((r) => [r.r0, r.r1].map((rad) => { const at = (c: number, d: number): P => [r.x + (r.a[0] * c + r.b[0] * d) * rad, r.z + (r.a[1] * c + r.b[1] * d) * rad]; return { corner: at(1, 1), arc: Array.from({ length: 13 }, (_, i) => at(Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24))) } }))
  for (const line of edges(shell, f)) {
    const loop = gap(line[0], line.at(-1)!) < 0.01, all = loop ? line.slice(1) : line, on = (a: P, b: P, c: P) => Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 1e-4
    // Only corners count, and those of a bend are an arc.
    const pts = all.filter((p, i) => !loop && (!i || i === all.length - 1) || !on(all.at(i - 1)!, p, all[(i + 1) % all.length])).flatMap((p, i, l): P[] => { const arc = bends.find((b) => gap(b.corner, p) < 0.02)?.arc, q = l[i - 1] ?? l.at(-1)!; return !arc ? [p] : gap(arc[0], q) > gap(arc.at(-1)!, q) ? [...arc].reverse() : arc }); if (pts.length < 2) continue
    const n = pts.length, way = (i: number): P => { const a = pts[(i + n) % n], b = pts[(i + 1 + n) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l] /* away from the water */ }
    const mitre = pts.map((_, i): P => { const a = i || loop ? way(i - 1) : way(0), b = i < n - 1 || loop ? way(i) : way(n - 2), k = 1 + a[0] * b[0] + a[1] * b[1]; return k < 0.2 ? b : [(a[0] + b[0]) / k, (a[1] + b[1]) / k] }); let u = 0
    for (let i = 0; i < (loop ? n : n - 1); i++) {
      const j = (i + 1) % n, long = gap(pts[i], pts[j]), [nx, nz] = way(i), id = roomAt((pts[i][0] + pts[j][0]) / 2 - nx * 0.05, (pts[i][1] + pts[j][1]) / 2 - nz * 0.05), sheet = sheets.get(id) ?? shell.stills.sheet(s, id, false, false, 60); sheets.set(id, sheet); if (long < 1e-3) continue; let v = 0
      for (let k = 0; k + 1 < PROFILE.length; k++) { const [a, b] = [PROFILE[k], PROFILE[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), out = -(b[1] - a[1]) / l, up = (b[0] - a[0]) / l, at = (e: number, [o, h]: P, du: number, dv: number): Vert => ({ p: [pts[e][0] + mitre[e][0] * o, y + h, pts[e][1] + mitre[e][1] * o], n: [nx * out, up, nz * out], u: u + du, v: v + dv }); face(sheet, [at(i, a, 0, 0), at(j, a, long, 0), at(j, b, long, l), at(i, b, 0, l)]); v += l }
      u += long
    }
  }
}
