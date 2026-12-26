// What gives a wall its face: frames, sills and shutters round the windows, posts and boards, corners of stone, the way in with its step, its roof and its lamp.
import { cutHoles, type Hole, type Run } from '../lattice'
import { curve, wallFace } from '../shell'
import type { Surf } from '../surface'
import type { Outside } from './house'
import type { V3 } from './solid'
import type { How } from './stuff'
import type { Wing } from './wings'

/** A stretch of outer wall: which storey it belongs to, from where to where it goes up. */
export interface Front extends Run { f: number; /** Height of the floor behind it. */ y: number; y0: number; y1: number; /** It stands on the roof of a lower part. */ step?: boolean }
/** Glass in a wall: its middle, where it faces, half its width and height, metres from the floor of its room to its middle, and the room. */
export interface Pane { at: V3; n: V3; w: number; h: number; up: number; room: number; /** Nobody lives behind it: an attic. */ attic?: boolean; round?: boolean }

export const place = (r: Run, s: number, y: number, d: number): V3 => [r.x + r.dx * s + r.nx * d, y, r.z + r.dz * s + r.nz * d]
/** Something with straight sides on a wall: from s0 to s1 along it, y0 to y1 high, d0 to d1 before it. */
export function slab(H: Outside, s: Surf, r: Run, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, o: How = {}) { if (s1 - s0 > 1e-3 && y1 - y0 > 1e-3) H.stuff.box(s, s1 - s0, y1 - y0, d1 - d0, ...place(r, (s0 + s1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), { yaw: Math.atan2(r.nx, r.nz), ...o }) }
/** Metres of plain wall to both sides of an opening. */
const beside = (r: Run, h: Hole): [number, number] => { const i = r.holes.indexOf(h); return [h.s0 - (i ? r.holes[i - 1].s1 : 0), (i + 1 < r.holes.length ? r.holes[i + 1].s0 : r.len) - h.s1] }
/** A frame of even width round an opening, whatever its top is like. sill: also below it. */
function rim(H: Outside, s: Surf, r: Run, h: { s0: number; s1: number; y0: number; y1: number; top: Hole['top'] }, w: number, out: number, sill = false) {
  const p: [number, number][] = [[h.s0, h.y0], ...curve(h), [h.s1, h.y0], ...(sill ? [[h.s0, h.y0] as [number, number]] : [])].filter((q, i, l) => !i || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1e-5) as [number, number][], n = p.length, away = (i: number) => { const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }, round = p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1]
  const q = p.map((c, i) => { const a = away(i ? i - 1 : round ? n - 2 : 0), b = away(i < n - 1 ? i : round ? 0 : n - 2), m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(m[0], m[1]) || 1, k = w / Math.max(0.5, (m[0] * a[0] + m[1] * a[1]) / l); return [c[0] + m[0] / l * k, c[1] + m[1] / l * k] }), N: V3 = [r.nx, 0, r.nz]
  for (let i = 0; i + 1 < n; i++) { const [a, b, A, B] = [p[i], p[i + 1], q[i], q[i + 1]], o = away(i), O: V3 = [r.dx * o[0], o[1], r.dz * o[0]], P = (c: number[], d: number) => place(r, c[0], c[1], d); H.stuff.face([P(A, out), P(a, out), P(b, out), P(B, out)], N, s); H.stuff.face([P(A, -0.01), P(A, out), P(B, out), P(B, -0.01)], O, s); H.stuff.face([P(a, out), P(a, -0.05), P(b, -0.05), P(b, out)], [-O[0], -O[1], -O[2]], s) }
}
/** Glass bars and the frame that holds them. */
function sash(H: Outside, r: Run, h: Hole, d: number) {
  const K = H.look, w = h.s1 - h.s0, t = 0.05, s = K.frame, n = Math.max(1, Math.round(w / (K.casing === 'steel' ? 1.1 : 0.62))), high = h.y1 - h.y0, m = K.casing === 'steel' ? (high > 1.6 ? [0.72] : []) : high > 1.5 ? [0.36, 0.7] : [0.55], b = K.casing === 'steel' ? 0.045 : 0.035
  for (const [a, c] of [[h.s0, h.s0 + t], [h.s1 - t, h.s1]]) slab(H, s, r, a, c, h.y0, h.y1, d - 0.03, d + 0.035); for (const [a, c] of [[h.y0, h.y0 + t], ...(h.top === 'flat' ? [[h.y1 - t, h.y1]] : [])]) slab(H, s, r, h.s0, h.s1, a, c, d - 0.03, d + 0.035)
  for (let i = 1; i < n; i++) { const c = h.s0 + w * i / n; slab(H, s, r, c - b / 2 - (n % 2 ? 0 : 0.008), c + b / 2 + (n % 2 ? 0 : 0.008), h.y0, h.y1, d - 0.02, d + 0.025) } for (const v of m) slab(H, s, r, h.s0, h.s1, h.y0 + high * v - b / 2, h.y0 + high * v + b / 2, d - 0.02, d + 0.02)
}
/** What closes a window or stands open beside it. */
function leaf(H: Outside, r: Run, s0: number, s1: number, y0: number, y1: number, d: number, s: Surf) {
  slab(H, s, r, s0, s1, y0, y1, d, d + 0.03); const w = s1 - s0, m = 0.055, dark = { ...s, light: 0.72 }; for (const [a, b] of [[0.06, 0.5], [0.54, 0.95]]) { const p0 = y0 + (y1 - y0) * a, p1 = y0 + (y1 - y0) * b, n = Math.max(2, Math.round((p1 - p0) / 0.085)); for (let i = 0; i < n; i++) slab(H, i % 2 ? s : dark, r, s0 + m, s1 - m, p0 + (p1 - p0) * i / n + 0.012, p0 + (p1 - p0) * (i + 1) / n - 0.012, d + 0.026, d + 0.042, { fine: true }) } void w
}
/** All that belongs to one window. blind: there is only wall behind it. */
export function windowed(H: Outside, r: Front, h: Hole, blind = false) {
  const { look: K, rng } = H, w = h.s1 - h.s0, high = h.y1 - h.y0, [left, right] = beside(r, h), deep = blind ? 0.07 : Math.min(H.l.skin.thick / 2, 0.3), plain = h.top === 'flat'
  if (K.casing === 'stone') {
    if (plain) { slab(H, K.stone, r, h.s0 - 0.2, h.s1 + 0.2, h.y1, h.y1 + 0.24, -0.04, 0.035); slab(H, K.stone, r, (h.s0 + h.s1) / 2 - 0.11, (h.s0 + h.s1) / 2 + 0.11, h.y1 - 0.03, h.y1 + 0.3, -0.04, 0.06); const n = Math.max(2, Math.round(high / 0.3)); for (let i = 0; i < n; i++) { const a = h.y0 + high * i / n, b = h.y0 + high * (i + 1) / n - 0.012, k = i % 2 ? 0.12 : 0.21; slab(H, K.stone, r, h.s0 - k, h.s0, a, b, -0.04, 0.025); slab(H, K.stone, r, h.s1, h.s1 + k, a, b, -0.04, 0.025) } } else rim(H, K.stone, r, h, 0.2, 0.05)
    slab(H, K.stone, r, h.s0 - 0.16, h.s1 + 0.16, h.y0 - 0.13, h.y0, -0.1, 0.1)
  } else if (K.casing === 'steel') { rim(H, K.frame, r, h, 0.06, 0.03, true); slab(H, K.frame, r, h.s0 - 0.08, h.s1 + 0.08, h.y0 - 0.1, h.y0 - 0.06, 0, 0.09) }
  else {
    const t = K.casing === 'timber' ? 0.12 : 0.1, s = K.casing === 'timber' ? K.beam! : K.trim; if (plain) { for (const [a, b] of [[h.s0 - t, h.s0], [h.s1, h.s1 + t]]) slab(H, s, r, a, b, h.y0 - 0.02, h.y1, -0.03, 0.035); slab(H, s, r, h.s0 - t - 0.03, h.s1 + t + 0.03, h.y1, h.y1 + 0.13, -0.03, 0.045); slab(H, s, r, h.s0 - t - 0.06, h.s1 + t + 0.06, h.y1 + 0.13, h.y1 + 0.16, 0, 0.09) } else rim(H, s, r, h, t, 0.04)
    slab(H, s, r, h.s0 - t - 0.04, h.s1 + t + 0.04, h.y0 - 0.07, h.y0, -0.06, 0.1)
  }
  const side = K.casing === 'stone' ? 0.23 : 0.13, half = w / 2, room = Math.min(left, right) > half + side + 0.12
  if (blind) { // walled up long ago, or shut for good
    const s = K.shutters ?? (K.casing === 'stone' ? undefined : K.shut); if (s) { leaf(H, r, h.s0 + 0.01, h.s0 + half - 0.008, h.y0 + 0.01, h.y1 - 0.01, 0.005, s); leaf(H, r, h.s0 + half + 0.008, h.s1 - 0.01, h.y0 + 0.01, h.y1 - 0.01, 0.005, s) } else H.stuff.face([place(r, h.s0, h.y0, -deep), place(r, h.s1, h.y0, -deep), place(r, h.s1, h.y1, -deep), place(r, h.s0, h.y1, -deep)], [r.nx, 0, r.nz], { ...K.main, light: 0.82 }); return
  }
  sash(H, r, h, -deep); H.panes.push({ at: place(r, (h.s0 + h.s1) / 2, (h.y0 + h.y1) / 2, -deep), n: [r.nx, 0, r.nz], w: half, h: high / 2, up: (h.y0 + h.y1) / 2 - r.y, room: H.behind(r, (h.s0 + h.s1) / 2) })
  if (K.shutters && room && plain) for (const e of [-1, 1]) { const a = e < 0 ? h.s0 - side - half : h.s1 + side; leaf(H, r, a, a + half - 0.01, h.y0 - 0.01, h.y1 + 0.01, 0.045, K.shutters) }
  if (K.bars) { const n = Math.round(w / 0.15); for (let i = 1; i < n; i++) { const c = h.s0 + w * i / n; H.stuff.tube(K.bars, place(r, c, h.y0 - 0.02, 0.06), place(r, c, h.y1 + 0.02, 0.06), 0.013, { sides: 5 }) } for (const v of [0.2, 0.8]) slab(H, K.bars, r, h.s0 - 0.05, h.s1 + 0.05, h.y0 + high * v - 0.015, h.y0 + high * v + 0.015, 0.045, 0.075) }
  if (K.box && plain && !K.bars && rng.chance(0.75)) flowers(H, r, h)
}
/** A box of flowers under a window. */
function flowers(H: Outside, r: Run, h: Hole) {
  const { look: K, rng } = H, y = h.y0 - 0.08, hue = rng.pick(['#c4323a', '#e07aa0', '#f0c04a', '#d8d4f0', '#c85a28']); slab(H, K.trim, r, h.s0 - 0.04, h.s1 + 0.04, y - 0.2, y, 0.03, 0.24); const n = Math.round((h.s1 - h.s0) / 0.13); for (let i = 0; i <= n; i++) { const s = h.s0 + (h.s1 - h.s0) * i / n, a = rng.range(0.1, 0.17), at = place(r, s + rng.range(-0.03, 0.03), y + a * 0.35, 0.13 + rng.range(-0.04, 0.05)); H.stuff.lump({ tint: rng.pick(['#4d7a34', '#5d8a3a', '#3f6a30']), rough: 0.9 }, at, a, rng.range(0, 6)); for (let k = 0; k < 2; k++) H.stuff.lump({ tint: hue, rough: 0.8 }, [at[0] + rng.range(-0.07, 0.07), at[1] + rng.range(0.03, 0.12), at[2] + rng.range(-0.07, 0.07)], 0.045, rng.range(0, 6)) }
}
/** Corners, posts and beams, and the lines that part the storeys. */
export function trimmed(H: Outside, r: Front) {
  const { look: K, stuff } = H, y0 = r.f || r.step ? r.y0 : r.y + (K.base ? K.foot : 0), H1 = r.y1, step = 0.32
  if (r.f && !r.step && K.casing !== 'steel') stuff.sweep(K.beam ?? (K.casing === 'stone' ? K.stone : K.trim), r, [[-0.01, r.y0 + 0.1], [0.06, r.y0 + 0.07], [0.06, r.y0 - 0.06], [-0.01, r.y0 - 0.1]])
  for (const e of [0, 1]) {
    if ((e ? r.right : r.left) !== 'out') continue; const S = (a: number, b: number): [number, number] => e ? [r.len - b, r.len - a] : [a, b]
    if (K.corner === 'boards') slab(H, K.trim, r, ...S(-0.03, 0.13), y0, H1, -0.01, 0.03); else if (K.corner === 'flash') slab(H, K.trim, r, ...S(-0.015, 0.09), y0, H1, -0.005, 0.015)
    else if (K.corner === 'quoins') { const n = Math.max(1, Math.round((H1 - y0) / step)), h = (H1 - y0) / n; for (let i = 0; i < n; i++) slab(H, K.stone, r, ...S(-0.028, (i + e) % 2 ? 0.44 : 0.26), y0 + i * h + 0.006, y0 + (i + 1) * h - 0.006, -0.01, 0.028) }
    else if (K.corner === 'logs') { const n = Math.floor((H1 - y0) / 0.3); for (let i = 0; i < n; i++) if ((i + e) % 2) { const y = y0 + (i + 0.5) * 0.3, a = place(r, e ? r.len - 0.02 : 0.02, y, -0.02), b = place(r, e ? r.len + 0.3 : -0.3, y, -0.02); stuff.tube(K.main, a, b, 0.14, { sides: 8 }); stuff.disc({ ...K.main, light: 1.25 }, b, [r.dx * (e ? 1 : -1), 0, r.dz * (e ? 1 : -1)], 0.14) } }
  }
  if (K.beam) framework(H, r, r.f || r.step ? r.y0 : r.y + K.foot, H1)
}
/** Posts, rails and braces of a timber house. */
function framework(H: Outside, r: Front, y0: number, y1: number) {
  const { look: { beam: B }, rng, stuff } = H, w = 0.17, d = 0.03, high = y1 - y0; if (high < 0.5 || !B) return; const holes = r.holes, free = (a: number, b: number, lo = y0, hi = y1) => holes.every((h) => h.s1 + 0.1 < a || h.s0 - 0.1 > b || h.y0 > hi || h.y1 < lo)
  slab(H, B, r, -d, r.len + d, y1 - 0.16, y1, -0.01, d + 0.005); let a = 0; for (const h of [...holes.filter((h) => h.y0 < y0 + 0.1), undefined]) { const b = h ? h.s0 : r.len; if (b - a > 0.1) slab(H, B, r, a - (a ? 0 : d), b + (h ? 0 : d), y0 - 0.02, y0 + 0.15, -0.01, d + 0.008); if (h) a = h.s1 }
  const n = Math.max(1, Math.round(r.len / 1.25)), posts = new Set<number>([w / 2, r.len - w / 2]); for (let i = 1; i < n; i++) { const s = r.len * i / n; if (free(s - w / 2, s + w / 2)) posts.add(s) } for (const h of holes) for (const s of [h.s0 - 0.12 - w / 2, h.s1 + 0.12 + w / 2]) if (s > w && s < r.len - w && ![...posts].some((p) => Math.abs(p - s) < w * 1.6)) posts.add(s)
  const list = [...posts].sort((p, q) => p - q), mid = y0 + high * (high > 2.2 ? 0.46 : 0.5); for (const s of list) slab(H, B, r, s - w / 2 - (s < w ? d : 0), s + w / 2 + (s > r.len - w ? d : 0), y0, y1, -0.01, d)
  for (let i = 0; i + 1 < list.length; i++) {
    const p = list[i] + w / 2, q = list[i + 1] - w / 2, end = i === 0 || i === list.length - 2; if (q - p < 0.25) continue; if (free(p, q, mid - 0.1, mid + 0.1)) slab(H, B, r, p, q, mid - 0.07, mid + 0.07, -0.01, d - 0.005)
    if (q - p < 2 && free(p, q) && (end || rng.chance(0.22))) { const up = i === 0 ? 1 : i === list.length - 2 ? -1 : rng.chance(0.5) ? 1 : -1, x = up > 0 ? [p, q] : [q, p]; if (end) stuff.beam(B, place(r, x[0], y0 + 0.1, 0.008), place(r, x[1], y1 - 0.12, 0.008), 0.14, 0.04, [r.nx, 0, r.nz]); else for (const [u, v] of [[y0 + 0.1, mid], [mid, y1 - 0.12]]) { stuff.beam(B, place(r, p, u, 0.006), place(r, q, v, 0.006), 0.12, 0.04, [r.nx, 0, r.nz]); stuff.beam(B, place(r, q, u, 0.006), place(r, p, v, 0.006), 0.12, 0.035, [r.nx, 0, r.nz]) } }
  }
}
/** A door from outside: its frame, the step before it, and for the main one a roof on posts. */
export function doorway(H: Outside, r: Front, h: Hole, main: boolean): Wing | undefined {
  const { look: K, stuff } = H, w = h.s1 - h.s0, mid = (h.s0 + h.s1) / 2, plain = h.top === 'flat', s = K.casing === 'stone' ? K.stone : K.casing === 'timber' ? K.beam! : K.casing === 'steel' ? K.frame : K.trim, t = K.casing === 'stone' ? 0.26 : K.casing === 'steel' ? 0.09 : 0.14, out = K.casing === 'stone' ? 0.06 : 0.045
  if (plain) { for (const [a, b] of [[h.s0 - t, h.s0], [h.s1, h.s1 + t]]) slab(H, s, r, a, b, r.y - 0.02, h.y1, -0.05, out); slab(H, s, r, h.s0 - t - 0.04, h.s1 + t + 0.04, h.y1, h.y1 + (K.casing === 'stone' ? 0.3 : 0.18), -0.05, out + 0.015); if (K.casing !== 'steel') slab(H, s, r, h.s0 - t - 0.09, h.s1 + t + 0.09, h.y1 + (K.casing === 'stone' ? 0.3 : 0.18), h.y1 + (K.casing === 'stone' ? 0.37 : 0.23), -0.02, out + 0.075) } else rim(H, s, r, h, t, out)
  // Steps down to the ground, if there is any near.
  const ground = H.ground(...((p) => [p[0], p[2]] as const)(place(r, mid, 0, 1.2))), drop = Math.min(3, Math.max(0, r.y - ground)), kind = main && !r.f ? K.porch : 'none', deep = kind === 'porch' ? 1.75 : kind === 'portico' ? 2.3 : 0.95, wide = kind === 'porch' ? Math.max(2.5, w + 1.5) : kind === 'portico' ? Math.max(3.6, w + 2.2) : w + 0.7
  if (!r.f || drop < 2.9) { slab(H, kind === 'porch' && K.casing !== 'stone' ? K.deck : K.stone, r, mid - wide / 2, mid + wide / 2, ground - 0.3, r.y, -0.02, deep, { round: 0.015 }); H.block(r, mid - wide / 2, mid + wide / 2, ground - 0.3, r.y, 0, deep); const n = Math.floor(drop / 0.19); for (let i = 1; i <= n; i++) { slab(H, K.stone, r, mid - w / 2 - 0.45, mid + w / 2 + 0.45, ground - 0.3, r.y - i * drop / (n + 1), deep + (i - 1) * 0.32, deep + i * 0.32, { round: 0.015 }); H.block(r, mid - w / 2 - 0.45, mid + w / 2 + 0.45, ground - 0.3, r.y - i * drop / (n + 1), deep + (i - 1) * 0.32, deep + i * 0.32) } }
  // A lamp tells from afar where the way in is: under the roof of a porch, or beside the door.
  const y = h.y1 + (K.casing === 'stone' ? 0.42 : 0.28), hang = kind === 'porch' || kind === 'portico', beside = h.s1 + t + 0.32 < r.len - 0.2 ? h.s1 + t + 0.32 : h.s0 - t - 0.32; H.lamps.push({ at: hang ? place(r, mid, y + 0.02, deep * 0.5) : place(r, beside, r.y + Math.min(2.05, h.y1 - r.y), 0.02), n: [r.nx, 0, r.nz], hang, main })
  if (kind === 'none') return; const box = (d: number, e: number): Wing => { const a = place(r, mid - e / 2, 0, 0), b = place(r, mid + e / 2, 0, d); return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), y: y + (hang ? 0.12 : 0), axis: r.nx ? 0 : 1, rank: 9, by: [0, 1, 2, 3].map((e) => (r.nz < 0 ? 2 : r.nx > 0 ? 3 : r.nz > 0 ? 0 : 1) === e ? 'wall' : 'open') } }, T: How = { top: true }
  if (kind === 'hood') { for (const e of [-1, 1]) { const x = mid + e * (w / 2 + t + 0.06), P = (v: number, d: number) => place(r, x, v, d); slab(H, K.beam ?? K.trim, r, x - 0.045, x + 0.045, y - 0.62, y, 0, 0.09, T); slab(H, K.beam ?? K.trim, r, x - 0.045, x + 0.045, y - 0.09, y, 0, 0.8, T); stuff.beam(K.beam ?? K.trim, P(y - 0.55, 0.06), P(y - 0.07, 0.68), 0.075, 0.09, [r.dx, 0, r.dz], T) } return box(0.85, w + t * 2 + 0.3) }
  const post = kind === 'portico' ? 0.17 : 0.07, xs = kind === 'portico' ? [-wide / 2 + 0.3, -w / 2 - 0.35, w / 2 + 0.35, wide / 2 - 0.3] : [-wide / 2 + 0.12, wide / 2 - 0.12], B = K.casing === 'stone' && kind === 'portico' ? K.stone : K.beam ?? K.trim
  for (const x of xs) { const p = (v: number) => place(r, mid + x, v, deep - post - 0.05); if (kind === 'portico') { stuff.tube(B, p(r.y + 0.12), p(y - 0.1), post, { ...T, r2: post * 0.86, sides: 14 }); for (const [a, b, k] of [[r.y, r.y + 0.12, 1.3], [y - 0.12, y, 1.32]]) slab(H, B, r, mid + x - post * k, mid + x + post * k, a, b, deep - post - 0.05 - post * k, deep - post - 0.05 + post * k, T) } else { slab(H, B, r, mid + x - post, mid + x + post, r.y, y, deep - 0.05 - post * 2, deep - 0.05, T); stuff.beam(B, p(y - 0.5), place(r, mid + x - Math.sign(x) * 0.42, y - 0.04, deep - post - 0.05), 0.06, 0.08, [r.nx, 0, r.nz], T) } H.block(r, mid + x - post, mid + x + post, r.y, y, deep - post * 2, deep) }
  slab(H, B, r, mid - wide / 2 + 0.02, mid + wide / 2 - 0.02, y, y + 0.14, deep - 0.05 - post * 2, deep - 0.04, T); for (const e of [-1, 1]) slab(H, B, r, mid + e * (wide / 2 - 0.12) - post, mid + e * (wide / 2 - 0.12) + post, y, y + 0.14, 0, deep - 0.1, T)
  if (kind === 'porch') for (const e of [-1, 1]) { const x = mid + e * (wide / 2 - 0.12); for (const v of [0.18, 0.9]) slab(H, K.trim, r, x - 0.03, x + 0.03, r.y + v - 0.03, r.y + v + 0.03, 0, deep - 0.15); const n = 8; for (let i = 1; i < n; i++) slab(H, K.trim, r, x - 0.018, x + 0.018, r.y + 0.18, r.y + 0.9, (deep - 0.15) * i / n - 0.018, (deep - 0.15) * i / n + 0.018); H.block(r, x - 0.05, x + 0.05, r.y, r.y + 0.95, 0, deep - 0.1) }
  return box(deep - 0.02, wide)
}
void cutHoles; void wallFace
