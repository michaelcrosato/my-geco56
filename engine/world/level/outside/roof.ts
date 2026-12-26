// Roofs over any plan: every wing gets slopes, gables or hips, and where wings meet they cut each other, which gives clean valleys. Flat ones have a parapet or battlements.
import { DIRS } from '../map'
import type { Surf } from '../surface'
import type { Outside } from './house'
import { cross, dot, facesOf, grown, holds, lines, outside, side, unit, type Side, type Solid, type V3 } from './solid'
import type { How, Stuff } from './stuff'
import { outline, type Box, type Plan, type Wing } from './wings'

export interface RoofLook {
  form: 'gables' | 'hips' | 'half' | 'vault' | 'flat'
  /** Metres it rises on a metre, and the least that keeps the rain out. */ pitch: number; low: number
  /** Metres it rises at most, and how many times as high as the walls: what is wider ends in a flat top, or gets several roofs side by side. */ high: number; hat: number; wide: 'deck' | 'rows'
  /** How thick it is, and how far it stands out over walls and gables. */ thick: number; eave: number; verge: number
  cover: Surf; /** The boards at its edges, and what one sees from below. */ edge: Surf; under: Surf
  ridge: 'tiles' | 'roll' | 'sheet' | 'none'; cap: Surf; valley: Surf
  gutter?: Surf; rafters?: Surf
  /** Flat parts, and the wall round them. */ deck: Surf; parapet: { high: number; thick: number; s: Surf; cope: Surf; /** Battlements: how wide, how far apart, how high; and little arches of stone that carry them. */ merlon?: [w: number, gap: number, h: number]; corbels?: boolean }
}
/** A wing with its roof on. */
export interface Built { w: Wing; /** All of it, down to its eaves. */ skin: Solid; /** Without what stands out over the walls. */ body: Solid; clips: Solid[]; pitch: number; rise: number; thick: number; L: RoofLook; under: Side[]; walls: Side[]; /** It stands on a slope, and its own walls reach down to here; its window looks out of this side. */ foot?: number; front?: number }

const at = (e: number, q: number, h: number): V3 => [DIRS[e][0] * q, h, DIRS[e][1] * q]
/** How far out a side of a box lies, seen its way. */
export const edgeOf = (w: Box, e: number) => e === 0 ? -w.z0 : e === 1 ? w.x1 : e === 2 ? w.z1 : -w.x0
const upright = (tag: string, e: number, q: number) => side(tag, [DIRS[e][0], 0, DIRS[e][1]], at(e, q, 0))
const slope = (tag: string, e: number, q: number, h: number, p: number) => side(tag, [DIRS[e][0] * p, 1, DIRS[e][1] * p], at(e, q, h))
const flat = (tag: string, y: number, up = 1) => side(tag, [0, up, 0], [0, y, 0])

/** Several roofs side by side where one would be too wide. */
export function rowsOf(w: Wing, L: RoofLook): Wing[] {
  const span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, most = 2 * L.high / L.low; if (L.wide !== 'rows' || span <= most || w.lean !== undefined) return [w]; const n = Math.ceil(span / (most * 0.9)), d = span / n
  return Array.from({ length: n }, (_, i) => { const q = { ...w, by: w.by.slice() }, lo = w.axis ? 3 : 0, hi = w.axis ? 1 : 2; if (w.axis) { q.x0 = w.x0 + i * d; q.x1 = q.x0 + d } else { q.z0 = w.z0 + i * d; q.z1 = q.z0 + d } if (i) q.by[lo] = 'house'; if (i < n - 1) q.by[hi] = 'house'; return q })
}
/** All roofs of a house are alike steep, as far as the widest of its main ones allows: then their faces go on into each other. */
export function steepness(wings: Wing[], L: RoofLook, most: (w: Wing) => number): number {
  let p = L.pitch, size = 0; for (const w of wings) { const a = (w.x1 - w.x0) * (w.z1 - w.z0); if (w.lean !== undefined || a < size * 0.7) continue; size = Math.max(size, a); p = Math.min(L.pitch, Math.max(L.low, most(w) / ((w.axis ? w.x1 - w.x0 : w.z1 - w.z0) / 2))) } return p
}
/** What stands over the middle of a wing. most: metres it may rise. */
export function raise(w: Wing, L: RoofLook, most = L.high, steep = Math.max(L.low, Math.min(L.pitch, most / ((w.axis ? w.x1 - w.x0 : w.z1 - w.z0) / 2)))): Built {
  const T = L.thick, y = w.y, ends = w.axis ? [0, 2] : [1, 3], sides = w.axis ? [1, 3] : [0, 2], span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, lean = w.lean !== undefined, run = lean ? span : span / 2, pitch = lean ? Math.min(L.pitch, most / run) : steep, rise = Math.min(most * 1.15, pitch * run), cap = pitch * run > most * 1.15 + 1e-3
  const cover: Side[] = [], under: Side[] = [], limit: Side[] = [], walls: Side[] = [], eave = L.eave, tag = L.form === 'vault' ? 'round' : 'cover', slopes: number[] = []
  const falls = (e: number) => { const q = edgeOf(w, e); slopes.push(e); if (L.form === 'vault' && !lean) for (let i = 0; i < 5; i++) { const a = 0.22 + i * 0.29, p = Math.cos(a) / run / (Math.sin(a) / rise), x = q - run * (1 - Math.cos(a)), h = y + rise * Math.sin(a); cover.push(slope('round', e, x, h + T, p)); under.push(slope('under', e, x, h, p)) } else { cover.push(slope(tag, e, q, y + T, pitch)); under.push(slope('under', e, q, y, pitch)); if (T > 0.28) { const g = q + eave; cover.push(slope('round', e, g - 0.2, y + T - pitch * (eave - 0.2), pitch + 1.1), slope('round', e, g - 0.07, y + T - pitch * (eave - 0.2) - 0.13 * (pitch + 1.1), pitch + 4)) } } limit.push(upright('eave', e, q + (L.form === 'vault' ? Math.min(eave, 0.12) : eave))) }
  for (const e of sides) if (!lean || e === w.lean) falls(e); else limit.push(upright('in', e, edgeOf(w, e)))
  for (const e of ends) {
    const by = w.by[e], q = edgeOf(w, e), open = by === 'open'; if (!open) { limit.push(upright('in', e, q)); continue }
    if (L.form === 'hips' && !lean) { falls(e); continue } if (L.form === 'half' && !lean && rise > 1.4) { const h = rise * 0.62; cover.push(slope(tag, e, q, y + T + h, pitch * 1.15)); under.push(slope('under', e, q, y + h, pitch * 1.15)) }
    limit.push(upright('verge', e, q + (L.form === 'vault' ? 0.12 : lean ? 0.15 : L.verge))); if (T > 0.28) for (const s of sides) if (!lean || s === w.lean) { const c = cover.find((c) => c.tag === tag && dot(c.n, [DIRS[s][0], 0, DIRS[s][1]]) > 0.2)!, n = unit([c.n[0] + DIRS[e][0] * 0.9, c.n[1], c.n[2] + DIRS[e][1] * 0.9]), g = at(s, edgeOf(w, s), y + T), o = at(e, q + L.verge - 0.16, 0); cover.push(side('round', n, [g[0] + o[0], g[1], g[2] + o[2]])) }
  }
  if (cap) { cover.push(flat('deck', y + T + rise)); under.push(flat('under', y + rise)) }
  for (let e = 0; e < 4; e++) walls.push(upright(ends.includes(e) && w.by[e] === 'open' && !slopes.includes(e) || lean && ends.includes(e) ? 'gable' : 'in', e, edgeOf(w, e)))
  const low = Math.min(...slopes.map(() => y - eave * pitch)) - 0.03, body = [...cover, ...walls], clips: Solid[] = [body]
  for (const e of slopes) clips.push([...cover, ...limit, upright('in', (e + 2) % 4, -edgeOf(w, e)), flat('in', low, -1)])
  for (const s of limit) if (s.tag === 'verge') { const e = DIRS.findIndex(([a, b]) => s.n[0] === a && s.n[2] === b); for (const u of under) if (u.tag === 'under') clips.push([...cover, ...limit, upright('in', (e + 2) % 4, -edgeOf(w, e)), { n: [-u.n[0], -u.n[1], -u.n[2]], d: -u.d + 0.02, tag: 'in' }]) }
  if (w.rank === 2) for (const e of ends) if (w.by[e] === 'open') clips.push([upright('in', e, edgeOf(w, e) + 1), upright('in', (e + 2) % 4, -edgeOf(w, e) + 0.01), ...sides.map((s) => upright('in', s, edgeOf(w, s))), flat('in', y - 0.7, -1)]) // eaves end where a gable stands in the wall
  return { w, skin: [...cover, ...limit], body, clips, pitch, rise, thick: T, L, under, walls }
}
/** How high a roof lies over a place, or -Infinity beside it. */
export const heightOver = (all: Built[], x: number, z: number): number => { let h = -Infinity; for (const b of all) { let y = Infinity, ok = true; for (const s of b.skin) if (Math.abs(s.n[1]) < 1e-6) { if (s.n[0] * x + s.n[2] * z > s.d) { ok = false; break } } else y = Math.min(y, (s.d - s.n[0] * x - s.n[2] * z) / s.n[1]); if (ok) h = Math.max(h, y) } return h }
export type Seam = { a: V3; b: V3; kind: 'ridge' | 'hip' | 'valley' | 'eave' | 'verge' | 'deck'; /** The faces it lies between. */ n: V3; m: V3; of: Built }

/** Draws the roofs, and gives back the lines where their faces meet. */
export function pitched(H: Outside, all: Built[]): Seam[] {
  const { stuff } = H, seams: Seam[] = [], T: How = { top: true }, near = (a: Box, b: Box) => a.x0 - 1.5 < b.x1 && b.x0 - 1.5 < a.x1 && a.z0 - 1.5 < b.z1 && b.z0 - 1.5 < a.z1
  all.forEach((b, i) => {
    const { under, walls, L } = b, others = all.flatMap((q, j) => j === i || !near(b.w, q.w) ? [] : q.clips.map((s) => j < i ? grown(s, 2e-3) : s)), on = all.flatMap((q, j) => j === i || !near(b.w, q.w) ? [] : q.clips.map((s) => grown(s, 2e-3))), w = b.w, F = facesOf(b.skin), run = (w.axis ? w.x1 - w.x0 : w.z1 - w.z0) / 2, mid = w.axis ? (w.x0 + w.x1) / 2 : (w.z0 + w.z1) / 2
    const vault = (p: V3): V3 => { const o = (w.axis ? p[0] : p[2]) - mid, h = Math.max(0.05, p[1] - w.y - b.thick), n = unit(w.axis ? [o / (run * run), h / (b.rise * b.rise), 0] : [0, h / (b.rise * b.rise), o / (run * run)]); return n }
    for (const f of F) {
      const cover = f.tag === 'cover' || f.tag === 'round' || f.tag === 'deck', rest = outside(f.p, others)
      if (cover) for (const p of rest) stuff.face(p, f.n, f.tag === 'deck' ? L.deck : L.cover, T, L.form === 'vault' && f.tag === 'round' ? vault : undefined)
      else if (f.tag !== 'in') for (const p of rest.flatMap((q) => outside(q, [under]))) stuff.face(p, f.n, L.thick > 0.28 ? L.cover : L.edge, T)
      if (!cover || f.tag === 'round' && L.form === 'vault') continue
      f.p.forEach((p, k) => { // its edges
        const q = f.p[(k + 1) % f.p.length], s = b.skin.findIndex((s, j) => j !== f.i && Math.abs(dot(s.n, p) - s.d) < 1e-4 && Math.abs(dot(s.n, q) - s.d) < 1e-4); if (s < 0) return; const o = b.skin[s], kind = o.tag === 'cover' ? f.tag === 'cover' && s > f.i && dot(o.n, f.n) < 0.93 ? Math.abs(p[1] - q[1]) < 1e-3 ? 'ridge' : 'hip' : undefined : o.tag === 'deck' ? 'deck' : o.tag === 'eave' ? 'eave' : o.tag === 'verge' ? 'verge' : undefined
        if (kind && !(f.tag === 'deck' && kind !== 'eave')) for (const [a, e] of lines(p, q, kind === 'hip' ? on : others)) seams.push({ a, b: e, kind, n: f.n, m: o.n, of: b })
      })
      for (const p of rest) p.forEach((a, k) => { const e = p[(k + 1) % p.length], m: V3 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2]; if (Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]) < 0.05) return; for (let j = 0; j < i; j++) if (!all[j].skin.some((s) => dot(s.n, f.n) > 0.9999 && Math.abs(dot(s.n, m) - s.d) < 4e-3) /* one goes on into the other */) for (const s of all[j].skin) if ((s.tag === 'cover' || s.tag === 'round') && Math.abs(dot(s.n, a) - s.d) < 4e-3 && Math.abs(dot(s.n, e) - s.d) < 4e-3 && holds(all[j].skin, m, 5e-3) && dot(s.n, f.n) < 0.97) { seams.push({ a, b: e, kind: 'valley', n: f.n, m: s.n, of: b }); return } })
    }
    // From below: what stands out over the walls.
    const box = walls.map((s) => ({ ...s, d: s.d - 0.01 })); for (const f of facesOf([...under, ...b.skin.filter((s) => Math.abs(s.n[1]) < 1e-6)])) if (f.tag === 'under') for (const p of outside(f.p, [box, ...others])) stuff.face([...p].reverse(), [-f.n[0], -f.n[1], -f.n[2]], L.under, T)
    // Gables, as high as the roof.
    for (const f of facesOf([...under, ...walls, flat('in', w.y - 0.02, -1)])) if (f.tag === 'gable') {
      for (const p of outside(f.p, others)) stuff.face(p, f.n, H.gable, T); const top = Math.max(...f.p.map((p) => p[1])), high = top - w.y, wide = Math.max(...f.p.map((p) => p[0] + p[2])) - Math.min(...f.p.map((p) => p[0] + p[2])); if (high < 1.7 || wide < 2.6 || w.lean !== undefined || w.rank === 9) continue
      const round = H.look.eye === 'round', a = round ? Math.min(0.5, high * 0.17) : Math.min(0.42, wide * 0.1), h = round ? a : Math.min(0.62, high * 0.22), c: V3 = [f.n[0] ? f.p[0][0] : (w.x0 + w.x1) / 2, w.y + high * 0.4, f.n[2] ? f.p[0][2] : (w.z0 + w.z1) / 2]; if (H.look.eye !== 'none' && ![[0, h * 1.5], [0, -h * 1.5], [a * 1.6, 0], [-a * 1.6, 0]].some(([o, v]) => others.some((s) => holds(s, [c[0] + (f.n[0] ? f.n[0] * 0.05 : o), c[1] + v, c[2] + (f.n[2] ? f.n[2] * 0.05 : o)])))) H.eye(c, f.n, a, h, round)
    }
    // The walls of a dormer, and its window.
    if (b.foot !== undefined) for (let e = 0; e < 4; e++) if (w.by[e] === 'open') {
      const n: V3 = [DIRS[e][0], 0, DIRS[e][1]], q = edgeOf(w, e), c = at(e, q, 0), t: V3 = [n[2], 0, -n[0]], half = (e % 2 ? w.z1 - w.z0 : w.x1 - w.x0) / 2, m = e % 2 ? (w.z0 + w.z1) / 2 : (w.x0 + w.x1) / 2, P = (o: number, y: number): V3 => [c[0] + (e % 2 ? 0 : m) + t[0] * o, y, c[2] + (e % 2 ? m : 0) + t[2] * o]
      for (const p of outside([P(-half, b.foot), P(half, b.foot), P(half, w.y), P(-half, w.y)], others)) stuff.face(p, n, H.gable, T); if (e === b.front) H.eye([P(0, 0)[0], w.y - 0.42, P(0, 0)[2]], n, half - 0.24, 0.42, false)
    }
  }); return seams
}
/** What lies on ridges, hips, valleys and eaves. */
export function seamed(H: Outside, seams: Seam[]) {
  const { stuff } = H, T: How = { top: true }, len = (s: Seam) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]), on = (p: V3, q: V3, t: number, n?: V3, k = 0): V3 => [p[0] + (q[0] - p[0]) * t + (n?.[0] ?? 0) * k, p[1] + (q[1] - p[1]) * t + (n?.[1] ?? 0) * k, p[2] + (q[2] - p[2]) * t + (n?.[2] ?? 0) * k]
  for (const s of seams) {
    const { L } = s.of, l = len(s), up = unit([s.n[0] + s.m[0], s.n[1] + s.m[1], s.n[2] + s.m[2]]), t = unit([s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]]), down = (n: V3, o: V3): V3 => { const d = cross(n, t); return dot(d, o) > 0 ? d : [-d[0], -d[1], -d[2]] }
    if (s.kind === 'ridge' || s.kind === 'hip') {
      if (L.ridge === 'tiles') { const n = Math.max(1, Math.round(l / 0.42)); for (let i = 0; i < n; i++) { const [p, q] = s.a[1] <= s.b[1] ? [s.a, s.b] : [s.b, s.a], a = on(p, q, i / n, up, -0.045), b = on(p, q, Math.min(1, (i + 1.12) / n), up, -0.045); stuff.tube(L.cap, a, b, 0.135, { ...T, r2: 0.118, from: -1.5, to: 1.5, sides: 5, up }) } }
      else if (L.ridge === 'roll') { const N = Math.max(2, Math.round(l / 0.42)); for (const n of [s.n, s.m]) { const d = down(n, n === s.n ? [-s.m[0], 0, -s.m[2]] : [-s.n[0], 0, -s.n[2]]), dn: V3 = dot(d, [0, 1, 0]) > 0 ? [-d[0], -d[1], -d[2]] : d; for (let i = 0; i < N; i++) { const w = (k: number) => 0.52 + (k % 2 ? 0.16 : 0), a = on(s.a, s.b, i / N, n, 0.07), b = on(s.a, s.b, (i + 1) / N, n, 0.07), off = (p: V3, k: number, h = 0): V3 => [p[0] + dn[0] * k - n[0] * h, p[1] + dn[1] * k - n[1] * h, p[2] + dn[2] * k - n[2] * h], q = [a, b, off(b, w(i + 1)), off(a, w(i))], front = dot(cross([q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]), n) > 0; stuff.face(front ? q : [...q].reverse(), n, L.cap, T); const e = [off(a, w(i)), off(b, w(i + 1)), off(b, w(i + 1), 0.08), off(a, w(i), 0.08)], m = unit(dn); stuff.face(front ? [...e].reverse() : e, m, L.cap, T) } } }
      else if (L.ridge === 'sheet') for (const n of [s.n, s.m]) { const d = down(n, [0, -1, 0]), q = [on(s.a, s.b, 0, n, 0.025), on(s.a, s.b, 1, n, 0.025)], w = 0.2, e: V3[] = [q[0], q[1], [q[1][0] + d[0] * w, q[1][1] + d[1] * w, q[1][2] + d[2] * w], [q[0][0] + d[0] * w, q[0][1] + d[1] * w, q[0][2] + d[2] * w]], front = dot(cross([e[1][0] - e[0][0], e[1][1] - e[0][1], e[1][2] - e[0][2]], [e[2][0] - e[0][0], e[2][1] - e[0][1], e[2][2] - e[0][2]]), n) > 0; stuff.face(front ? e : [...e].reverse(), n, L.cap, T) }
    } else if (s.kind === 'valley' && L.ridge !== 'roll') for (const [n, o] of [[s.n, s.m], [s.m, s.n]] as const) { const d = down(n, o), w = 0.13, q: V3[] = [on(s.a, s.b, 0, n, 0.012), on(s.a, s.b, 1, n, 0.012), [s.b[0] + d[0] * w + n[0] * 0.012, s.b[1] + d[1] * w + n[1] * 0.012, s.b[2] + d[2] * w + n[2] * 0.012], [s.a[0] + d[0] * w + n[0] * 0.012, s.a[1] + d[1] * w + n[1] * 0.012, s.a[2] + d[2] * w + n[2] * 0.012]], front = dot(cross([q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]), n) > 0; stuff.face(front ? q : [...q].reverse(), n, L.valley, T) }
    else if (s.kind === 'eave' && l > 0.3) {
      const o = s.m, g = 0.065; if (L.gutter) { const a: V3 = [s.a[0] + o[0] * g, s.a[1] - 0.07, s.a[2] + o[2] * g], b: V3 = [s.b[0] + o[0] * g, s.b[1] - 0.07, s.b[2] + o[2] * g]; stuff.tube(L.gutter, a, b, g, { ...T, from: 1.57, to: 4.71, sides: 5 }); stuff.tube(L.gutter, a, b, g * 0.9, { ...T, from: 1.57, to: 4.71, sides: 4, inside: true }) }
      if (L.rafters) { const n = Math.max(1, Math.round(l / 0.62)), out = L.eave + 0.04, p = s.of.pitch; for (let i = 0; i <= n; i++) { const e = on(s.a, s.b, (i + 0.5) / (n + 1)), h = e[1] - s.of.thick - 0.055; stuff.beam(L.rafters, [e[0] - o[0] * 0.06, h + p * 0.06, e[2] - o[2] * 0.06], [e[0] - o[0] * out, h + p * out, e[2] - o[2] * out], 0.075, 0.11, [0, 1, 0], { top: true, fine: true }) } }
    }
  }
}
/** A flat roof over squares of a plan, with a parapet along its free edges. */
export function flatRoof(H: Outside, P: Plan, on: (k: number) => boolean, y: number, boxes: Box[], rail?: number) {
  const { stuff, roof: L, rng, wear } = H, T: How = { top: true }, Q = rail ? { ...L.parapet, high: rail, merlon: undefined, corbels: false } : L.parapet, S = stuff.sheet(L.deck, T); for (const b of boxes) S.slab(b.x0, b.z0, b.x1, b.z1, y + 0.02, true); if (!Q.high) return
  for (const r of outline(P, on, (off) => off >= 0 && P.over[off] ? false : off >= 0 && P.top[off] > P.top[0] ? 'x' : '')) {
    const t = Q.thick, o = Q.merlon || Q.corbels ? 0.14 : 0, h = y + Q.high; stuff.sweep(Q.s, r, [[-t, y], [-t, h], [o, h], [o, y - (o ? 0.32 : 0.02)], ...(o ? [[-0.02, y - 0.5] as [number, number]] : [])], T); if (!Q.merlon) { stuff.sweep(Q.cope, r, [[-t - 0.05, h], [-t - 0.05, h + 0.09], [o + 0.05, h + 0.09], [o + 0.05, h], [o, h]], T); continue }
    const [w, gap, mh] = Q.merlon, yaw = Math.atan2(r.nx, r.nz), place = (s: number, d: number): [number, number] => [r.x + r.dx * s + r.nx * d, r.z + r.dz * s + r.nz * d], n = Math.max(1, Math.round((r.len + gap) / (w + gap))), step = (r.len + gap + (r.left === 'out' ? o : 0) + (r.right === 'out' ? o : 0)) / n, from = r.left === 'out' ? -o : 0
    for (let i = 0; i < n; i++) { const m = from + i * step + (step - gap) / 2, lost = wear > 0.45 && rng.chance((wear - 0.35) * 0.7), k = lost ? rng.range(0.1, 0.5) : 1, [x, z] = place(m, (o - t) / 2); if (k > 0.2) { stuff.box(Q.s, step - gap, mh * k, t + o, x, h + mh * k / 2, z, { ...T, yaw, round: 0.03 }); if (k === 1) stuff.box(Q.cope, step - gap + 0.08, 0.08, t + o + 0.08, x, h + mh + 0.04, z, { ...T, yaw, round: 0.02 }) } }
    if (Q.corbels) { const c = Math.max(1, Math.round(r.len / 0.7)); for (let i = 0; i < c; i++) { const [x, z] = place((i + 0.5) * r.len / c, o / 2 - 0.02); stuff.box(Q.cope, 0.2, 0.34, o + 0.06, x, y - 0.44, z, { ...T, yaw, round: 0.03 }) } }
  }
}
