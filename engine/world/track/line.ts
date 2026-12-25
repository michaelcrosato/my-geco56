// The line of a road: from a few points, or none at all, to an even, smooth, drivable curve with heights and banking.
import { clamp, lerp, noise2, Rng, smooth, TAU } from '../../core/math'

export interface XYZ { x: number; y: number; z: number }
/** Even samples of a road: places, flat direction, signed bend (1 / radius, right is above 0), banking and half width. */
export interface Line { n: number; closed: boolean; step: number; length: number; x: Float64Array; y: Float64Array; z: Float64Array; dx: Float64Array; dz: Float64Array; bend: Float64Array; bank: Float64Array; half: Float64Array; /** Rise per metre. */ rise: Float64Array }

/** Curve through points that never loops or overshoots between them (centripetal Catmull-Rom), as many small steps. */
export function curve(p: XYZ[], closed: boolean): XYZ[] {
  const n = p.length, out: XYZ[] = [], at = (i: number): XYZ => closed ? p[(i + n) % n] : i < 0 ? { x: 2 * p[0].x - p[1].x, y: 2 * p[0].y - p[1].y, z: 2 * p[0].z - p[1].z } : i >= n ? { x: 2 * p[n - 1].x - p[n - 2].x, y: 2 * p[n - 1].y - p[n - 2].y, z: 2 * p[n - 1].z - p[n - 2].z } : p[i]
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = (u: XYZ, v: XYZ) => Math.max(1e-3, Math.sqrt(Math.hypot(v.x - u.x, v.z - u.z))), t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d), steps = Math.max(4, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 1.5))
    for (let s = 0; s < steps; s++) {
      const t = lerp(t1, t2, s / steps), mix = (f: 'x' | 'y' | 'z') => { const A1 = (a[f] * (t1 - t) + b[f] * t) / t1, A2 = (b[f] * (t2 - t) + c[f] * (t - t1)) / (t2 - t1), A3 = (c[f] * (t3 - t) + d[f] * (t - t2)) / (t3 - t2), B1 = (A1 * (t2 - t) + A2 * t) / t2, B2 = (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1); return (B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1) }
      out.push({ x: mix('x'), y: mix('y'), z: mix('z') })
    }
  }
  if (!closed) out.push({ ...p[n - 1] }); return out
}
/** The same curve at even distances. */
export function even(p: XYZ[], closed: boolean, step: number): XYZ[] {
  const q = closed ? [...p, p[0]] : p, run = [0]; for (let i = 1; i < q.length; i++) run.push(run[i - 1] + Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y, q[i].z - q[i - 1].z))
  const L = run[run.length - 1], n = Math.max(8, Math.round(L / step)), out: XYZ[] = []; let k = 0
  for (let i = 0; i < (closed ? n : n + 1); i++) { const s = i / n * L; while (k < q.length - 2 && run[k + 1] < s) k++; const f = clamp((s - run[k]) / Math.max(1e-9, run[k + 1] - run[k])); out.push({ x: lerp(q[k].x, q[k + 1].x, f), y: lerp(q[k].y, q[k + 1].y, f), z: lerp(q[k].z, q[k + 1].z, f) }) }
  return out
}
export const blur = (a: Float64Array | number[], closed: boolean, rounds: number) => { const n = a.length; for (let r = 0; r < rounds; r++) { const c = a.slice(); for (let i = 0; i < n; i++) { const l = closed ? c[(i + n - 1) % n] : c[Math.max(0, i - 1)], q = closed ? c[(i + 1) % n] : c[Math.min(n - 1, i + 1)]; a[i] = (l + 2 * c[i] + q) / 4 } } return a }

export interface LineSetup {
  points: { x: number; y?: number; z: number }[]; closed: boolean; width: number; banking: number
  /** Ground under the road, when there is some. */ ground?: (x: number, z: number) => number
  /** Height rise and fall without a ground, 0..2. */ hills: number; seed: number | string
  /** Metres a road must pass above another. */ clear: number
  /** Takes some of the width away where it bends. */ slim?: boolean
}
export interface LineReport { line: Line; /** Samples where the road runs over itself. */ over: [number, number][]; /** Places where two stretches lie on top of each other side by side. */ clash?: XYZ; /** The points were moved apart in corners this tight. */ tight: number }
export function makeLine(o: LineSetup): LineReport {
  const { closed } = o, half = o.width / 2, given = o.points.some((p) => p.y !== undefined); let p = curve(o.points.map((q) => ({ x: q.x, y: q.y ?? 0, z: q.z })), closed); p = even(p, closed, 2)
  // Open out corners that are too tight for the width: pull each point towards the middle of its neighbours until they fit.
  const least = half * 1.25 + 1.5; let tight = 0
  for (let round = 0; round < 260; round++) {
    const n = p.length; let worst = Infinity; const moved = p.map((q) => ({ ...q }))
    for (let i = 0; i < n; i++) {
      if (!closed && (i < 3 || i > n - 4)) continue; const a = p[(i + n - 3) % n], b = p[i], c = p[(i + 3) % n], ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z, cross = ux * vz - uz * vx, lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), lw = Math.hypot(c.x - a.x, c.z - a.z), dot = ux * vx + uz * vz
      const r = Math.abs(cross) < 1e-9 && dot > 0 ? Infinity : lu * lv * lw / (2 * Math.abs(cross) + 1e-9); if (r < worst) worst = r
      if (r < least || dot < 0) for (let k = -4; k <= 4; k++) { if (!closed && (i + k < 1 || i + k > n - 2)) continue; const j = (i + k + n) % n, l = p[(j + n - 1) % n], m = p[(j + 1) % n], w = 0.5 * (1 - Math.abs(k) / 5); moved[j].x += ((l.x + m.x) / 2 - moved[j].x) * w; moved[j].z += ((l.z + m.z) / 2 - moved[j].z) * w }
    }
    if (worst >= least) break; tight++; p = moved; if (round % 6 === 5) p = even(p, closed, 2)
  }
  // Even out how it bends: soften the line, then put back what softening took off the corners.
  for (const k of [0.5, 0.5, -0.52, 0.5, -0.52, 0.5, -0.52, 0.5, -0.52, 0.5, -0.52, 0.5]) { const c = p.map((q) => ({ ...q })), n = p.length; for (let i = closed ? 0 : 2; i < (closed ? n : n - 2); i++) { const a = c[(i + n - 2) % n], b = c[(i + n - 1) % n], d = c[(i + 1) % n], e = c[(i + 2) % n]; p[i].x += k * ((a.x + b.x + d.x + e.x) / 4 - c[i].x); p[i].z += k * ((a.z + b.z + d.z + e.z) / 4 - c[i].z) } }
  p = even(p, closed, 2); const n = p.length, L = (() => { let s = 0; for (let i = 0; i < (closed ? n : n - 1); i++) { const q = p[(i + 1) % n]; s += Math.hypot(q.x - p[i].x, q.z - p[i].z) } return s })(), wrap = (i: number) => (i % n + n) % n
  // Heights: as given, or following the ground, or gentle hills of their own.
  const y = new Float64Array(n)
  if (given) for (let i = 0; i < n; i++) y[i] = p[i].y
  else if (o.ground) { for (let i = 0; i < n; i++) { const q = p[wrap(i + 1)], d = Math.hypot(q.x - p[i].x, q.z - p[i].z) || 1, rx = -(q.z - p[i].z) / d, rz = (q.x - p[i].x) / d; y[i] = (o.ground(p[i].x, p[i].z) * 2 + o.ground(p[i].x + rx * half, p[i].z + rz * half) + o.ground(p[i].x - rx * half, p[i].z - rz * half)) / 4 } blur(y, closed, 60) }
  else if (o.hills > 0) { const rng = new Rng(`hills/${o.seed}`), a = rng.range(0, 90), b = rng.range(0, 90); let lo = Infinity; for (let i = 0; i < n; i++) { const t = i / n * TAU, f = closed ? noise2(a + Math.cos(t) * 1.7, b + Math.sin(t) * 1.7) * 0.75 + noise2(b + Math.cos(t) * 4, a + Math.sin(t) * 4) * 0.35 : noise2(a + i * 0.02, b); y[i] = f * 7 * o.hills; lo = Math.min(lo, y[i]) } for (let i = 0; i < n; i++) y[i] -= lo; if (closed) { const flat = (i: number) => 1 - smooth(14, 50, Math.min(i, n - i) * 2), y0 = y[0]; for (let i = 0; i < n; i++) y[i] = lerp(y[i], y0, flat(i)) } }
  blur(y, closed, 6); const steep = 0.16 * L / n; for (let r = 0; r < 400; r++) { let bad = false; for (let i = 0; i < (closed ? n : n - 1); i++) { const j = wrap(i + 1), d = y[j] - y[i]; if (Math.abs(d) > steep * 1.02) { const e = (Math.abs(d) - steep) * 0.5 * Math.sign(d); y[i] += e; y[j] -= e; bad = true } } if (!bad) break }
  // Where it crosses itself, the later stretch climbs over the earlier one.
  const over: [number, number][] = [], far = Math.ceil(o.width * 2.5 / 2); let clash: XYZ | undefined
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = i + far; j < (closed ? n : n - 1); j++) {
    if (closed && n - j + i < far) continue; const a = p[i], b = p[wrap(i + 1)], c = p[j], d = p[wrap(j + 1)]; if (Math.abs(a.x - c.x) > 12 + o.width || Math.abs(a.z - c.z) > 12 + o.width) continue
    const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, q = rx * sz - rz * sx; if (Math.abs(q) < 1e-9) continue; const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / q, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / q; if (t >= 0 && t < 1 && u >= 0 && u < 1) over.push([i, j])
  }
  for (const [i, j] of over) { const up = y[j] >= y[i] ? j : i, low = up === j ? i : j, need = o.clear - (y[up] - y[low]); if (need <= 0) continue; const flat = Math.ceil((half + 5) / 2), reach = flat + Math.ceil(Math.max(24, need * 10) / 2); for (let k = -reach; k <= reach; k++) { if (!closed && (up + k < 0 || up + k >= n)) continue; const w = 1 - smooth(flat, reach, Math.abs(k)); y[wrap(up + k)] += need * w } }
  for (let i = 0; i < n && !clash; i += 2) for (let j = i + far; j < n; j += 2) { if (closed && n - j + i < far) continue; if (Math.hypot(p[i].x - p[j].x, p[i].z - p[j].z) < o.width * 0.9 && Math.abs(y[i] - y[j]) < o.clear * 0.7 && !over.some(([a, b]) => (Math.abs(a - i) < far * 2 && Math.abs(b - j) < far * 2) || (Math.abs(a - j) < far * 2 && Math.abs(b - i) < far * 2))) { clash = { x: Math.round(p[i].x), y: 0, z: Math.round(p[i].z) }; break } }
  // Direction, bend, banking.
  const l: Line = { n, closed, step: L / (closed ? n : n - 1), length: L, x: new Float64Array(n), y, z: new Float64Array(n), dx: new Float64Array(n), dz: new Float64Array(n), bend: new Float64Array(n), bank: new Float64Array(n), half: new Float64Array(n).fill(half), rise: new Float64Array(n) }
  for (let i = 0; i < n; i++) { l.x[i] = p[i].x; l.z[i] = p[i].z }
  for (let i = 0; i < n; i++) { const a = closed ? wrap(i - 1) : Math.max(0, i - 1), b = closed ? wrap(i + 1) : Math.min(n - 1, i + 1), dx = l.x[b] - l.x[a], dz = l.z[b] - l.z[a], d = Math.hypot(dx, dz) || 1; l.dx[i] = dx / d; l.dz[i] = dz / d; l.rise[i] = (y[b] - y[a]) / d }
  for (let i = 0; i < n; i++) { const a = closed ? wrap(i - 1) : Math.max(0, i - 1), b = closed ? wrap(i + 1) : Math.min(n - 1, i + 1), turn = Math.atan2(l.dx[a] * l.dz[b] - l.dz[a] * l.dx[b], l.dx[a] * l.dx[b] + l.dz[a] * l.dz[b]); l.bend[i] = turn / (2 * l.step) }
  blur(l.bend, closed, 3); for (let i = 0; i < n; i++) l.bank[i] = clamp(l.bend[i] * 3.4 * o.banking, -0.4, 0.4); blur(l.bank, closed, 10)
  // A wide road closes in where it bends, so that a corner is a place to be in front of; the straights and the start keep their room.
  if (o.slim && half > 5) { const least = Math.max(4.6, half * 0.7); for (let i = 0; i < n; i++) { let b = 0; for (let k = -4; k <= 4; k++) b = Math.max(b, Math.abs(l.bend[closed ? wrap(i + k) : clamp(i + k, 0, n - 1)])); const d = Math.min(i, closed ? n - i : 1e9) * l.step; l.half[i] = lerp(half, least, smooth(1 / 90, 1 / 34, b) * smooth(30, 60, d)) } blur(l.half, closed, 40) }
  return { line: l, over, clash, tight }
}

export interface GenerateOptions {
  /** Metres around. Default 1100, a lap of 40 seconds in a kart. */
  length?: number
  /** Corners, 3 to 24. Default one every 85 m. */
  turns?: number
  /** Ups and downs, 0 to 2. Default 0.8. */
  hills?: number
  /** Lets it cross over itself on a bridge. */
  bridge?: boolean
}
type Corner = [turn: number, r: number]
/** Makes up a circuit the way people draw them: a row of real corners (hairpins, sweepers, chicanes) joined by straights whose lengths are solved so that the ring closes. The best of many tries wins. */
export function inventPoints(o: GenerateOptions, width: number, seed: number | string, fit: number): { x: number; z: number }[] {
  const rng = new Rng(`track/${seed}`), length = clamp(o.length ?? 1100, 220, 4000), turns = Math.round(clamp(o.turns ?? length / 85, 3, 24)), tight = width * 0.75 + 4, gap = width * 1.9 + 7, D = Math.PI / 180; let best: { x: number; z: number }[] = [], score = -Infinity
  for (let go = 0; go < 900 && !(go > 260 && score > 60); go++) {
    const hand = rng.chance(0.5) ? 1 : -1, list: Corner[] = []
    while (list.length < turns) {
      const k = rng.next(), flip = rng.chance(0.3) ? -1 : 1, left = turns - list.length
      if (k < 0.2) list.push([rng.range(140, 185) * (rng.chance(0.2) ? -1 : 1), tight * rng.range(1, 1.35)]); else if (k < 0.5) list.push([rng.range(70, 115) * flip, tight * rng.range(1.2, 2.2)]); else if (k < 0.72) list.push([rng.range(35, 80) * flip, tight * rng.range(2.4, 4.6)])
      else if (k < 0.9 && left > 1) { const a = rng.range(38, 66), r = tight * rng.range(1.2, 1.8); list.push([a * flip, r], [-a * flip * rng.range(0.85, 1.15), r]) } else list.push([rng.range(20, 34) * flip, tight * 3.2])
    }
    // All the bends together must turn once around, or cancel out in a figure of eight with its one bridge.
    let plus = 0, minus = 0; if (o.bridge) { const half = rng.int(2, turns - 2); list.forEach((c, i) => { if (i < half === c[0] < 0 && Math.abs(c[0]) > 70) c[0] = -c[0] }) } for (const [t] of list) t > 0 ? plus += t : minus -= t; const want = (o.bridge ? 0 : 360) + minus; if (plus < 60 || (o.bridge && minus < 200)) continue; const k = want / plus; if (k > 1.6 || k < 0.55) continue; for (const c of list) if (c[0] > 0) c[0] *= k; if (list.some(([t]) => t > 215)) continue
    const n = list.length, ux: number[] = [], uz: number[] = []; let h = 0, cx = 0, cz = 0, arcs = 0
    for (const [t, r] of list) { ux.push(Math.sin(h)); uz.push(Math.cos(h)); const a = t * D, h1 = h + a, q = Math.sign(a) * r; cx += q * (Math.cos(h) - Math.cos(h1)); cz += q * (Math.sin(h1) - Math.sin(h)); h = h1; arcs += Math.abs(a) * r }
    const room = length - arcs; if (room < n * 6 + 30) continue; const least: number[] = list.map((c, i) => c[0] * list[(i + n - 1) % n][0] < 0 ? 5 : 9); least[0] = Math.min(80, room * 0.3) + 12
    const l: number[] = least.map((m) => m + rng.range(0, 1) ** 2 * 60); let sum = l.reduce((s, x) => s + x, 0); for (let i = 0; i < n; i++) l[i] = Math.max(least[i], l[i] * room / sum)
    let miss = 1e9; for (let r = 0; r < 26 && miss > 0.4; r++) {
      let ex = cx, ez = cz, a = 0, b = 0, d = 0; for (let i = 0; i < n; i++) { ex += l[i] * ux[i]; ez += l[i] * uz[i]; const w = l[i] > least[i] + 0.01 ? 1 : 0.25; a += w * ux[i] * ux[i]; b += w * ux[i] * uz[i]; d += w * uz[i] * uz[i] } miss = Math.hypot(ex, ez); const det = a * d - b * b; if (Math.abs(det) < 1e-4) break
      const px = (d * ex - b * ez) / det, pz = (a * ez - b * ex) / det; for (let i = 0; i < n; i++) l[i] = Math.max(least[i], l[i] - (l[i] > least[i] + 0.01 ? 1 : 0.25) * (px * ux[i] + pz * uz[i]))
    }
    if (miss > 3) continue; sum = l.reduce((s, x) => s + x, 0); const total = sum + arcs; if (total > length * 1.3 || total < length * 0.72) continue
    // Walk it.
    const p: { x: number; z: number }[] = []; let x = 0, z = 0; h = 0
    for (let i = 0; i < n; i++) { const m = Math.max(1, Math.round(l[i] / 11)); for (let j = 0; j < m; j++) { p.push({ x, z }); x += Math.sin(h) * l[i] / m; z += Math.cos(h) * l[i] / m } const a = list[i][0] * D, r = list[i][1], q = Math.max(2, Math.round(Math.abs(a) * r / 8)), t = a / q, c = 2 * r * Math.abs(Math.sin(t / 2)); for (let j = 0; j < q; j++) { p.push({ x, z }); h += t / 2; x += Math.sin(h) * c; z += Math.cos(h) * c; h += t / 2 } }
    const N = p.length; for (let i = 0; i < N; i++) { p[i].x -= x * i / N; p[i].z -= z * i / N } let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9; for (const q of p) { lx = Math.min(lx, q.x); hx = Math.max(hx, q.x); lz = Math.min(lz, q.z); hz = Math.max(hz, q.z) } const mx = (lx + hx) / 2, mz = (lz + hz) / 2; for (const q of p) { q.x = (q.x - mx) * hand; q.z -= mz }
    const wide = Math.max(hx - lx, hz - lz), slim = Math.min(hx - lx, hz - lz); if (wide / 2 > fit) continue
    let cross = 0, bad = 0, near = -1; const far = Math.ceil(gap * 1.7 / 9), most = o.bridge ? 13 : 1
    for (let i = 0; i < N && bad < most && cross < 2; i++) for (let j = i + 2; j < N; j++) {
      if (N - j + i < 2) continue; const a = p[i], c = p[j], dx = c.x - a.x, dz = c.z - a.z; if (dx * dx + dz * dz > 900) continue; const b = p[(i + 1) % N], e = p[(j + 1) % N], rx = b.x - a.x, rz = b.z - a.z, sx = e.x - c.x, sz = e.z - c.z, q = rx * sz - rz * sx
      if (Math.abs(q) > 1e-9) { const t = (dx * sz - dz * sx) / q, u = (dx * rz - dz * rx) / q; if (t >= 0 && t < 1 && u >= 0 && u < 1) { cross++; near = i; if (Math.abs(q) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)) < 0.6) bad++; continue } }
      if (Math.min(j - i, N - j + i) > far && dx * dx + dz * dz < gap * gap * (o.bridge ? 0.55 : 1)) bad++
    }
    if (!o.bridge && (cross || bad) || o.bridge && (cross !== 1 || bad > 12)) continue
    const both = Math.min(list.filter((c) => c[0] > 0).length, list.filter((c) => c[0] < 0).length), s = 40 + Math.min(both, 4) * 5 + slim / wide * 22 - Math.abs(total - length) / length * 50 + Math.min(l[0], 110) * 0.12 + (list.some((c) => Math.abs(c[0]) > 135) ? 6 : 0) + (list.some((c) => c[1] > tight * 2.6) ? 4 : 0); if (s <= score) continue
    // The start line lies two thirds down the first straight, away from a bridge.
    score = s; const m = Math.round(l[0] / 11), first = near >= 0 && near < m ? (near > m / 2 ? Math.round(m * 0.3) : Math.round(m * 0.85)) : Math.round(m * 0.62); best = p.map((_, i) => { const q = p[(first + i) % N]; return { x: Math.round(q.x * 100) / 100, z: Math.round(q.z * 100) / 100 } })
  }
  if (!best.length) return inventPoints({ ...o, turns: Math.max(3, turns - 2), bridge: false, length: length * 1.05 }, width, `${seed}+`, fit * 1.05)
  return best
}
/** How far right of the middle the quickest way round lies, at every sample: the smoothest curve that stays on the road. */
export function racingLine(l: Line, margin = 1.3): Float64Array {
  const n = l.n, o = new Float64Array(n), i2 = (i: number) => l.closed ? (i % n + n) % n : Math.max(0, Math.min(n - 1, i))
  for (const [s, rounds] of [[12, 60], [6, 60], [3, 60], [1, 40]] as const) for (let r = 0; r < rounds; r++) for (let q = 0; q < n; q++) {
    const i = r % 2 ? n - 1 - q : q, a = i2(i - s), b = i2(i + s), most = Math.max(0, l.half[i] - margin), rx = -l.dz[i], rz = l.dx[i]
    const mx = (l.x[a] - l.dz[a] * o[a] + l.x[b] - l.dz[b] * o[b]) / 2 - l.x[i], mz = (l.z[a] + l.dx[a] * o[a] + l.z[b] + l.dx[b] * o[b]) / 2 - l.z[i]; o[i] += (clamp(mx * rx + mz * rz, -most, most) - o[i]) * 0.7
  }
  return blur(o, l.closed, 4) as Float64Array
}
/** How hard the line o metres right of the middle bends, at every sample. */
export function lineBend(l: Line, o: Float64Array): Float64Array {
  const n = l.n, out = new Float64Array(n), i2 = (i: number) => l.closed ? (i % n + n) % n : Math.max(0, Math.min(n - 1, i)), X = (i: number) => l.x[i] - l.dz[i] * o[i], Z = (i: number) => l.z[i] + l.dx[i] * o[i]
  for (let i = 0; i < n; i++) { const a = i2(i - 2), b = i2(i + 2), ux = X(i) - X(a), uz = Z(i) - Z(a), vx = X(b) - X(i), vz = Z(b) - Z(i), d = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2; out[i] = d > 0.1 ? Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) / d : 0 }
  return blur(out, l.closed, 2) as Float64Array
}
