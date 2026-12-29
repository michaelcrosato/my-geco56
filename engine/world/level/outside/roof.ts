// Roofs over any plan: every wing gets slopes, gables or hips, and where wings meet they cut each other, which gives clean valleys. Flat ones have a parapet or battlements.
import { DIRS } from '../map'
import type { Surf } from '../surface'
import { hatch } from './extras'
import type { Outside } from './house'
import { paint, type ShapeName } from './looks'
import { area, cross, dot, facesOf, grown, holds, lines, outside, side, unit, type Face, type Side, type Solid, type V3 } from './solid'
import type { How, Stuff } from './stuff'
import { outline, type Box, type Plan, type Wing } from './wings'

export interface RoofLook {
  form: ShapeName
  /** Metres it rises on a metre, and the least that keeps the rain out. */ pitch: number; low: number
  /** Metres it rises at most, and how many times as high as the walls: what is wider ends in a flat top, or gets several roofs side by side. */ high: number; hat: number; wide: 'deck' | 'rows'
  /** How thick it is, and how far it stands out over walls and gables. */ thick: number; eave: number; verge: number
  cover: Surf; /** The boards at its edges, and what one sees from below. */ edge: Surf; under: Surf
  ridge: 'tiles' | 'roll' | 'sheet' | 'none'; cap: Surf; valley: Surf
  gutter?: Surf; rafters?: Surf
  /** Flat parts, and the wall round them. */ deck: Surf; parapet: { high: number; thick: number; s: Surf; cope: Surf; /** Battlements: how wide, how far apart, how high; and little arches of stone that carry them. */ merlon?: [w: number, gap: number, h: number]; corbels?: boolean }
}
/** A wing with its roof on. */
export interface Built { w: Wing; /** All of it, down to its eaves. */ skin: Solid; clips: Solid[]; /** A gable that stands in a wall: what it takes from the eaves before that. */ brow: Solid[]; pitch: number; rise: number; /** What it was asked to rise at most. */ most: number; thick: number; L: RoofLook; under: Side[]; walls: Side[]; /** It stands on a slope, and its own walls reach down to here; its window looks out of this side. */ foot?: number; front?: number }

/** The inner side of a roof, over the ceilings. */ const ATTIC = paint('#1c1612')
const at = (e: number, q: number, h: number): V3 => [DIRS[e][0] * q, h, DIRS[e][1] * q]
/** How far out a side of a box lies, seen its way. */
export const edgeOf = (w: Box, e: number) => e === 0 ? -w.z0 : e === 1 ? w.x1 : e === 2 ? w.z1 : -w.x0
const upright = (tag: string, e: number, q: number) => side(tag, [DIRS[e][0], 0, DIRS[e][1]], at(e, q, 0))
const slope = (tag: string, e: number, q: number, h: number, p: number) => side(tag, [DIRS[e][0] * p, 1, DIRS[e][1] * p], at(e, q, h))
const flat = (tag: string, y: number, up = 1) => side(tag, [0, up, 0], [0, y, 0])
/** So far do eaves go on beside a gable: reed is round at its edge, and one would look in beside it. */ const inset = (thick: number) => thick > 0.28 ? 0.24 : 0
const spanOf = (w: Wing) => w.axis ? w.x1 - w.x0 : w.z1 - w.z0

/** Several roofs side by side where one would be too wide. */
export function rowsOf(w: Wing, L: RoofLook): Wing[] {
  const span = spanOf(w), saw = L.form === 'saw', most = 2 * L.high / L.low; if (w.lean !== undefined || !saw && (L.wide !== 'rows' || span <= most)) return [w]
  const n = saw ? Math.max(1, Math.round(span / 5.2)) : Math.ceil(span / (most * 0.9)), d = span / n, lo = w.axis ? 3 : 0, hi = w.axis ? 1 : 2
  return Array.from({ length: n }, (_, i) => { const q: Wing = { ...w, by: w.by.slice(), ...(saw ? { lean: hi, saw: true } : {}) }; if (w.axis) { q.x0 = w.x0 + i * d; q.x1 = q.x0 + d } else { q.z0 = w.z0 + i * d; q.z1 = q.z0 + d } if (i) q.by[lo] = 'house'; if (i < n - 1) q.by[hi] = 'house'; return q })
}
/** All roofs of a house are alike steep, as far as the widest of its main ones allows: then their faces go on into each other. */
export function steepness(wings: Wing[], L: RoofLook, most: (w: Wing) => number): number {
  let p = L.pitch, size = 0; for (const w of wings) { const a = (w.x1 - w.x0) * (w.z1 - w.z0); if (w.lean !== undefined || a < size * 0.7) continue; size = Math.max(size, a); p = Math.min(L.pitch, Math.max(L.low, most(w) / (spanOf(w) / 2))) } return p
}
/** What stands over the middle of a wing. most: metres it may rise. */
export function raise(w: Wing, L: RoofLook, most = L.high, steep = Math.max(L.low, Math.min(L.pitch, most / (spanOf(w) / 2)))): Built {
  const T = L.thick, y = w.y, ends = w.axis ? [0, 2] : [1, 3], sides = w.axis ? [1, 3] : [0, 2], span = spanOf(w), lean = w.lean !== undefined, run = lean ? span : span / 2, form = lean ? 'gables' : L.form, vault = form === 'vault', every = form === 'hips' || form === 'mansard'
  // Steep at the foot and flat above: how high the steep part is.
  const knee = form === 'mansard' || form === 'barn' ? { p: form === 'barn' ? 1.9 : 2.7, q: form === 'barn' ? 0.55 : 0.4, h: Math.min(2.5, most * 0.62, run * 0.42 * (form === 'barn' ? 1.9 : 2.7)) } : undefined; if (knee && form === 'barn') knee.q = Math.min(knee.q, Math.max(0.2, (most * 1.15 - knee.h) / (run - knee.h / knee.p))) /* a wide barn has a flatter ridge, not a deck */
  const pitch = knee ? knee.p : lean ? Math.min(L.pitch, most / run) : steep
  const full = knee ? knee.h + (run - knee.h / knee.p) * knee.q : pitch * run, rise = Math.min(most * 1.15, full), capped = full > most * 1.15 + 1e-3, eave = knee ? Math.min(0.26, L.eave) : L.eave, cover: Side[] = [], under: Side[] = [], limit: Side[] = [], slopes: number[] = []
  const falls = (e: number) => {
    const q = edgeOf(w, e); slopes.push(e); limit.push(upright('eave', e, q + (vault ? Math.min(eave, 0.12) : eave)))
    if (vault) for (let i = 0; i < 5; i++) { const a = 0.22 + i * 0.29, p = Math.cos(a) / run / (Math.sin(a) / rise), x = q - run * (1 - Math.cos(a)), h = y + rise * Math.sin(a); cover.push(slope('round', e, x, h + T, p)); under.push(slope('under', e, x, h, p)) }
    else {
      cover.push(slope('cover', e, q, y + T, pitch)); under.push(slope('under', e, q, y, pitch)); if (knee) { const k = q - knee.h / knee.p; cover.push(slope('cover', e, k, y + T + knee.h, knee.q)); under.push(slope('under', e, k, y + knee.h, knee.q)) }
      if (T > 0.28) { const g = q + eave; cover.push(slope('round', e, g - 0.2, y + T - pitch * (eave - 0.2), pitch + 1.1), slope('round', e, g - 0.07, y + T - pitch * (eave - 0.2) - 0.13 * (pitch + 1.1), pitch + 4)) } // reed is cut round at its lower edge
    }
  }
  for (const e of sides) if (!lean || e === w.lean) falls(e); else limit.push(upright('in', e, edgeOf(w, e) + (w.saw ? 0.12 : 0)))
  for (const e of ends) {
    const q = edgeOf(w, e); if (w.by[e] !== 'open') { limit.push(upright('in', e, q)); continue } if (every && !lean) { falls(e); continue }
    if (form === 'half' && rise > 1.4) { const h = rise * 0.62; cover.push(slope('cover', e, q, y + T + h, pitch * 1.15)); under.push(slope('under', e, q, y + h, pitch * 1.15)) }
    limit.push(upright('verge', e, q + (vault ? 0.12 : lean ? 0.15 : L.verge)))
    if (T > 0.28) for (const s of sides) if (!lean || s === w.lean) { const c = cover.find((c) => c.tag === 'cover' && dot(c.n, [DIRS[s][0], 0, DIRS[s][1]]) > 0.2)!, g = at(s, edgeOf(w, s), y + T), o = at(e, q + L.verge - 0.16, 0); cover.push(side('round', [c.n[0] + DIRS[e][0] * 0.9, c.n[1], c.n[2] + DIRS[e][1] * 0.9], [g[0] + o[0], g[1], g[2] + o[2]])) }
  }
  if (capped) { cover.push(flat('deck', y + T + rise)); under.push(flat('under', y + rise)) }
  const walls = [0, 1, 2, 3].map((e) => upright(w.saw && e === (w.lean! + 2) % 4 ? 'glass' : ends.includes(e) && (lean || w.by[e] === 'open' && !slopes.includes(e)) ? 'gable' : 'in', e, edgeOf(w, e)))
  // What it takes away from the roofs beside it: all below its own cover, but under its eaves only as much as it is thick.
  const low = y - eave * pitch - 0.03, clips: Solid[] = [[...cover, ...walls]], back = (e: number) => upright('in', (e + 2) % 4, -edgeOf(w, e)); for (const e of slopes) clips.push([...cover, ...limit, back(e), flat('in', low, -1)])
  for (const s of limit) if (s.tag === 'verge') { const e = DIRS.findIndex(([a, b]) => s.n[0] === a && s.n[2] === b); for (const u of under) clips.push([...cover, ...limit, back(e), { n: [-u.n[0], -u.n[1], -u.n[2]], d: -u.d + 0.02, tag: 'in' }]) }
  const brow: Solid[] = []; if (w.rank === 2) for (const e of ends) if (w.by[e] === 'open') brow.push([upright('in', e, edgeOf(w, e) + 1), upright('in', (e + 2) % 4, -edgeOf(w, e) + 0.01), ...sides.map((s) => upright('in', s, edgeOf(w, s) - inset(T))), flat('in', y - 0.7, -1)]) // eaves end where a gable stands in the wall
  return { w, skin: [...cover, ...limit], clips, brow, pitch, rise, most, thick: T, L, under, walls }
}
/** How high a roof lies over a place, or -Infinity beside it. */
export const heightOver = (all: Built[], x: number, z: number): number => { let h = -Infinity; for (const b of all) { let y = Infinity, ok = true; for (const s of b.skin) if (Math.abs(s.n[1]) < 1e-6) { if (s.n[0] * x + s.n[2] * z > s.d) { ok = false; break } } else y = Math.min(y, (s.d - s.n[0] * x - s.n[2] * z) / s.n[1]); if (ok) h = Math.max(h, y) } return h }
export type Seam = { a: V3; b: V3; kind: 'ridge' | 'hip' | 'valley' | 'eave' | 'verge' | 'deck'; /** The faces it lies between. */ n: V3; m: V3; of: Built }
/** A piece of roof as it lies there. */
export interface Lying { p: V3[]; n: V3; of: Built }

const near = (a: Box, b: Box) => a.x0 - 1.5 < b.x1 && b.x0 - 1.5 < a.x1 && a.z0 - 1.5 < b.z1 && b.z0 - 1.5 < a.z1
/** The solids of the others that may take something away from one of them, and whether they come before it. */
const cutters = (all: Built[], i: number) => all.flatMap((q, j) => j === i || !near(all[i].w, q.w) ? [] : [...q.clips, ...all[i].w.rank === 9 ? [] : q.brow].map((S) => ({ S, before: j < i })))
/** What of a face is left. Where two roofs share a plane the first one keeps it, and a gable that stands in a wall of the house below stays: only another gable may take its place. */
const left = (p: V3[], n: V3, others: { S: Solid; before: boolean }[], gable = false): V3[][] => {
  const d = dot(n, p[0]), same = (s: Side) => dot(s.n, n) > 0.9999 && Math.abs(s.d - d) < 5e-3; return outside(p, others.map(({ S, before }) => S.some(same) ? S.map((s) => same(s) ? { ...s, d: gable && s.tag !== 'gable' ? s.d - 0.01 : d + (before ? 2e-3 : 0) } : s) : S))
}

/** Draws the roofs, and gives back the lines where their faces meet, and what lies open to the sky. bare: only what one sees from above. */
export function pitched(H: Outside, all: Built[], bare = false): { seams: Seam[]; lying: Lying[] } {
  const { stuff } = H, seams: Seam[] = [], lying: Lying[] = [], T: How = { top: true }
  all.forEach((b, i) => {
    const { under, walls, L, w } = b, others = cutters(all, i), solids = others.map((o) => o.S), faces = facesOf(b.skin), vault = L.form === 'vault' && w.lean === undefined, run = spanOf(w) / 2, mid = w.axis ? (w.x0 + w.x1) / 2 : (w.z0 + w.z1) / 2
    const soft = (p: V3): V3 => { const o = (w.axis ? p[0] : p[2]) - mid, h = Math.max(0.05, p[1] - w.y - b.thick), r = b.rise * b.rise; return unit(w.axis ? [o / (run * run), h / r, 0] : [0, h / r, o / (run * run)]) }
    for (const f of faces) {
      const cover = f.tag === 'cover' || f.tag === 'round' || f.tag === 'deck', rest = left(f.p, f.n, others)
      if (!cover) { if (f.tag !== 'in') for (const p of rest.flatMap((q) => outside(q, [under]))) stuff.face(p, f.n, L.thick > 0.28 ? L.cover : L.edge, T); continue }
      for (const p of rest) { stuff.face(p, f.n, f.tag === 'deck' ? L.deck : L.cover, T, vault && f.tag === 'round' ? soft : undefined); if (f.tag !== 'round') lying.push({ p, n: f.n, of: b }) } if (f.tag === 'round' && vault) continue
      meet(f, b, solids, seams); for (const p of rest) valleys(p, f, all, i, seams)
    }
    if (bare) return
    // From below: what stands out over the walls, and all of a porch. Over the rooms it is dark, for where a gable meets the eaves one may look in under the tiles.
    const porch = w.rank === 9, down = (n: V3): V3 => [-n[0], -n[1], -n[2]], box = walls.map((s) => ({ ...s, d: s.d - 0.01 })); for (const f of facesOf([...under, ...b.skin.filter((s) => Math.abs(s.n[1]) < 1e-6)])) if (f.tag === 'under') for (const p of left(f.p, f.n, porch ? others : [{ S: box, before: false }, ...others])) stuff.face(p, down(f.n), L.under, T)
    if (!porch) for (const f of facesOf([...under, ...walls])) if (f.tag === 'under') stuff.face(f.p, down(f.n), ATTIC, T)
    // Gables, as high as the roof.
    for (const f of facesOf([...under, ...walls, flat('in', w.y - 0.02, -1)])) if (f.tag === 'gable' || f.tag === 'glass') {
      for (const p of left(f.p, f.n, others, true)) { stuff.face(p, f.n, H.gable, T); if (porch) stuff.face(p.map((q): V3 => [q[0] - f.n[0] * 0.03, q[1], q[2] - f.n[2] * 0.03]), down(f.n), L.under, T) } if (f.tag === 'glass') H.skylight(f, w, b.rise); else if (w.lean === undefined && w.rank !== 9 && b.foot === undefined) peek(H, b, f, solids)
    }
    if (b.foot !== undefined) cheeks(H, b, solids); else if (w.rank === 2) for (const m of all) if (m.w.rank < 2 && m.w.lean === undefined && near(m.w, w)) ends(H, b, m)
  }); return { seams, lying }
}
/** Eaves that end at a gable in the wall are closed there, or one would look into them. */
function ends(H: Outside, { w, thick }: Built, m: Built) {
  const e = w.axis ? w.by[0] === 'open' ? 0 : 2 : w.by[1] === 'open' ? 1 : 3, low = m.under.find((u) => u.n[0] * DIRS[e][0] + u.n[2] * DIRS[e][1] > 0.1); if (!low || Math.abs(edgeOf(m.w, e) - edgeOf(w, e)) > 0.01) return
  for (const s of w.axis ? [1, 3] : [0, 2]) for (const f of facesOf([...m.skin, { n: [-low.n[0], -low.n[1], -low.n[2]], d: -low.d, tag: 'in' }, upright('in', (e + 2) % 4, -edgeOf(w, e)), side('cap', [-DIRS[s][0], 0, -DIRS[s][1]], at(s, edgeOf(w, s) - inset(thick), 0))])) if (f.tag === 'cap') H.stuff.face(f.p, f.n, m.L.thick > 0.28 ? m.L.cover : m.L.edge, { top: true })
}
/** The lines in which a face of a roof ends: ridges, hips, eaves and verges. */
function meet(f: Face, b: Built, others: Solid[], seams: Seam[]) {
  f.p.forEach((p, k) => {
    const q = f.p[(k + 1) % f.p.length], s = b.skin.findIndex((s, j) => j !== f.i && Math.abs(dot(s.n, p) - s.d) < 1e-4 && Math.abs(dot(s.n, q) - s.d) < 1e-4); if (s < 0) return; const o = b.skin[s]
    const kind = o.tag === 'cover' ? f.tag === 'cover' && s > f.i && dot(o.n, f.n) < 0.93 ? Math.abs(p[1] - q[1]) < 1e-3 ? 'ridge' : 'hip' : undefined : o.tag === 'deck' || o.tag === 'eave' || o.tag === 'verge' ? o.tag : undefined
    if (kind && !(f.tag === 'deck' && kind !== 'eave')) for (const [a, e] of lines(p, q, kind === 'hip' ? others.map((s) => grown(s, 2e-3)) : others)) seams.push({ a, b: e, kind, n: f.n, m: o.n, of: b })
  })
}
/** Where a face runs into one of the roofs before it. */
function valleys(p: V3[], f: Face, all: Built[], i: number, seams: Seam[]) {
  p.forEach((a, k) => {
    const e = p[(k + 1) % p.length], m: V3 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2]; if (Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]) < 0.05) return
    for (let j = 0; j < i; j++) { const { skin } = all[j]; if (skin.some((s) => dot(s.n, f.n) > 0.9999 && Math.abs(dot(s.n, m) - s.d) < 4e-3) /* one goes on into the other */) continue; for (const s of skin) if ((s.tag === 'cover' || s.tag === 'round') && Math.abs(dot(s.n, a) - s.d) < 4e-3 && Math.abs(dot(s.n, e) - s.d) < 4e-3 && holds(skin, m, 5e-3) && dot(s.n, f.n) < 0.97) { seams.push({ a, b: e, kind: 'valley', n: f.n, m: s.n, of: all[i] }); return } }
  })
}
/** The window up in a gable, if there is room for one. */
function peek(H: Outside, { w }: Built, f: Face, others: Solid[]) {
  const { eye } = H.look, xz = f.p.map((p) => f.n[0] ? p[2] : p[0]), high = Math.max(...f.p.map((p) => p[1])) - w.y, wide = Math.max(...xz) - Math.min(...xz); if (eye === 'none' || high < 1.7 || wide < 2.6) return
  const round = eye === 'round', a = round ? Math.min(0.55, high * 0.17) : Math.min(eye === 'hatch' ? 0.7 : 0.42, wide * 0.1), h = round ? a : Math.min(eye === 'hatch' ? 0.8 : 0.62, high * 0.22), c: V3 = [f.n[0] ? f.p[0][0] : (w.x0 + w.x1) / 2, w.y + high * (eye === 'hatch' ? 0.34 : 0.4), f.n[2] ? f.p[0][2] : (w.z0 + w.z1) / 2]
  if (![[0, h * 1.5], [0, -h * 1.5], [a * 1.6, 0], [-a * 1.6, 0]].some(([o, v]) => others.some((s) => holds(s, [c[0] + (f.n[0] ? f.n[0] * 0.05 : o), c[1] + v, c[2] + (f.n[2] ? f.n[2] * 0.05 : o)])))) eye === 'hatch' ? hatch(H, c, f.n, a, h) : H.eye(c, f.n, a, h, round)
}
/** The walls of a dormer, and its window. */
function cheeks(H: Outside, { w, foot, front }: Built, others: Solid[]) {
  for (let e = 0; e < 4; e++) if (w.by[e] === 'open') {
    const n: V3 = [DIRS[e][0], 0, DIRS[e][1]], q = edgeOf(w, e), c = at(e, q, 0), t: V3 = [n[2], 0, -n[0]], half = (e % 2 ? w.z1 - w.z0 : w.x1 - w.x0) / 2, m = e % 2 ? (w.z0 + w.z1) / 2 : (w.x0 + w.x1) / 2, P = (o: number, y: number): V3 => [c[0] + (e % 2 ? 0 : m) + t[0] * o, y, c[2] + (e % 2 ? m : 0) + t[2] * o]
    for (const p of outside([P(-half, foot!), P(half, foot!), P(half, w.y), P(-half, w.y)], others)) H.stuff.face(p, n, H.gable, { top: true }); if (e === front) H.eye([P(0, 0)[0], w.y - 0.42, P(0, 0)[2]], n, half - 0.24, 0.42, false)
  }
}
/** What lies on ridges, hips, valleys and eaves. */
export function seamed(H: Outside, seams: Seam[]) {
  const { stuff } = H, T: How = { top: true }, on = (p: V3, q: V3, t: number, n?: V3, k = 0): V3 => [p[0] + (q[0] - p[0]) * t + (n?.[0] ?? 0) * k, p[1] + (q[1] - p[1]) * t + (n?.[1] ?? 0) * k, p[2] + (q[2] - p[2]) * t + (n?.[2] ?? 0) * k]
  for (const s of seams) {
    const { L, pitch } = s.of, l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]), up = unit([s.n[0] + s.m[0], s.n[1] + s.m[1], s.n[2] + s.m[2]]), t = unit([s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]]), down = (n: V3, o: V3): V3 => { const d = cross(n, t); return dot(d, o) > 0 ? d : [-d[0], -d[1], -d[2]] }
    /** A strip along the line on the face n, w wide, k over it. */
    const strip = (n: V3, d: V3, w: number, k: number, S: Surf) => { const [a, b] = [on(s.a, s.b, 0, n, k), on(s.a, s.b, 1, n, k)]; stuff.face([a, b, [b[0] + d[0] * w, b[1] + d[1] * w, b[2] + d[2] * w], [a[0] + d[0] * w, a[1] + d[1] * w, a[2] + d[2] * w]], n, S, T) }
    if (s.kind === 'ridge' || s.kind === 'hip') {
      if (L.ridge === 'tiles') { const n = Math.max(1, Math.round(l / 0.42)), [p, q] = s.a[1] <= s.b[1] ? [s.a, s.b] : [s.b, s.a]; for (let i = 0; i < n; i++) stuff.tube(L.cap, on(p, q, i / n, up, -0.045), on(p, q, Math.min(1, (i + 1.12) / n), up, -0.045), 0.135, { ...T, r2: 0.118, from: -1.5, to: 1.5, sides: 5, up }) }
      else if (L.ridge === 'roll') for (const n of [s.n, s.m]) scallops(stuff, s, n, down(n, [0, -1, 0]), L.cap, l) // the thicker cap of a reed roof, cut to points
      else if (L.ridge === 'sheet') for (const n of [s.n, s.m]) strip(n, down(n, [0, -1, 0]), 0.2, 0.025, L.cap)
    } else if (s.kind === 'valley' && H.roof.ridge !== 'roll') { strip(s.n, down(s.n, s.m), 0.13, 0.012, L.valley); strip(s.m, down(s.m, s.n), 0.13, 0.012, L.valley) }
    else if (s.kind === 'verge' && L.thick < 0.28 && L.thick > 0.1) { const k = Math.min(0.4, 0.07 / l), up = s.b[1] > s.a[1]; stuff.beam(L.cap, on(s.a, s.b, up ? 0 : k, s.m, 0.012), on(s.a, s.b, up ? 1 - k : 1, s.m, 0.012), 0.07, 0.07, s.n, T) } // the last row of tiles stands out over its board, up to the ridge
    else if (s.kind === 'eave' && l > 0.3) {
      const o = s.m, g = 0.065; if (L.gutter) { const a: V3 = [s.a[0] + o[0] * g, s.a[1] - 0.07, s.a[2] + o[2] * g], b: V3 = [s.b[0] + o[0] * g, s.b[1] - 0.07, s.b[2] + o[2] * g]; stuff.tube(L.gutter, a, b, g, { ...T, from: 1.57, to: 4.71, sides: 5 }); stuff.tube(L.gutter, a, b, g * 0.9, { ...T, from: 1.57, to: 4.71, sides: 4, inside: true }) }
      if (L.rafters && pitch < 1.6) { const n = Math.max(1, Math.round(l / 0.62)), out = L.eave + 0.04; for (let i = 0; i <= n; i++) { const e = on(s.a, s.b, (i + 0.5) / (n + 1)), h = e[1] - s.of.thick - 0.055; stuff.beam(L.rafters, [e[0] - o[0] * 0.06, h + pitch * 0.06, e[2] - o[2] * 0.06], [e[0] - o[0] * out, h + pitch * out, e[2] - o[2] * out], 0.075, 0.11, [0, 1, 0], { top: true, fine: true }) } }
    }
  }
}
function scallops(stuff: Stuff, s: Seam, n: V3, d: V3, S: Surf, l: number) {
  const N = Math.max(2, Math.round(l / 0.42)), T: How = { top: true }, w = (i: number) => 0.52 + (i % 2 ? 0.16 : 0), P = (i: number): V3 => [0, 1, 2].map((k) => s.a[k] + (s.b[k] - s.a[k]) * i / N + n[k] * 0.07) as V3, off = (p: V3, w: number, h = 0): V3 => [0, 1, 2].map((k) => p[k] + d[k] * w - n[k] * h) as V3
  for (let i = 0; i < N; i++) { const [a, b] = [P(i), P(i + 1)], [c, e] = [off(b, w(i + 1)), off(a, w(i))]; stuff.face([a, b, c, e], n, S, T); stuff.face([e, c, off(c, 0, 0.08), off(e, 0, 0.08)], d, S, T) }
}
/** What years do to a roof: here and there tiles have slipped, and one sees battens and the dark below them. Reed only gets thin. */
export function aged(H: Outside, lying: Lying[]) {
  const { stuff, rng, wear } = H, T: How = { top: true, fine: true }; if (wear < 0.35) return
  for (const { p, n, of: { L, w } } of lying) {
    if (w.rank === 9 || n[1] > 0.98) continue; const u = unit(cross([0, 1, 0], n)), v = cross(n, u), size = Math.hypot(...area(p)) / 2, reed = L.thick > 0.28, within = (q: V3) => { let s = 0; return p.every((a, i) => { const b = p[(i + 1) % p.length], c = dot(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [q[0] - a[0], q[1] - a[1], q[2] - a[2]]), n); s ||= Math.sign(c); return c * s > 0 }) }
    for (let i = Math.floor(size * (wear - 0.25) * 0.09 + rng.next()); i > 0; i--) {
      const a = p[0], k = rng.int(1, p.length - 2), b = p[k], c = p[k + 1], [s, t] = [Math.sqrt(rng.next()), rng.next()], m = [0, 1, 2].map((e) => a[e] * (1 - s) + b[e] * s * (1 - t) + c[e] * s * t) as V3, wide = rng.range(0.4, 1.1), rows = rng.int(1, 3), at = (x: number, y: number, o: number): V3 => [0, 1, 2].map((e) => m[e] + u[e] * x + v[e] * y + n[e] * o) as V3
      const steps = Array.from({ length: rows }, (_, r) => ({ y: (r - rows / 2) * 0.3, x: rng.range(-0.2, 0.2), w: wide * rng.range(0.55, 1) })); if (!steps.every((q) => [[-1, -0.05], [1, -0.05], [1, 0.35], [-1, 0.35]].every(([e, h]) => within(at(q.x + e * q.w / 2, q.y + h, 0))))) continue
      for (const q of steps) { const strip = (y0: number, y1: number, o: number, S: Surf) => stuff.face([at(q.x - q.w / 2, q.y + y0, o), at(q.x + q.w / 2, q.y + y0, o), at(q.x + q.w / 2, q.y + y1, o), at(q.x - q.w / 2, q.y + y1, o)], n, S, T); strip(0, 0.3, 0.02, reed ? { ...L.cover, light: 0.55 } : paint('#17120e')); if (!reed) strip(0.1, 0.17, 0.028, paint('#6a5542')) }
    }
  }
}
/** A flat roof over squares of a plan, with a parapet along its free edges. */
export function flatRoof(H: Outside, P: Plan, on: (k: number) => boolean, y: number, boxes: Box[], rail?: number) {
  const { stuff, roof: L, rng, wear } = H, T: How = { top: true }, Q = rail ? { ...L.parapet, high: rail, merlon: undefined, corbels: false } : L.parapet, white = H.look.snow, top = white ?? Q.cope, cap = white ? 0.13 : 0.08, S = stuff.sheet(white ?? L.deck, T); for (const b of boxes) S.slab(b.x0, b.z0, b.x1, b.z1, y + (white ? 0.12 : 0.02), true); if (!Q.high) return
  for (const r of outline(P, (own, off) => !on(own) || off >= 0 && (on(off) || P.over[off] || P.top[off] > y + 0.05) ? false : '')) {
    const t = Q.thick, o = Q.merlon || Q.corbels ? 0.14 : 0, h = y + Q.high; H.block(r, 0, r.len, y, h, -t, o); stuff.sweep(Q.s, r, [[-t, y], [-t, h], [o, h], [o, y - (o ? 0.32 : 0.02)], ...(o ? [[-0.02, y - 0.5] as [number, number]] : [])], { ...T, ends: true }); if (!Q.merlon) { stuff.sweep(top, r, [[-t - 0.05, h], [-t - 0.05, h + cap], [o + 0.05, h + cap], [o + 0.05, h], [o, h]], { ...T, ends: true }); continue }
    const [w, gap, mh] = Q.merlon, yaw = Math.atan2(r.nx, r.nz), place = (s: number, d: number): [number, number] => [r.x + r.dx * s + r.nx * d, r.z + r.dz * s + r.nz * d], n = Math.max(1, Math.round((r.len + gap) / (w + gap))), step = (r.len + gap + (r.left === 'out' ? o : 0) + (r.right === 'out' ? o : 0)) / n, from = r.left === 'out' ? -o : 0
    for (let i = 0; i < n; i++) { const m = from + i * step + (step - gap) / 2, lost = wear > 0.45 && rng.chance((wear - 0.35) * 0.7), k = lost ? rng.range(0.1, 0.5) : 1, [x, z] = place(m, (o - t) / 2); if (k > 0.2) { H.block(r, m - (step - gap) / 2, m + (step - gap) / 2, h, h + mh * k, -t, o); stuff.box(Q.s, step - gap, mh * k, t + o, x, h + mh * k / 2, z, { ...T, yaw }); if (k === 1 || white) stuff.box(top, step - gap + 0.08, cap, t + o + 0.08, x, h + mh * k + cap / 2, z, { ...T, yaw }) } }
    if (Q.corbels) { const c = Math.max(1, Math.round(r.len / 0.7)); for (let i = 0; i < c; i++) { const [x, z] = place((i + 0.5) * r.len / c, o / 2 - 0.02); stuff.box(Q.cope, 0.2, 0.34, o + 0.06, x, y - 0.44, z, { ...T, yaw }) } }
  }
}
