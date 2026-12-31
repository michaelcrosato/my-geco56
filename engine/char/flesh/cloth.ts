// What clothes are sewn from: bands that lie on whatever is under them (belts, hems, collars, straps, laces), sheets that hang from a line
// (skirts, tails of coats, capes, aprons), and small things sewn on. All of it is triangles that go with the skin under them, or with pins
// that swing (sway.ts).
import type { Blob, V3 } from '../creature-mesh'
import { add, mix, size, sub, unit, type Figure } from './figure'
import type { Heap } from './hair'

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const G = new Float64Array(3)
/** A place on something and the way out of it there. */ export interface Spot { p: V3; out: V3 }

/** Where a line of places lies on what is under it: each is looked for from outside, along a way. lift: metres above it. */
export function onto(f: Figure, blobs: Blob[], from: V3, dir: V3, lift = 0): Spot | null {
  const p = f.meet(blobs, from, dir, 1.5 * f.n.tall); if (!p) return null; const F = f.field(blobs); F.slope(p[0], p[1], p[2], F.all, G, 0.006 * f.k); const out = unit([G[0], G[1], G[2]]); return { p: add(p, out, lift), out }
}
/** All the way round the trunk at a height, from his left side over the front: at(turn) tilts it, metres up for a turn in radians (0 ahead, grows to his left). */
export function girth(f: Figure, blobs: Blob[], y: number, n = 32, lift = 0, tilt: (a: number) => number = () => 0): Spot[] {
  const P = f.at('pelvis'), N = f.at('spine_03'), out: Spot[] = []; for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, h = y + tilt(a), t = (h - P[1]) / (N[1] - P[1]), z = P[2] + (N[2] - P[2]) * Math.min(1.3, Math.max(-0.3, t)) + 0.02 * f.k, d: V3 = [Math.sin(a), 0, Math.cos(a)], q = onto(f, blobs, [d[0] * f.n.tall, h, z + d[2] * f.n.tall], [-d[0], 0, -d[2]], lift); out.push(q ?? { p: [d[0] * 0.1 * f.k, h, z + d[2] * 0.1 * f.k], out: d })
  } return out
}
/** Those of one limb, always the same list for the same ones. */ const lists = new WeakMap<Blob[], Map<number, Blob[]>>(), own = (all: Blob[], limb: number) => { let m = lists.get(all); if (!m) lists.set(all, m = new Map()); let l = m.get(limb); if (!l) m.set(limb, l = all.filter((b) => b.bone === limb && !b.carve)); return l }
/** The same round an arm or a leg: at a share of the way from a to b. */
export function cuff(f: Figure, all: Blob[], limb: number, a: V3, b: V3, t: number, n = 18, lift = 0): Spot[] {
  const blobs = own(all, limb), d = unit(sub(b, a)), c = mix(a, b, t), x = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), y = cross(d, x); return Array.from({ length: n }, (_, i) => { const q = i / n * Math.PI * 2, w: V3 = add([x[0] * Math.cos(q), x[1] * Math.cos(q), x[2] * Math.cos(q)], y, Math.sin(q)); return onto(f, blobs, add(c, w, 0.3 * f.k), [-w[0], -w[1], -w[2]], lift) ?? { p: add(c, w, 0.04 * f.k), out: w } })
}
/** A band along a line of places: wide across the line, thick outwards, with soft edges. closed: its end is its beginning. ends: shares of its width at both ends. */
export function band(H: Heap, line: Spot[], wide: number | ((t: number) => number), thick: number, o: { closed?: boolean; c?: number; side?: (i: number) => V3; round?: number } = {}) {
  const n = line.length, from = H.n, S = 8, count = o.closed ? n : n - 1, W = (t: number) => typeof wide === 'number' ? wide : wide(t); let run = 0
  for (let i = 0; i < n; i++) {
    const a = line[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)].p, b = line[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)].p, d = unit(sub(b, a)), { p, out } = line[i], side = o.side ? o.side(i) : unit(cross(out, d)), up = unit(cross(d, side)), u = dot(up, out) < 0 ? -1 : 1, w = W(i / Math.max(1, count)) / 2, e = Math.min(w * 0.9, thick * (o.round ?? 0.55)); if (i) run += size(sub(p, line[i - 1].p))
    // A flat body with rounded corners: two corners on each edge, and a slightly raised middle.
    const at: [number, number, number, number][] = [[-w, -0.3, -1, 0], [-w, 0.55, -0.95, 0.3], [-(w - e), 1, -0.35, 0.94], [0, 1.08, 0, 1], [w - e, 1, 0.35, 0.94], [w, 0.55, 0.95, 0.3], [w, -0.3, 1, 0], [0, -0.35, 0, -1]]
    for (const [x, y, nx, ny] of at) H.corner(add(add(p, side, x), up, y * thick * u), unit(add([side[0] * nx, side[1] * nx, side[2] * nx], up, ny * u)), o.c ?? 1, [run, x / 0.4, x / 0.4])
  }
  for (let i = 0; i < count; i++) for (let j = 0; j < S; j++) { const a = from + i * S + j, b = from + i * S + (j + 1) % S, c = from + ((i + 1) % n) * S + (j + 1) % S, d = from + ((i + 1) % n) * S + j; H.quad(a, b, c, d) }
  if (!o.closed) for (const i of [0, n - 1]) { const c = H.corner(add(line[i].p, line[i].out, thick * 0.4), unit(sub(line[i].p, line[i ? n - 2 : 1].p)), o.c ?? 1, [run, 0, 0]); for (let j = 0; j < S; j++) H.tri(c, from + i * S + j, from + i * S + (j + 1) % S) }
}

/** The pins of a sheet: rows of bones that it hangs on, the first row held fast by what it hangs from. */
export interface Pins { cols: number; rows: number; closed: boolean; bones: number[]; /** Where each row is, as a share of the way down. */ ts: number[]; /** The bone that holds the first row, and for a share of the way across another one that has a part of that. */ on: number; shared?: Shared }
/** Another bone that holds the upper edge as well, and how much of it, for each share of the way across: a waist bends, and shoulders lift a cape. */ export type Shared = (u: number) => { bone: string; share: number }
/** Makes them. at: where the sheet is at a share of the way across and down. rows: how many there are, evenly, or where each is. stiff: how soon it comes back to its shape; by: what pushes it, his legs or all of his back. */
export function pinned(f: Figure, name: string, on: string, cols: number, rows: number | number[], closed: boolean, at: (u: number, t: number) => V3, stiff = 1, by?: 'legs' | 'back', deep = 0, shared?: Shared): Pins {
  const ts = typeof rows === 'number' ? Array.from({ length: rows }, (_, j) => (j + 1) / rows) : rows, place = (i: number, t: number) => at(cols > 1 ? i / (closed ? cols : cols - 1) : 0, t), n = f.drapes.length, bones = ts.flatMap((t, j) => Array.from({ length: cols }, (_, i) => f.frame.add({ name: `${name}_${n}_${j + 1}_${i}`, up: on, at: place(i, t) })))
  f.drapes.push({ on, cols, rows: ts.length, closed, pins: bones, top: Array.from({ length: cols }, (_, i) => place(i, 0)), stiff, legs: by === 'legs', back: by === 'back', deep, shared: shared && Array.from({ length: cols }, (_, i) => shared(i / (closed ? cols : cols - 1))) }); return { cols, rows: ts.length, closed, bones, ts, on: f.bone(on), shared }
}
/** Four bones and their shares. */ export type Grip = [bones: number[], shares: number[]]
/** Which pins hold a place of a sheet, at a share of the way across and down. */
export function gripOf(f: Figure, { cols: C, rows: R, closed, bones, ts, on, shared }: Pins, u: number, t: number): Grip {
  const x = u * (closed ? C : C - 1), a = Math.min(closed ? C - 1 : C - 2, Math.floor(x + 1e-9)), b = closed ? (a + 1) % C : a + 1, w = Math.max(0, x - a), r = Math.min(R - 1, ts.filter((q) => q <= t + 1e-9).length), low = r ? ts[r - 1] : 0, v = Math.min(1, Math.max(0, (t - low) / (ts[r] - low))), pin = (c: number, q: number) => q <= 0 ? on : bones[(q - 1) * C + c]
  if (!r && shared) { const { bone, share } = shared(u); return [[on, f.bone(bone), pin(a, 1), pin(b, 1)], [(1 - share) * (1 - v), share * (1 - v), (1 - w) * v, w * v]] }
  return [[pin(a, r), pin(b, r), pin(a, r + 1), pin(b, r + 1)], [(1 - w) * (1 - v), w * (1 - v), (1 - w) * v, w * v]]
}
/** Where the rows of a sheet lie, as shares of the way down: so many, and a crisp line where its hem begins. */
export const rowsOf = (n: number, hem = 0): number[] => { const l = Array.from({ length: n + 1 }, (_, i) => i / n * (1 - hem)); return hem ? [...l, 1 - hem, 1] : l }
/** A sheet from a line of places downwards. at(u, t): where it is at a share of the way across and down; with a back side and a rim. grip: how it swings; without that it goes with the skin. hem: another colour from a row on, as a share of the usual one. */
export function sheet(H: Heap, cols: number, ts: number[], at: (u: number, t: number) => V3, thick: number, o: { closed?: boolean; /** What holds each place of it. */ grip?(u: number, t: number): Grip | undefined; hem?: { from: number; c: V3 }; c?: (u: number, t: number) => number; back?: V3 } = {}) {
  const rows = ts.length - 1, n = o.closed ? cols : cols + 1, P: V3[][] = ts.map((t) => Array.from({ length: n }, (_, i) => at(i / cols, t))), run = new Float64Array(n)
  const up = (j: number, i: number): V3 => { const a = P[j][o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[j][o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; let j0 = Math.max(0, j - 1), j1 = Math.min(rows, j + 1); while (j1 < rows && ts[j1] === ts[j]) j1++; while (j0 > 0 && ts[j0] === ts[j]) j0--; return unit(cross(sub(P[j1][i], P[j0][i]), sub(b, a))) }
  const paint = (u: number, j: number, k = 1): V3 => { const c = (o.c?.(u, ts[j]) ?? 1) * k, h = o.hem && j >= o.hem.from ? o.hem.c : [1, 1, 1]; return [h[0] * c, h[1] * c, h[2] * c] }
  const hold = (u: number, t: number) => { const g = o.grip?.(u, t); if (g) { H.bones.push(...g[0]); H.shares.push(...g[1]) } }
  const first = H.n
  for (const back of [0, 1]) for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) { const w = up(j, i), p = P[j][i], u = i / cols, c = paint(u, j, back ? 0.72 : 1); if (!back && j) run[i] += size(sub(p, P[j - 1][i])); H.corner(back ? add(p, w, -thick) : p, back ? [-w[0], -w[1], -w[2]] : w, back && o.back ? [c[0] * o.back[0], c[1] * o.back[1], c[2] * o.back[2]] : c, [run[i], u - 0.5, u < 0.5 ? u : u - 1]); hold(u, ts[j]) }
  const L = (rows + 1) * n; H.back = [first + L, first + 2 * L]; const weave = (lines: number[], step: number) => { for (const back of [0, 1]) for (let q = 0; q + 1 < lines.length; q++) if (ts[lines[q + 1]] > ts[lines[q]]) for (let i = 0; i < cols; i += step) { const at = first + back * L, a = at + lines[q] * n, b = at + lines[q + 1] * n, e = (i + step) % n; H.quad(a + i, a + e, b + e, b + i) } }
  // Seen from afar it has fewer rows and in the end fewer columns, but none that lie anyhow: it has to bend between its pins, and what throws its shadow must not reach through it.
  const all = ts.map((_, j) => j), some = (m: number) => all.filter((j) => j % m === 0 || j >= rows - (m > 2 ? 0 : 1)); H.less = [2, 4].map((m) => { const had = H.idx; H.idx = []; weave(some(m), m > 2 && cols % 4 === 0 ? 4 : 1); const l = H.idx; H.idx = had; return Uint32Array.from(l) }); weave(all, 1)
  // Its rim: below, and at the sides where it is open.
  const rim = (list: [number, number][], out: (j: number, i: number) => V3) => { const base = H.n; for (const [j, i] of list) for (const back of [0, 1]) { const w = up(j, i); H.corner(back ? add(P[j][i], w, -thick) : P[j][i], out(j, i), paint(i / cols, j, 0.95), [run[i], i / cols - 0.5, 0]); hold(i / cols, ts[j]) } for (let q = 0; q + 1 < list.length; q++) H.quad(base + q * 2, base + q * 2 + 1, base + q * 2 + 3, base + q * 2 + 2) }
  rim(Array.from({ length: o.closed ? cols + 1 : n }, (_, i): [number, number] => [rows, i % n]), (j, i) => unit(sub(P[j][i], P[j - 1][i]))); if (!o.closed) for (const i of [0, n - 1]) rim(ts.map((_, j): [number, number] => [j, i]), (j) => unit(sub(P[j][i], P[j][i ? n - 2 : 1])))
}

/** Bones in a row that swing: for ends of scarves, tails, braids. */
export interface Strand { path: V3[]; pins: number[]; on: number }
export function strand(f: Figure, name: string, on: string, path: V3[], stiff = 1): Strand { const n = path.length - 1; return { path, pins: pinned(f, name, on, 1, n, false, (_, t) => path[Math.round(t * n)], stiff).bones, on: f.bone(on) } }
/** A flat body along such a row: how wide and thick it is at a share of the way; out: the way its broad side faces. */
export function hang(H: Heap, s: Strand, big: (t: number) => [number, number], out: V3, rows: number, c: (t: number, a: number) => number | V3 = (t) => 1.02 - 0.12 * t, S = 10, off: (t: number) => [number, number] = () => [0, 0]) {
  const { path: P, pins, on } = s, m = P.length - 1, at = (t: number): V3 => { const x = Math.min(m - 1e-6, t * m), i = Math.floor(x), u = x - i, a = P[Math.max(0, i - 1)], b = P[i], c1 = P[i + 1], d = P[Math.min(m, i + 2)]; return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c1[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c1[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c1[q] + d[q]) * u * u * u)) as V3 }, from = H.n; let run = 0, was = at(0)
  for (let j = 0; j <= rows; j++) { const t = j / rows, p0 = at(t), d = unit(sub(at(Math.min(1, t + 0.02)), at(Math.max(0, t - 0.02)))), side = unit(cross(d, out)), up = unit(cross(side, d)), [w, h] = big(t), [ox, oy] = off(t), p = add(add(p0, side, ox), up, oy), x = t * m, i = Math.min(m - 1, Math.floor(x)), u = x - i; run += size(sub(p, was)); was = p
    for (let q = 0; q < S; q++) { const a = q / S * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), n = unit(add([side[0] * cs * h, side[1] * cs * h, side[2] * cs * h], up, sn * w)); H.corner(add(add(p, side, cs * w), up, sn * h), n, c(t, a), [run, q / S - 0.5, q / S < 0.5 ? q / S : q / S - 1]); H.bones.push(i ? pins[i - 1] : on, pins[i], 0, 0); H.shares.push(1 - u, u, 0, 0) } }
  for (let j = 0; j < rows; j++) for (let q = 0; q < S; q++) { const a = from + j * S + q, b = from + j * S + (q + 1) % S; H.quad(a, b, b + S, a + S) } for (const j of [0, rows]) { const d = unit(sub(at(1), at(0.98))), [ox, oy] = off(j / rows), side = unit(cross(d, out)), p = add(add(at(j / rows), side, ox), unit(cross(side, d)), oy), t = H.corner(p, j ? d : [0, 1, 0], c(j / rows, 0)); H.bones.push(j ? pins[m - 1] : on, pins[0], 0, 0); H.shares.push(1, 0, 0, 0); for (let q = 0; q < S; q++) H.tri(t, from + j * S + q, from + j * S + (q + 1) % S); }
}
