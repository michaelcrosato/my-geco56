// What gives a wall its face: frames, sills and shutters round the windows, posts and boards, corners of stone, pillars and seams, the way in with its step, its roof and its lamp.
import { clamp } from '../../../core/math'
import type { Hole, Run } from '../lattice'
import { curve } from '../shell'
import type { Surf } from '../surface'
import type { Outside } from './house'
import { steel } from './looks'
import type { V3 } from './solid'
import type { How } from './stuff'
import type { Wing } from './wings'

/** A stretch of outer wall: which storey it belongs to, from where to where it goes up. */
export interface Front extends Run { f: number; /** Height of the floor behind it. */ y: number; y0: number; y1: number; /** It stands on the roof of a lower part. */ step?: boolean }
/** Glass in a wall: its middle, where it faces, half its width and height, metres from the floor of its room to its middle, and the room, or -1 for an attic. */
export interface Pane { at: V3; n: V3; w: number; h: number; up: number; room: number; /** Nobody has lit a lamp up there. */ dark?: boolean; /** The room below an attic, whose people have lit it. */ below?: number; round?: boolean }
type Shape = Pick<Hole, 's0' | 's1' | 'y0' | 'y1' | 'top'>
/** Goes with the roof when somebody looks in from above. */
const T: How = { top: true }

/** What is behind a slit, and the dark glass of windows that show no room. */
const BLACK: Surf = { tint: '#0b0c0d', rough: 1 }, BLIND: Surf = { tint: '#6a7780', metal: 0.95, rough: 0.07 }
export const place = (r: Run, s: number, y: number, d: number): V3 => [r.x + r.dx * s + r.nx * d, y, r.z + r.dz * s + r.nz * d]
/** Something with straight sides on a wall: from s0 to s1 along it, y0 to y1 high, d0 to d1 before it. */
export function slab(H: Outside, s: Surf, r: Run, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, o: How = {}) { if (s1 - s0 > 1e-3 && y1 - y0 > 1e-3) H.stuff.box(s, s1 - s0, y1 - y0, d1 - d0, ...place(r, (s0 + s1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), { yaw: Math.atan2(r.nx, r.nz), ...o }) }
/** Metres of plain wall to both sides of an opening. */
const beside = (r: Run, h: Hole): [number, number] => { const i = r.holes.indexOf(h); return [h.s0 - (i ? r.holes[i - 1].s1 : 0), (i + 1 < r.holes.length ? r.holes[i + 1].s0 : r.len) - h.s1] }
/** Is there nothing in a stretch of wall? */
const free = (r: Run, a: number, b: number, lo = -Infinity, hi = Infinity) => r.holes.every((h) => h.s1 < a || h.s0 > b || h.y0 > hi || h.y1 < lo)

/** A frame of even width round an opening, whatever its top is like, from d0 to d1 before the wall. sill: also below it. */
function rim(H: Outside, s: Surf, r: Run, h: Shape, w: number, d0: number, d1: number, sill = false) {
  const p = [[h.s0, h.y0], ...curve(h), [h.s1, h.y0], ...(sill ? [[h.s0, h.y0]] : [])].filter((q, i, l) => !i || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1e-5) as [number, number][], n = p.length, round = p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1]
  const away = (i: number) => { const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }
  const q = p.map((c, i) => { const a = away(i ? i - 1 : round ? n - 2 : 0), b = away(i < n - 1 ? i : round ? 0 : n - 2), m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(m[0], m[1]) || 1, k = w / Math.max(0.5, (m[0] * a[0] + m[1] * a[1]) / l); return [c[0] + m[0] / l * k, c[1] + m[1] / l * k] }), N: V3 = [r.nx, 0, r.nz], P = (c: number[], d: number) => place(r, c[0], c[1], d)
  for (let i = 0; i + 1 < n; i++) { const [a, b, A, B] = [p[i], p[i + 1], q[i], q[i + 1]], o = away(i), O: V3 = [r.dx * o[0], o[1], r.dz * o[0]]; H.stuff.face([P(A, d1), P(a, d1), P(b, d1), P(B, d1)], N, s); H.stuff.face([P(A, d0), P(A, d1), P(B, d1), P(B, d0)], O, s); H.stuff.face([P(a, d1), P(a, d0), P(b, d0), P(b, d1)], [-O[0], -O[1], -O[2]], s) }
}
/** The sides of an opening as deep as the glass or the leaf in it: the rooms draw what lies behind that. */
export function lining(H: Outside, s: Surf, r: Run, h: Shape, deep: number, floor?: Surf, o?: How) {
  const p = [[h.s0, h.y0], ...curve(h), [h.s1, h.y0], [h.s0, h.y0]].filter((q, i, l) => !i || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1e-5); for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[1] - a[1]) / l, y = -(b[0] - a[0]) / l, P = (c: number[], d: number) => place(r, c[0], c[1], d); H.stuff.face([P(a, 0), P(b, 0), P(b, -deep), P(a, -deep)], [r.dx * x, y, r.dz * x], y > 0.9 ? floor ?? s : s, o) }
}
/** Glass bars and the frame that holds them. */
function sash(H: Outside, r: Run, h: Hole, d: number) {
  const K = H.look, w = h.s1 - h.s0, s = K.frame, hard = K.casing === 'steel', toy = K.casing === 'toy', t = toy ? 0.09 : 0.05, n = toy ? 2 : Math.max(1, Math.round(w / (hard ? 1.1 : 0.62))), high = h.y1 - h.y0, m = toy ? [0.5] : hard ? (high > 1.6 ? [0.72] : []) : high > 1.5 ? [0.36, 0.7] : [0.55], b = toy ? 0.08 : hard ? 0.045 : 0.035
  if (h.top === 'flat') { for (const [a, c] of [[h.s0, h.s0 + t], [h.s1 - t, h.s1]]) slab(H, s, r, a, c, h.y0, h.y1, d - 0.03, d + 0.035); for (const [a, c] of [[h.y0, h.y0 + t], [h.y1 - t, h.y1]]) slab(H, s, r, h.s0, h.s1, a, c, d - 0.03, d + 0.035) } else rim(H, s, r, { ...h, s0: h.s0 + t, s1: h.s1 - t, y0: h.y0 + t, y1: h.y1 - t }, t, d - 0.03, d + 0.035, true)
  const top = (s: number) => { const c = curve(h); for (let i = 0; i + 1 < c.length; i++) if (s >= c[i][0] - 1e-6 && s <= c[i + 1][0] + 1e-6) return c[i][1] + (c[i + 1][1] - c[i][1]) * (s - c[i][0]) / Math.max(1e-6, c[i + 1][0] - c[i][0]); return h.y1 }
  for (let i = 1; i < n; i++) { const c = h.s0 + w * i / n, k = n % 2 ? 0 : 0.008; slab(H, s, r, c - b / 2 - k, c + b / 2 + k, h.y0, top(c), d - 0.02, d + 0.025) } for (const v of m) slab(H, s, r, h.s0, h.s1, h.y0 + high * v - b / 2, h.y0 + high * v + b / 2, d - 0.02, d + 0.02)
}
/** A shutter: what closes a window or stands open beside it. */
function shutter(H: Outside, r: Run, s0: number, s1: number, y0: number, y1: number, d: number, s: Surf) {
  slab(H, s, r, s0, s1, y0, y1, d, d + 0.03); const m = 0.055, dark = { ...s, light: 0.72 }
  if (H.look.casing === 'toy') { slab(H, dark, r, s0 + m, s1 - m, y0 + 0.12, y1 - 0.12, d + 0.026, d + 0.04); return }
  for (const [a, b] of [[0.06, 0.5], [0.54, 0.95]]) { const p0 = y0 + (y1 - y0) * a, p1 = y0 + (y1 - y0) * b, n = Math.max(2, Math.round((p1 - p0) / 0.085)); for (let i = 0; i < n; i++) slab(H, i % 2 ? s : dark, r, s0 + m, s1 - m, p0 + (p1 - p0) * i / n + 0.012, p0 + (p1 - p0) * (i + 1) / n - 0.012, d + 0.026, d + 0.042, { fine: true }) }
}
/** All that belongs to one window. blind: there is only wall behind it. */
export function windowed(H: Outside, r: Front, h: Hole, blind = false) {
  const { look: K, rng } = H, w = h.s1 - h.s0, high = h.y1 - h.y0, mid = (h.s0 + h.s1) / 2, [left, right] = beside(r, h), deep = blind ? 0.07 : Math.min(H.l.skin.thick / 2, 0.3), plain = h.top === 'flat', P = (s: number, y: number, d: number) => place(r, s, y, d)
  /** What closes a hole in which there is no window: its back and its four sides. */
  const back = (s: Surf, d: number) => { H.stuff.face([P(h.s0, h.y0, -d), P(h.s1, h.y0, -d), P(h.s1, h.y1, -d), P(h.s0, h.y1, -d)], [r.nx, 0, r.nz], s); for (const [a, b, u, v, n] of [[h.s0, h.s0, h.y0, h.y1, [r.dx, 0, r.dz]], [h.s1, h.s1, h.y0, h.y1, [-r.dx, 0, -r.dz]], [h.s0, h.s1, h.y0, h.y0, [0, 1, 0]], [h.s0, h.s1, h.y1, h.y1, [0, -1, 0]]] as [number, number, number, number, V3][]) H.stuff.face([P(a, u, 0), P(b, v, 0), P(b, v, -d), P(a, u, -d)], n, s) }
  if (blind && K.blank === 'slit') { rim(H, K.stone, r, h, 0.13, -0.16, 0.03, true); back(BLACK, 0.16); return }
  if (blind && K.blank === 'panel') { rim(H, K.frame, r, h, 0.06, -0.08, 0.03, true); back(BLIND, 0.06); for (let i = 1, n = Math.max(1, Math.round(w / 1.1)); i < n; i++) slab(H, K.frame, r, h.s0 + w * i / n - 0.025, h.s0 + w * i / n + 0.025, h.y0, h.y1, -0.07, -0.02); return }
  if (K.casing === 'stone') {
    if (plain) { slab(H, K.stone, r, h.s0 - 0.2, h.s1 + 0.2, h.y1, h.y1 + 0.24, -0.04, 0.035); slab(H, K.stone, r, mid - 0.11, mid + 0.11, h.y1 - 0.03, h.y1 + 0.3, -0.04, 0.06); const n = Math.max(2, Math.round(high / 0.3)); for (let i = 0; i < n; i++) { const a = h.y0 + high * i / n, b = h.y0 + high * (i + 1) / n - 0.012, k = i % 2 ? 0.12 : 0.21; slab(H, K.stone, r, h.s0 - k, h.s0, a, b, -0.04, 0.025); slab(H, K.stone, r, h.s1, h.s1 + k, a, b, -0.04, 0.025) } } else rim(H, K.stone, r, h, 0.2, -0.05, 0.05)
    slab(H, K.stone, r, h.s0 - 0.16, h.s1 + 0.16, h.y0 - 0.13, h.y0, -0.1, 0.1)
  } else if (K.casing === 'steel') { rim(H, K.frame, r, h, 0.06, -0.05, 0.03, true); slab(H, K.frame, r, h.s0 - 0.08, h.s1 + 0.08, h.y0 - 0.1, h.y0 - 0.06, 0, 0.09); if (w > 1.5) slab(H, K.trim, r, h.s0 - 0.1, h.s1 + 0.1, h.y1 + 0.06, h.y1 + 0.11, 0, 0.32) /* a blade that keeps the sun out */ }
  else if (K.casing === 'toy') { rim(H, K.trim, r, h, 0.17, -0.05, 0.09); slab(H, K.trim, r, h.s0 - 0.28, h.s1 + 0.28, h.y0 - 0.16, h.y0 + 0.02, -0.05, 0.2, { round: 0.05 }) }
  else {
    const t = K.casing === 'timber' ? 0.12 : 0.1, s = K.casing === 'timber' ? K.beam! : K.trim; if (plain) { for (const [a, b] of [[h.s0 - t, h.s0], [h.s1, h.s1 + t]]) slab(H, s, r, a, b, h.y0 - 0.02, h.y1, -0.03, 0.035); slab(H, s, r, h.s0 - t - 0.03, h.s1 + t + 0.03, h.y1, h.y1 + 0.13, -0.03, 0.045); slab(H, s, r, h.s0 - t - 0.06, h.s1 + t + 0.06, h.y1 + 0.13, h.y1 + 0.16, 0, 0.09) } else rim(H, s, r, h, t, -0.05, 0.04)
    slab(H, s, r, h.s0 - t - 0.04, h.s1 + t + 0.04, h.y0 - 0.07, h.y0, -0.06, 0.1)
  }
  const side = K.casing === 'stone' ? 0.23 : K.casing === 'toy' ? 0.2 : 0.13, half = w / 2
  if (blind) { // walled up long ago, or shut for good
    if (K.casing === 'stone' && !K.shutters) back({ ...K.main, light: 0.82 }, deep); else { back(BLACK, 0.03); shutter(H, r, h.s0 + 0.01, mid - 0.008, h.y0 + 0.01, h.y1 - 0.01, 0.005, K.leaf); shutter(H, r, mid + 0.008, h.s1 - 0.01, h.y0 + 0.01, h.y1 - 0.01, 0.005, K.leaf) }
    if (H.wear > 0.35 && rng.chance(H.wear * 0.7)) for (let i = 0; i < 3; i++) { const y = h.y0 + high * (0.2 + i * 0.3), a = rng.range(-0.1, 0.1); H.stuff.beam(K.deck, P(h.s0 - 0.12, y - a, 0.06 + i * 0.012), P(h.s1 + 0.12, y + a, 0.06 + i * 0.012), 0.17, 0.03, [r.nx, 0, r.nz]) } // boards that somebody has nailed over it
    return
  }
  lining(H, K.casing === 'stone' ? K.stone : K.main, r, h, deep); sash(H, r, h, -deep); H.panes.push({ at: place(r, mid, (h.y0 + h.y1) / 2, -deep), n: [r.nx, 0, r.nz], w: half, h: high / 2, up: (h.y0 + h.y1) / 2 - r.y, room: H.behind(r, mid) })
  if (K.shutters && plain && Math.min(left, right) > half + side + 0.12) for (const e of [-1, 1]) { const a = e < 0 ? h.s0 - side - half : h.s1 + side; shutter(H, r, a, a + half - 0.01, h.y0 - 0.01, h.y1 + 0.01, 0.045, K.leaf) }
  if (K.bars) { const n = Math.round(w / 0.15); for (let i = 1; i < n; i++) { const c = h.s0 + w * i / n; H.stuff.tube(K.bars, place(r, c, h.y0 - 0.02, 0.06), place(r, c, h.y1 + 0.02, 0.06), 0.013, { sides: 5 }) } for (const v of [0.2, 0.8]) slab(H, K.bars, r, h.s0 - 0.05, h.s1 + 0.05, h.y0 + high * v - 0.015, h.y0 + high * v + 0.015, 0.045, 0.075) }
  if (K.snow && !blind) slab(H, K.snow, r, h.s0 - 0.1, h.s1 + 0.1, h.y0 - 0.01, h.y0 + 0.055, -0.03, 0.1, { round: 0.02 })
  if (K.box && plain && !K.bars && rng.chance(0.75)) flowers(H, r, h)
}
/** A box of flowers under a window; in winter only snow lies in it. */
function flowers(H: Outside, r: Run, h: Hole) {
  const { look: K, rng, stuff } = H, y = h.y0 - 0.08, wide = h.s1 - h.s0, [one, two] = rng.pick([['#c4323a', '#e8e2da'], ['#e07aa0', '#f4d0dc'], ['#f0b83a', '#c85a28'], ['#b9a4e6', '#f2eefc'], ['#d8483c', '#f0c04a']]); slab(H, K.beam ?? K.trim, r, h.s0 - 0.04, h.s1 + 0.04, y - 0.2, y, 0.03, 0.24)
  if (K.snow) { slab(H, K.snow, r, h.s0 - 0.03, h.s1 + 0.03, y - 0.02, y + 0.07, 0.035, 0.235, { round: 0.03 }); return }
  for (let i = 0, n = Math.round(wide / 0.075); i <= n; i++) stuff.lump({ tint: rng.pick(['#4d7a34', '#6a9440', '#3f6a30']), rough: 0.9 }, place(r, h.s0 + wide * i / n, y + rng.range(-0.01, 0.05), 0.135 + rng.range(-0.06, 0.08)), rng.range(0.055, 0.1), rng.range(0, 6))
  for (let i = 0, n = Math.round(wide / 0.06); i < n; i++) stuff.lump({ tint: rng.chance(0.75) ? one : two, rough: 0.8 }, place(r, h.s0 + wide * (i + rng.next()) / n, y + rng.range(0.03, 0.14), 0.15 + rng.range(-0.05, 0.11)), rng.range(0.018, 0.033), rng.range(0, 6))
}
/** Corners, posts and beams, and the lines that part the storeys. */
export function trimmed(H: Outside, r: Front) {
  const { look: K, stuff } = H, y0 = r.f || r.step ? r.y0 : r.y + (K.base ? K.foot : 0), y1 = r.y1, step = 0.32
  if (r.f && !r.step) stuff.sweep(K.beam ?? (K.casing === 'stone' ? K.stone : K.trim), r, [[-0.01, r.y + 0.1], [0.06, r.y + 0.07], [0.06, r.y - 0.06], [-0.01, r.y - 0.1]], { ...T, ends: true })
  for (const e of [0, 1]) {
    if ((e ? r.right : r.left) !== 'out') continue; const S = (a: number, b: number): [number, number] => e ? [r.len - b, r.len - a] : [a, b]
    if (K.corner === 'boards') slab(H, K.trim, r, ...S(-0.03, 0.13), y0, y1, -0.01, 0.03, T); else if (K.corner === 'flash') slab(H, K.trim, r, ...S(-0.015, 0.09), y0, y1, -0.005, 0.015, T)
    else if (K.corner === 'quoins') { const n = Math.max(1, Math.round((y1 - y0) / step)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) slab(H, K.stone, r, ...S(-0.028, (i + e) % 2 ? 0.44 : 0.26), y0 + i * h + 0.006, y0 + (i + 1) * h - 0.006, -0.01, 0.028, T) }
    else if (K.corner === 'logs') { const n = Math.floor((y1 - y0) / 0.3); for (let i = 0; i < n; i++) if ((i + e) % 2) { const y = y0 + (i + 0.5) * 0.3, a = place(r, e ? r.len - 0.02 : 0.02, y, -0.02), b = place(r, e ? r.len + 0.3 : -0.3, y, -0.02); stuff.tube(K.main, a, b, 0.14, { ...T, sides: 8 }); stuff.disc({ ...K.main, light: 1.25 }, b, [r.dx * (e ? 1 : -1), 0, r.dz * (e ? 1 : -1)], 0.14, T) } }
  }
  if (K.beam && (r.f || r.step || !K.upper)) framework(H, r, y0, y1); else if (K.rhythm) divided(H, r, y0, y1)
}
/** Divides a long wall: pillars, buttresses, seams between panels, or ribs. */
function divided(H: Outside, r: Front, y0: number, y1: number) {
  const { look: K, stuff } = H, kind = K.rhythm!, every = kind === 'seams' ? 1.5 : kind === 'ribs' ? 4 : kind === 'buttress' ? 4.6 : 4.2, n = Math.max(1, Math.round(r.len / every)), face = r.f && K.upper ? K.upper : K.main, high = y1 - y0
  if (kind === 'seams') { const dark = steel('#6d757a'); for (let i = 1; i < n; i++) { const s = r.len * i / n; if (free(r, s - 0.12, s + 0.12)) slab(H, dark, r, s - 0.012, s + 0.012, y0, y1, -0.01, 0.008, T) } if (high > 2) { let a = 0; const y = r.y + 1.35; for (const h of [...r.holes.filter((h) => h.y0 < y + 0.1 && h.y1 > y - 0.1), undefined]) { const b = h ? h.s0 - 0.12 : r.len; if (b - a > 0.2) slab(H, dark, r, a, b, y - 0.012, y + 0.012, -0.01, 0.007, T); if (h) a = h.s1 + 0.12 } } return }
  if (r.step || r.len < 3 || high < 1.6) return; const half = kind === 'buttress' ? 0.38 : kind === 'ribs' ? 0.2 : 0.24
  for (let i = kind === 'buttress' ? 1 : 0; i <= (kind === 'buttress' ? n - 1 : n); i++) {
    // An end pillar belongs to the corner; one that would stand before a window steps aside.
    const end = i === 0 ? r.left : i === n ? r.right : '', from = i === 0 ? half : i === n ? r.len - half : r.len * i / n; if (end && end !== 'out') continue; const s = [0, 0.35, -0.35, 0.7, -0.7].map((o) => from + o).find((s) => s > half - 0.01 && s < r.len - half + 0.01 && free(r, s - half - 0.16, s + half + 0.16)); if (s === undefined) continue
    if (kind === 'buttress') { if (r.f) continue; const t = Math.min(y0 + high * 0.72, y1 - 0.9), d = 0.62; stuff.prism(face, r, s - half, s + half, [[-0.02, r.y0], [d, r.y0], [d, y0 + (t - y0) * 0.45], [d * 0.62, y0 + (t - y0) * 0.45 + 0.32], [d * 0.62, t - 0.45], [-0.02, t]], { top: true }); H.block(r, s - half, s + half, r.y0, t, 0, d * 0.8) }
    else if (kind === 'ribs') { slab(H, K.trim, r, s - half, s + half, r.f ? r.y0 : r.y, y1, -0.02, 0.13, { ...T, round: 0.03 }) }
    else { const e = end ? 0.07 : 0; slab(H, face, r, s - half - (i ? 0 : e), s + half + (i === n ? e : 0), r.f ? r.y0 : r.y0, y1 - 0.02, -0.01, 0.1, T); slab(H, K.stone, r, s - half - 0.05, s + half + 0.05, y1 - 0.24, y1 - 0.08, -0.01, 0.15, T) }
  }
}
/** Posts, rails and braces of a timber house. */
function framework(H: Outside, r: Front, y0: number, y1: number) {
  const { look: { beam: B }, rng, stuff } = H, w = 0.17, d = 0.03, high = y1 - y0; if (high < 0.5 || !B) return; const holes = r.holes, clear = (a: number, b: number, lo = y0, hi = y1) => free(r, a - 0.1, b + 0.1, lo, hi)
  slab(H, B, r, -d, r.len + d, y1 - 0.16, y1, -0.01, d + 0.005, T); let a = 0; for (const h of [...holes.filter((h) => h.y0 < y0 + 0.1), undefined]) { const b = h ? h.s0 : r.len; if (b - a > 0.1) slab(H, B, r, a - (a ? 0 : d), b + (h ? 0 : d), y0 - 0.02, y0 + 0.15, -0.01, d + 0.008, T); if (h) a = h.s1 }
  const n = Math.max(1, Math.round(r.len / 1.25)), posts = new Set<number>([w / 2, r.len - w / 2]); for (let i = 1; i < n; i++) { const s = r.len * i / n; if (clear(s - w / 2, s + w / 2)) posts.add(s) } for (const h of holes) for (const s of [h.s0 - 0.12 - w / 2, h.s1 + 0.12 + w / 2]) if (s > w && s < r.len - w && ![...posts].some((p) => Math.abs(p - s) < w * 1.6)) posts.add(s)
  const list = [...posts].sort((p, q) => p - q), mid = y0 + high * (high > 2.2 ? 0.46 : 0.5); for (const s of list) slab(H, B, r, s - w / 2 - (s < w ? d : 0), s + w / 2 + (s > r.len - w ? d : 0), y0, y1, -0.01, d, T)
  for (let i = 0; i + 1 < list.length; i++) {
    const p = list[i] + w / 2, q = list[i + 1] - w / 2, end = i === 0 || i === list.length - 2; if (q - p < 0.25) continue; if (clear(p, q, mid - 0.1, mid + 0.1)) slab(H, B, r, p, q, mid - 0.07, mid + 0.07, -0.01, d - 0.005, T)
    if (q - p < 2 && clear(p, q) && (end || rng.chance(0.12))) { const up = i === 0 ? 1 : i === list.length - 2 ? -1 : rng.chance(0.5) ? 1 : -1, x = up > 0 ? [p, q] : [q, p]; if (end) stuff.beam(B, place(r, x[0], y0 + 0.1, 0.008), place(r, x[1], y1 - 0.12, 0.008), 0.14, 0.04, [r.nx, 0, r.nz], T); else for (const [u, v] of [[y0 + 0.1, mid], [mid, y1 - 0.12]]) { stuff.beam(B, place(r, p, u, 0.006), place(r, q, v, 0.006), 0.12, 0.04, [r.nx, 0, r.nz], T); stuff.beam(B, place(r, q, u, 0.006), place(r, p, v, 0.006), 0.12, 0.035, [r.nx, 0, r.nz], T) } }
  }
}
/** A door from outside: its frame, the step before it, and for the main one a roof on posts. */
export function doorway(H: Outside, r: Front, h: Hole, main: boolean): Wing | undefined {
  const { look: K, stuff } = H, c = K.casing, stone = c === 'stone', w = h.s1 - h.s0, mid = (h.s0 + h.s1) / 2, plain = h.top === 'flat', s = stone ? K.stone : c === 'timber' ? K.beam! : c === 'steel' ? K.frame : K.trim, t = stone ? 0.26 : c === 'steel' ? 0.09 : c === 'toy' ? 0.2 : 0.14, out = stone ? 0.06 : c === 'toy' ? 0.1 : 0.045
  if (plain) { const top = h.y1 + (stone ? 0.3 : 0.18); for (const [a, b] of [[h.s0 - t, h.s0], [h.s1, h.s1 + t]]) slab(H, s, r, a, b, r.y - 0.02, h.y1, -0.05, out); slab(H, s, r, h.s0 - t - 0.04, h.s1 + t + 0.04, h.y1, top, -0.05, out + 0.015); if (c !== 'steel') slab(H, s, r, h.s0 - t - 0.09, h.s1 + t + 0.09, top, top + (stone ? 0.07 : 0.05), -0.02, out + 0.075) } else rim(H, s, r, h, t, -0.05, out)
  // A ledge all round before the leaf, or one would see the lit room through the gap.
  if (h.cell.kind === 'door') { const d = -Math.max(0.02, H.l.skin.thick / 2 - 0.05); rim(H, s, r, { ...h, s0: h.s0 + 0.028, s1: h.s1 - 0.028, y1: h.y1 - 0.028 }, 0.028, d, d + 0.03); slab(H, K.stone, r, h.s0, h.s1, r.y - 0.01, r.y + 0.022, d - 0.01, 0.02) }
  lining(H, stone ? K.main : s, r, h, H.l.skin.thick / 2, K.stone)
  // Steps down to the ground, if there is any near.
  const [gx, , gz] = place(r, mid, 0, 1.2), ground = H.ground(gx, gz), drop = Math.min(3, Math.max(0, r.y - ground)), kind = main ? K.porch : 'none', deep = kind === 'porch' ? 1.75 : kind === 'portico' ? 2.3 : 0.95, wide = kind === 'porch' ? Math.max(2.5, w + 1.5) : kind === 'portico' ? Math.max(3.6, w + 2.2) : w + 0.7
  if (!r.f || drop < 2.9) { slab(H, kind === 'porch' && !stone ? K.deck : K.stone, r, mid - wide / 2, mid + wide / 2, ground - 0.3, r.y, -0.02, deep, { round: 0.015 }); H.block(r, mid - wide / 2, mid + wide / 2, ground - 0.3, r.y, 0, deep); const n = Math.floor(drop / 0.19); for (let i = 1; i <= n; i++) { const a = mid - w / 2 - 0.45, b = mid + w / 2 + 0.45, top = r.y - i * drop / (n + 1), d = deep + (i - 1) * 0.32; slab(H, K.stone, r, a, b, ground - 0.3, top, d, d + 0.32, { round: 0.015 }); H.block(r, a, b, ground - 0.3, top, d, d + 0.32) } }
  // A lamp tells from afar where the way in is: under the roof of a porch, or beside the door.
  const y = h.y1 + (stone ? 0.42 : 0.28), hang = kind === 'porch' || kind === 'portico', aside = h.s1 + t + 0.32 < r.len - 0.2 ? h.s1 + t + 0.32 : h.s0 - t - 0.32, lamp = (s: number) => H.lamps.push({ at: place(r, s, r.y + Math.min(2.05, h.y1 - r.y), 0.02), n: [r.nx, 0, r.nz], off: 0.02, hang: false, main }); if (hang) H.lamps.push({ at: place(r, mid, y + 0.02, deep * 0.5), n: [r.nx, 0, r.nz], off: deep * 0.5, hang, main }); else { lamp(aside); if (main && K.lamp === 'torch' && aside > mid && h.s0 - t - 0.32 > 0.2) lamp(h.s0 - t - 0.32) }
  if (kind === 'none') return; const box = (d: number, e: number): Wing => { const a = place(r, mid - e / 2, 0, 0), b = place(r, mid + e / 2, 0, d), back = r.nz < 0 ? 2 : r.nx > 0 ? 3 : r.nz > 0 ? 0 : 1; return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), y: y + (hang ? 0.12 : 0), axis: r.nx ? 0 : 1, rank: 9, by: [0, 1, 2, 3].map((e) => e === back ? 'wall' : 'open') } }, B = stone && kind === 'portico' ? K.stone : K.beam ?? K.trim
  // Words stand in front of all that: on the gable, not behind it.
  const pitch = clamp(K.roof.pitch, 0.45, 0.85), ridge = y + 0.3 + pitch * (w / 2 + t + 0.15); if (H.plated && !hang) H.board = { d: 1.52, y: y + 0.42 + 0.26, wide: w + t * 2 + 1.5, high: 0.52, top: true }; else H.board = kind === 'portico' ? { d: deep + 0.05, y: y + 0.38, wide: wide - 0.8, high: 0.42, top: true } : kind === 'porch' ? { d: deep + 0.25, y: y + 0.2, wide: wide + 0.1, high: 0.42, top: true } : r.y1 - ridge > 0.7 ? { d: 0.09, y: Math.min(r.y1 - 0.4, ridge + 0.36), wide: Math.min(5, r.len - 0.5), high: 0.62 } : { d: 1.12, y: y + 0.12, wide: w + t * 2 + 1.1, high: 0.4, top: true }
  if (kind === 'hood') { if (!H.plated) for (const e of [-1, 1]) { const x = mid + e * (w / 2 + t + 0.06), P = (v: number, d: number) => place(r, x, v, d); slab(H, B, r, x - 0.045, x + 0.045, y - 0.62, y, 0, 0.09, T); slab(H, B, r, x - 0.045, x + 0.045, y - 0.09, y, 0, 0.8, T); stuff.beam(B, P(y - 0.55, 0.06), P(y - 0.07, 0.68), 0.075, 0.09, [r.dx, 0, r.dz], T) } return H.plated ? box(1.5, w + t * 2 + 1.1) : box(0.85, w + t * 2 + 0.3) }
  const post = kind === 'portico' ? 0.17 : 0.07, xs = kind === 'portico' ? [-wide / 2 + 0.3, -w / 2 - 0.35, w / 2 + 0.35, wide / 2 - 0.3] : [-wide / 2 + 0.12, wide / 2 - 0.12], front = deep - 0.05
  for (const x of xs) {
    const p = (v: number) => place(r, mid + x, v, front - post); H.block(r, mid + x - post, mid + x + post, r.y, y, deep - post * 2, deep)
    if (kind === 'portico') { stuff.tube(B, p(r.y + 0.12), p(y - 0.1), post, { ...T, r2: post * 0.86, sides: 14 }); for (const [a, b, k] of [[r.y, r.y + 0.12, 1.3], [y - 0.12, y, 1.32]]) slab(H, B, r, mid + x - post * k, mid + x + post * k, a, b, front - post * (1 + k), front - post * (1 - k), T) }
    else { slab(H, B, r, mid + x - post, mid + x + post, r.y, y, front - post * 2, front, T); stuff.beam(B, p(y - 0.5), place(r, mid + x - Math.sign(x) * 0.42, y - 0.04, front - post), 0.06, 0.08, [r.nx, 0, r.nz], T) }
  }
  slab(H, B, r, mid - wide / 2 + 0.02, mid + wide / 2 - 0.02, y, y + 0.14, front - post * 2, deep - 0.04, T); for (const e of [-1, 1]) slab(H, B, r, mid + e * (wide / 2 - 0.12) - post, mid + e * (wide / 2 - 0.12) + post, y, y + 0.14, 0, deep - 0.1, T)
  if (kind === 'porch') for (const e of [-1, 1]) { const x = mid + e * (wide / 2 - 0.12), n = 8; for (const v of [0.18, 0.9]) slab(H, K.trim, r, x - 0.03, x + 0.03, r.y + v - 0.03, r.y + v + 0.03, 0, deep - 0.15); for (let i = 1; i < n; i++) slab(H, K.trim, r, x - 0.018, x + 0.018, r.y + 0.18, r.y + 0.9, (deep - 0.15) * i / n - 0.018, (deep - 0.15) * i / n + 0.018); H.block(r, x - 0.05, x + 0.05, r.y, r.y + 0.95, 0, deep - 0.1) }
  return box(deep - 0.02, wide)
}
