// Architecture that only one kind of house has: the columns of a temple, the gate of a castle, the crosses of a chapel, the masts and collars of a station, the nose and engines of a ship.
import type { Surf } from '../surface'
import { place, slab, type Front } from './fronts'
import type { Outside } from './house'
import { paint, steel } from './looks'
import { edgeOf, type Built } from './roof'
import { DIRS } from '../map'
import { facesOf, side, type V3 } from './solid'
import type { How } from './stuff'

const T: How = { top: true }, DARK = steel('#1d2023'), IRON = steel('#26282a'), ZINC = steel('#8d9396')
/** Ends of a roof that show a gable: the middle of its ridge there, and which way it looks. */
const gables = (H: Outside) => H.roofs.filter((b) => b.w.rank < 2 && b.w.lean === undefined).flatMap((b) => (b.w.axis ? [0, 2] : [1, 3]).filter((e) => b.w.by[e] === 'open').map((e) => ({ b, e, n: [DIRS[e][0], 0, DIRS[e][1]] as V3, ridge: ridgeOf(b, e) })))
const ridgeOf = ({ w, rise, thick, L }: Built, e: number): V3 => { const q = edgeOf(w, e) + (L.form === 'half' ? -1 : L.verge), y = w.y + thick + rise; return e % 2 ? [DIRS[e][0] * q, y, (w.z0 + w.z1) / 2] : [(w.x0 + w.x1) / 2, y, DIRS[e][1] * q] }

/** Dresses a house as its kind asks for. */
export function dressed(H: Outside) {
  const { look: K } = H; if (K.kind === 'temple') temple(H); else if (K.kind === 'chapel') chapel(H); else if (K.kind === 'base') base(H); else if (K.kind === 'ship') ship(H); if (K.roof.parapet.merlon && K.towers) gate(H); if (K.roof.form === 'saw') stack(H)
}

// ---- of stone ----
/** Columns all round under the eaves, on a floor with steps, and a gable of stone over those in front. */
function temple(H: Outside) {
  const { stuff, look: K, l, roof: R } = H, d = R.eave - 0.45, y = l.origin.y, eave = (b: Built) => b.w.y - R.eave * b.pitch, top = Math.min(...H.roofs.map(eave)) + 0.22, low = top - 0.72, r1 = 0.36, corner = (e: string, q: number) => e === 'out' ? -q : e === 'in' ? q : 0
  for (const r of H.fronts) {
    if (r.f || r.step) continue; stuff.sweep(K.stone, r, [[0, y - 0.002], [d + 0.6, y - 0.002], [d + 0.6, y - 0.17], [d + 0.95, y - 0.17], [d + 0.95, y - 0.34], [d + 1.3, y - 0.34], [d + 1.3, r.y0]]); for (const [q, h] of [[0.6, 0], [0.95, 0.17], [1.3, 0.34]]) H.block(r, corner(r.left, d + q), r.len - corner(r.right, d + q), r.y0, y - h - 0.002, 0, d + q)
    stuff.sweep(K.stone, r, [[d + 0.3, top], [d + 0.3, low], [d - 0.3, low], [d - 0.3, top]], T); stuff.sweep(K.main, r, [[d + 0.24, low + 0.02], [d + 0.36, low + 0.02], [d + 0.36, low - 0.08], [d + 0.24, low - 0.08]], T)
    // Columns stand at the corners and as even as the doors between them allow.
    const a = corner(r.left, d), b = r.len - corner(r.right, d), n = Math.max(1, Math.round((b - a) / 2.7)); for (let i = r.left === 'out' ? 0 : 1; i < n + (r.right === 'on' ? 1 : 0); i++) {
      const s = a + (b - a) * i / n; if (r.holes.some((h) => h.cell && h.cell.kind !== 'window' && Math.abs(s - (h.s0 + h.s1) / 2) < (h.s1 - h.s0) / 2 + r1 + 0.1)) continue; const p = (v: number) => place(r, s, v, d), [x, , z] = p(0); if (H.taken(x, z)) continue
      stuff.tube(K.stone, p(y + 0.16), p(low - 0.34), r1, { ...T, sides: 14, r2: r1 * 0.84 }); stuff.tube(K.stone, p(low - 0.34), p(low - 0.18), r1 * 0.84, { ...T, sides: 14, r2: r1 * 1.3 }); for (const [h0, h1, k] of [[y, y + 0.16, 1.35], [low - 0.18, low - 0.06, 1.4]]) slab(H, K.stone, r, s - r1 * k, s + r1 * k, h0, h1, d - r1 * k, d + r1 * k, T); H.drum(x, z, r1, y, low)
    }
  }
  // The gable over the columns: a face to both sides, with a round shield in it.
  for (const { b, e, n } of gables(H)) { const { w } = b, q = edgeOf(w, e) + R.verge - 0.2, sides = w.axis ? [1, 3] : [0, 2]; for (const o of [0, -0.22]) for (const f of facesOf([...b.under, side('ped', n, [n[0] * (q + o), 0, n[2] * (q + o)]), side('in', [0, -1, 0], [0, top - 0.05, 0]), ...sides.map((s) => side('in', [DIRS[s][0], 0, DIRS[s][1]], [DIRS[s][0] * (edgeOf(w, s) + d), 0, DIRS[s][1] * (edgeOf(w, s) + d)]))])) if (f.tag === 'ped') stuff.face(f.p, o ? [-n[0], 0, -n[2]] : n, K.main, T); const c: V3 = [w.axis ? (w.x0 + w.x1) / 2 : n[0] * q, top + b.rise * 0.42, w.axis ? n[2] * q : (w.z0 + w.z1) / 2], o = (k: number): V3 => [c[0] + n[0] * k, c[1], c[2] + n[2] * k], r = b.rise * 0.2; if (r > 0.25) { stuff.tube(K.stone, o(0), o(0.09), r, { ...T, sides: 20 }); stuff.disc(K.stone, o(0.09), n, r, T); stuff.disc(K.leaf, o(0.1), n, r * 0.72, T) } }
  for (const { ridge: [x, y, z] } of gables(H)) { stuff.box(K.stone, 0.5, 0.22, 0.5, x, y + 0.08, z, T); stuff.tube(K.stone, [x, y + 0.18, z], [x, y + 0.85, z], 0.2, { ...T, sides: 8, r2: 0.03 }) }
}
/** Crosses on its gables, a little tower with a bell on the ridge, and a deep portal. */
function chapel(H: Outside) {
  const { stuff, look: K, main } = H, cross = ([x, y, z]: V3, n: V3, k: number) => { const yaw = Math.atan2(n[0], n[2]); stuff.box(K.stone, 0.42 * k, 0.24 * k, 0.3 * k, x, y + 0.1 * k, z, { ...T, yaw }); stuff.box(K.stone, 0.15 * k, 1.25 * k, 0.13 * k, x, y + 0.8 * k, z, { ...T, yaw }); stuff.box(K.stone, 0.72 * k, 0.15 * k, 0.13 * k, x, y + 0.98 * k, z, { ...T, yaw }) }
  const ends = gables(H).filter(({ b }) => b.L.form === 'gables'); for (const { ridge, n } of ends) cross(ridge, n, 1)
  // The bell hangs over the gable nearest to the door, or else over the first one.
  const near = main ? place(main.r, main.s, 0, 0) : undefined, best = near ? [...ends].sort((a, b) => Math.hypot(a.ridge[0] - near[0], a.ridge[2] - near[2]) - Math.hypot(b.ridge[0] - near[0], b.ridge[2] - near[2]))[0] : ends[0]
  if (best) { const { ridge, n } = best, [x, y, z] = [ridge[0] - n[0] * 2.4, ridge[1], ridge[2] - n[2] * 2.4], w = 0.72; stuff.box(K.main, w * 2, 1.3, w * 2, x, y + 0.1, z, T); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) stuff.box(K.stone, 0.24, 1.25, 0.24, x + a * (w - 0.12), y + 1.35, z + c * (w - 0.12), T); stuff.box(K.stone, w * 2 + 0.2, 0.16, w * 2 + 0.2, x, y + 0.75, z, T); stuff.box(K.stone, w * 2 + 0.24, 0.2, w * 2 + 0.24, x, y + 2.05, z, T); stuff.tube(H.roof.cover, [x, y + 2.12, z], [x, y + 4.3, z], w * 1.62, { ...T, sides: 4, r2: 0.03, from: Math.PI / 4, to: Math.PI * 2.25 }); stuff.tube(steel('#8a6a34'), [x, y + 1.05, z], [x, y + 1.7, z], 0.36, { ...T, sides: 12, r2: 0.14 }); cross([x, y + 4.2, z], n, 0.7) }
  if (main) portal(H, main.r, main.s, main.w, main.y, 0.75)
}
/** A doorway that stands out from the wall under a steep little gable of stone. */
function portal(H: Outside, r: Front, s: number, w: number, top: number, d: number) {
  const { stuff, look: K } = H, a = w / 2 + 0.62, y = top + 0.5; H.board = { d: d + 0.05, y: y - 0.21, wide: a * 2 - 0.12, high: 0.36, top: true }; for (const e of [-1, 1]) { const m = s + e * (w / 2 + 0.36); slab(H, K.stone, r, m - 0.27, m + 0.27, r.y0, y, 0, d, T); slab(H, K.stone, r, m - 0.33, m + 0.33, r.y, r.y + 0.35, 0, d + 0.06, T); H.block(r, m - 0.27, m + 0.27, r.y, y, 0, d) }
  slab(H, K.stone, r, s - a, s + a, y - 0.42, y, 0, d, T); const P = (q: number, v: number, o: number) => place(r, q, v, o), h = Math.min(a * 1.15, r.y1 - y - 0.05); if (h < 0.4) return
  for (const o of [d]) stuff.face([P(s - a, y, o), P(s + a, y, o), P(s, y + h, o)], [r.nx, 0, r.nz], K.main, T); for (const e of [-1, 1]) { const l = Math.hypot(a, h), n: V3 = [r.dx * e * h / l, a / l, r.dz * e * h / l]; stuff.face([P(s + e * (a + 0.1), y - 0.1 * h / a, 0), P(s + e * (a + 0.1), y - 0.1 * h / a, d + 0.12), P(s, y + h, d + 0.12), P(s, y + h, 0)], n, H.roof.form === 'flat' ? K.stone : H.roof.cover, T); stuff.beam(K.stone, P(s + e * (a + 0.1), y - 0.1 * h / a - 0.02, d + 0.07), P(s, y + h - 0.02, d + 0.07), 0.14, 0.14, n, T) }
}
/** Two stout towers beside the way in, a deep arch between them, and cloth in the colours of the house. */
function gate(H: Outside) {
  const { stuff, look: K, main, roof: { parapet: Q } } = H; if (!main) return; const { r, s, w, y } = main, half = w / 2 + 0.55, wide = 1.5, d = 1.15, top = r.y1 + Q.high + 0.9, room = s - half - wide > 0.1 && s + half + wide < r.len - 0.1 && r.holes.every((h) => !h.cell || h.cell.kind !== 'window' || h.s1 < s - half - wide || h.s0 > s + half + wide); if (!room) { portal(H, r, s, w, y, 0.6); return }
  const teeth = (a: number, b: number, v: number, d0: number, d1: number) => { const n = Math.max(2, Math.round((b - a) / 0.75)); for (let i = 0; i < n; i++) if (i % 2 === 0 || n === 2) slab(H, K.main, r, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, v, v + 0.62, d0, d1, T) }
  for (const e of [-1, 1]) { const m = s + e * (half + wide / 2), a = m - wide / 2, b = m + wide / 2; slab(H, K.main, r, a, b, r.y0, top, -0.35, d, T); if (K.base) slab(H, K.base, r, a - 0.12, b + 0.12, r.y0, r.y + K.foot, -0.1, d + 0.12, T); slab(H, Q.cope, r, a - 0.1, b + 0.1, top - 0.42, top - 0.2, -0.45, d + 0.1, T); slab(H, K.main, r, a - 0.1, b + 0.1, top - 0.2, top + 0.12, -0.45, d + 0.1, T); teeth(a - 0.1, b + 0.1, top + 0.12, d - 0.2, d + 0.1); teeth(a - 0.1, b + 0.1, top + 0.12, -0.45, -0.15); H.block(r, a, b, r.y0, top, -0.35, d)
    slab(H, DARK, r, m - 0.07, m + 0.07, r.y + 1.7, r.y + 2.7, d - 0.02, d + 0.012, T); slab(H, DARK, r, m - 0.2, m + 0.2, r.y + 2.2, r.y + 2.34, d - 0.02, d + 0.012, T); if (r.y1 - r.y > 4) cloth(H, r, m, r.y + 3.1, Math.min(top - 0.6, r.y + 5.6), d + 0.05) }
  // Torches on the towers, a lantern under the arch.
  const n: V3 = [r.nx, 0, r.nz], v = Math.min(y + 0.75, r.y1 - 0.4), others = H.lamps.filter((l) => !l.main); H.lamps.length = 0; H.lamps.push(...others, { at: place(r, s, v - 0.14, 0.5), n, off: 0.5, hang: true, main: true }, ...[-1, 1].map((e) => ({ at: place(r, s + e * (half + 0.3), r.y + 2.1, d), n, off: d, hang: false, main: false })))
  // The arch between them carries a gallery, on which a name may stand; its underside is dark.
  H.board = { d: d - 0.18, y: Math.min(v + 0.42, r.y1 + Q.high - 0.3), wide: half * 2 - 0.1, high: 0.5, top: true }
  slab(H, K.main, r, s - half, s + half, v, r.y1 + Q.high + 0.1, 0, d - 0.25, T); slab(H, Q.cope, r, s - half, s + half, v - 0.14, v, 0, d - 0.2, T); teeth(s - half, s + half, r.y1 + Q.high + 0.1, d - 0.5, d - 0.25); for (let i = 0; i < 5; i++) { const q = s + (i - 2) * w / 5; slab(H, IRON, r, q - 0.025, q + 0.025, v - 0.62, v - 0.1, 0.28, 0.33, T); stuff.beam(IRON, place(r, q, v - 0.62, 0.305), place(r, q, v - 0.76, 0.305), 0.03, 0.03, [r.nx, 0, r.nz], T) } slab(H, IRON, r, s - half, s + half, v - 0.42, v - 0.37, 0.28, 0.33, T)
}
/** A long banner with a lozenge, on a rod. */
function cloth(H: Outside, r: Front, s: number, y0: number, y1: number, d: number) {
  const { stuff, look: K } = H, w = 0.42, P = (q: number, v: number, o = 0): V3 => place(r, s + q, v, d + o), N: V3 = [r.nx, 0, r.nz], C = paint(K.banner), m = (y0 + y1) / 2 + 0.25; slab(H, IRON, r, s - w - 0.1, s + w + 0.1, y1, y1 + 0.05, d - 0.03, d + 0.03, T); stuff.face([P(-w, y1), P(w, y1), P(w, y0 + 0.35), P(0, y0), P(-w, y0 + 0.35)], N, C, T); stuff.face([P(0, m + 0.48, 0.006), P(0.27, m, 0.006), P(0, m - 0.48, 0.006), P(-0.27, m, 0.006)], N, paint('#e8dcb8'), T); stuff.face([P(0, m + 0.26, 0.012), P(0.14, m, 0.012), P(0, m - 0.26, 0.012), P(-0.14, m, 0.012)], N, C, T)
}

// ---- of metal ----
const LAMP: Surf = { tint: '#ff4a30', glow: '#ff3a20', power: 2.4 }
/** A mast with stays, a dish and a red lamp on top. */
function mast(H: Outside, x: number, z: number, y: number, high: number) {
  const { stuff } = H; stuff.tube(ZINC, [x, y - 0.2, z], [x, y + high, z], 0.05, { ...T, sides: 6, r2: 0.025 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; stuff.tube(IRON, [x, y + high * 0.72, z], [x + Math.sin(a) * high * 0.22, H.high(x + Math.sin(a) * high * 0.22, z + Math.cos(a) * high * 0.22) > -Infinity ? H.high(x + Math.sin(a) * high * 0.22, z + Math.cos(a) * high * 0.22) : y, z + Math.cos(a) * high * 0.22], 0.012, { ...T, sides: 4 }) }
  for (const [k, w] of [[0.55, 0.9], [0.68, 0.7], [0.8, 0.5]]) stuff.box(ZINC, w, 0.03, 0.03, x, y + high * k, z, { ...T, yaw: 0.6 }); stuff.lump(LAMP, [x, y + high + 0.05, z], 0.07, 0, T)
}
function dish(H: Outside, x: number, z: number, y: number, r: number, yaw: number) {
  const { stuff, look: K } = H, n: V3 = [Math.sin(yaw) * 0.8, 0.6, Math.cos(yaw) * 0.8], c: V3 = [x, y + r + 0.35, z], at = (k: number): V3 => [c[0] + n[0] * k, c[1] + n[1] * k, c[2] + n[2] * k]; stuff.tube(ZINC, [x, y - 0.1, z], [x, y + r + 0.2, z], 0.09, { ...T, sides: 8 }); stuff.box(ZINC, 0.5, 0.16, 0.5, x, y + 0.06, z, T)
  for (const [a, b, p, q] of [[-0.12, 0.02, 0.3, 0.68], [0.02, 0.2, 0.68, 1]]) { stuff.tube(K.frame, at(a * r * 2), at(b * r * 2), p * r, { ...T, sides: 16, r2: q * r }); stuff.tube(K.frame, at(a * r * 2 + 0.02), at(b * r * 2 + 0.02), p * r, { ...T, sides: 16, r2: q * r, inside: true }) } stuff.disc(K.frame, at(-0.22 * r), n, 0.31 * r, T); stuff.tube(ZINC, at(-0.2 * r), at(r * 0.95), 0.025, { ...T, sides: 5 }); stuff.lump(DARK, at(r * 0.95), 0.08, 0, T)
}
/** Collars over the round roofs of modules, a mast, a dish, tanks beside the wall. */
function base(H: Outside) {
  const { stuff, look: K, rng } = H, main = H.roofs.filter((b) => b.w.rank === 0).sort((a, b) => (b.w.x1 - b.w.x0) * (b.w.z1 - b.w.z0) - (a.w.x1 - a.w.x0) * (a.w.z1 - a.w.z0))[0]; if (!main) return; const { w } = main, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, mid = (u: number, v = 0): [number, number] => w.axis ? [(w.x0 + w.x1) / 2 + v, w.z0 + len * u] : [w.x0 + len * u, (w.z0 + w.z1) / 2 + v]
  if (K.roof.form === 'vault') for (const b of H.roofs) if (b.w.rank === 0) collars(H, b)
  { const [x, z] = mid(rng.pick([0.16, 0.84])); mast(H, x, z, H.high(x, z), rng.range(3.6, 5)) } { const [x, z] = mid(0.5, 0.2); if (len > 7) dish(H, x, z, H.high(x, z), 0.85, rng.range(0, 6.28)) }
  // Tanks lie on cradles where a long wall has room for them.
  const r = [...H.fronts].filter((r) => !r.f && !r.step && r.len > 5 && r !== H.main?.r).sort((a, b) => b.len - a.len)[0]; if (!r) return; for (let s = 1.5; s < r.len - 3.4; s += 0.5) if (r.holes.every((h) => h.s1 < s - 0.3 || h.s0 > s + 2.8)) { const y = H.l.origin.y + 0.72; stuff.tube(paint('#e6e1d2'), place(r, s + 0.2, y, 0.85), place(r, s + 2.4, y, 0.85), 0.5, { ...T, sides: 16 }); for (const q of [s + 0.2, s + 2.4]) { const e = q > s + 1 ? 1 : -1, [x, , z] = place(r, q + e * 0.18, y, 0.85); stuff.tube(paint('#e6e1d2'), place(r, q, y, 0.85), [x, y, z], 0.5, { ...T, sides: 16, r2: 0.3 }); stuff.disc(paint('#e6e1d2'), [x, y, z], [r.dx * e, 0, r.dz * e], 0.3, T) } for (const q of [s + 0.6, s + 2]) { slab(H, IRON, r, q - 0.05, q + 0.05, r.y0, y - 0.2, 0.45, 1.25, T); stuff.tube(K.trim, place(r, q - 0.05, y, 0.85), place(r, q + 0.05, y, 0.85), 0.515, { ...T, sides: 16 }) } H.block(r, s, s + 2.6, r.y0, y + 0.5, 0.35, 1.35); break }
}
/** Ribs that go up one wall, over the round roof and down the other. */
function collars(H: Outside, b: Built) {
  const { stuff, look: K } = H, { w, rise, thick } = b, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, run = (w.axis ? w.x1 - w.x0 : w.z1 - w.z0) / 2, n = Math.max(2, Math.round(len / 4)), S = 14, P = (u: number, a: number, k: number): V3 => { const v = Math.cos(a) * (run + k), h = w.y + thick + Math.max(0, Math.sin(a)) * (rise + k * 0.8); return w.axis ? [(w.x0 + w.x1) / 2 + v, h, u] : [u, h, (w.z0 + w.z1) / 2 + v] }
  for (let i = 0; i <= n; i++) { const u = (w.axis ? w.z0 : w.x0) + (i === 0 ? 0.1 : i === n ? len - 0.1 : len * i / n); for (let k = 0; k < S; k++) { const a = Math.PI * k / S, c = Math.PI * (k + 1) / S, p = P(u, a, 0.05), q = P(u, c, 0.05), m = (a + c) / 2, up: V3 = w.axis ? [Math.cos(m), Math.sin(m), 0] : [0, Math.sin(m), Math.cos(m)]; stuff.beam(K.trim, p, q, 0.36, 0.13, up, T) } }
}
/** A hull that has come down in the grass: a nose at one end, engines at the other, fins, and what the landing has left on it. */
function ship(H: Outside) {
  const { stuff, look: K } = H, b = H.roofs.filter((b) => b.w.rank === 0).sort((a, b) => (b.w.x1 - b.w.x0) * (b.w.z1 - b.w.z0) - (a.w.x1 - a.w.x0) * (a.w.z1 - a.w.z0))[0]; if (!b) return; const { w } = b, y0 = H.l.origin.y - 0.3, run = (w.axis ? w.x1 - w.x0 : w.z1 - w.z0) / 2, has = (e: number, door: boolean) => H.fronts.some((r) => !r.f && r.nx === DIRS[e][0] && r.nz === DIRS[e][1] && r.holes.some((h) => h.cell && (h.cell.kind !== 'window') === door)), /* windows look out through the nose, as from a cockpit */ ends = (w.axis ? [2, 0] : [1, 3]).filter((e) => w.by[e] === 'open' && !has(e, true)).sort((a, b) => +has(b, false) - +has(a, false)), cross = (w.axis ? w.x0 + w.x1 : w.z0 + w.z1) / 2, high = b.rise + b.thick, tall = w.y - y0
  if (K.roof.form === 'vault') collars(H, b); const S = 14, at = (e: number, o: number, v: number, h: number): V3 => { const q = edgeOf(w, e) + o; return w.axis ? [cross + v, h, DIRS[e][1] * q] : [DIRS[e][0] * q, h, cross + v] }
  // The outline of the hull, from the ground over the roof to the ground, drawn together by k about a point in its middle.
  const ring = (k: number, sag: number): [number, number][] => { const m = y0 + tall * 0.45, l: [number, number][] = [[-run, y0]]; for (let i = 0; i <= S; i++) { const a = Math.PI * (1 - i / S); l.push([Math.cos(a) * run, w.y + Math.sin(a) * high]) } l.push([run, y0]); return l.map(([v, h]) => [v * k, m + (h - m) * k - sag]) }
  const skin = (e: number, o0: number, k0: number, o1: number, k1: number, s: Surf, sag = 0) => { const A = ring(k0, 0), B = ring(k1, sag), n: V3 = [DIRS[e][0], 0, DIRS[e][1]]; for (let i = 0; i + 1 < A.length; i++) { const p = [at(e, o0, ...A[i]), at(e, o0, ...A[i + 1]), at(e, o1, ...B[i + 1]), at(e, o1, ...B[i])], v = (A[i][0] + A[i + 1][0]) / 2, h = (A[i][1] + A[i + 1][1]) / 2 - y0 - tall * 0.45; stuff.face(p, w.axis ? [v, h, n[2] * run * 0.5] : [n[0] * run * 0.5, h, v], s, T) } }
  const [nose, tail] = ends.length > 1 ? ends : [ends[0], undefined]
  if (nose !== undefined) { const L = run * 1.9; let was = [0, 1]; for (const [o, k] of [[0.28, 0.93], [0.55, 0.78], [0.8, 0.54], [0.95, 0.3], [1, 0.12]]) { skin(nose, was[0] * L, was[1], o * L, k, o > 0.9 ? K.trim : K.main, 0); was = [o, k] } const n: V3 = [DIRS[nose][0], 0, DIRS[nose][1]]; stuff.face(ring(0.12, 0).map(([v, h]) => at(nose, L, v, h)), n, K.trim, T); H.solidBox(...span(at(nose, 0, -run * 0.75, 0), at(nose, L * 0.7, run * 0.75, 0), y0, y0 + tall * 0.8)); for (const e of [-1, 1]) { const g = at(nose, L * 0.36, e * run * 0.42, y0 + tall * 1.02); stuff.box({ tint: '#101a22', rough: 0.1 }, w.axis ? run * 0.6 : L * 0.3, 0.7, w.axis ? L * 0.3 : run * 0.6, ...g, { ...T, pitch: w.axis ? -0.5 * DIRS[nose][1] : 0, roll: w.axis ? 0 : 0.5 * DIRS[nose][0] }) } }
  if (tail !== undefined) for (const [v, h, r] of [[-run * 0.52, 0.5, run * 0.36], [run * 0.52, 0.5, run * 0.36], [0, 0.95, run * 0.3]]) { const y = y0 + tall * h, a = at(tail, 0, v, y), c = at(tail, 1.5, v, y), n: V3 = [DIRS[tail][0], 0, DIRS[tail][1]]; stuff.tube(DARK, a, c, r * 0.72, { ...T, sides: 18, r2: r }); stuff.tube(DARK, a, c, r * 0.66, { ...T, sides: 18, r2: r * 0.95, inside: true }); stuff.disc(paint('#0e1114'), at(tail, 0.3, v, y), n, r * 0.7, T); stuff.tube(K.trim, at(tail, 1.32, v, y), at(tail, 1.5, v, y), r * 1.02, { ...T, sides: 18 }) }
  // Fins stand on the back over the engines.
  const back = tail ?? (nose === undefined ? w.axis ? 0 : 3 : (nose + 2) % 4); for (const v of [-0.55, 0.55]) { const h = w.y + b.thick + Math.sqrt(1 - v * v) * b.rise, P = (o: number, k: number): V3 => at(back, -o, v * run, h + k); stuff.plate(K.trim, [P(3.6, -0.3), P(0.4, -0.3), P(-0.5, 2.1), P(1, 2.1)], w.axis ? [1, 0, 0] : [0, 0, 1], 0.18, T) }
}
const span = (a: V3, b: V3, y0: number, y1: number): [number, number, number, number, number, number] => [Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2])]
/** The tall chimney of a works, beside the longest wall that has no door. */
function stack(H: Outside) {
  const { stuff, look: K, l } = H, r = [...H.fronts].filter((r) => !r.f && !r.step && r.len > 4 && r.holes.every((h) => !h.cell || h.cell.kind === 'window')).sort((a, b) => b.len - a.len)[0]; if (!r) return; const s = [0.5, 0.25, 0.75, 0.12, 0.88].map((k) => r.len * k).find((s) => r.holes.every((h) => h.s1 < s - 1.2 || h.s0 > s + 1.2)); if (s === undefined) return
  const [x, , z] = place(r, s, 0, 1.25), y = l.origin.y, top = r.y1 + 8.5, up = (S: Surf, a: number, b: number, r1: number, r2 = r1) => stuff.tube(S, [x, a, z], [x, b, z], r1, { ...T, sides: 18, r2 }); stuff.box(K.main, 2.3, 2.4 + y - r.y0, 2.3, x, (r.y0 + y + 2.4) / 2, z, T); stuff.box(K.stone, 2.5, 0.18, 2.5, x, y + 2.42, z, T); up(K.main, y + 2.4, top, 0.98, 0.66); for (const k of [0.35, 0.62, 0.86]) { const h = y + 2.4 + (top - y - 2.4) * k; up(IRON, h, h + 0.12, 0.98 - 0.32 * k + 0.02) } up(K.stone, top - 0.5, top - 0.3, 0.66, 0.82); up(K.main, top - 0.3, top, 0.82); stuff.disc(paint('#17130f'), [x, top, z], [0, 1, 0], 0.8, T); H.solidBox(x - 1.15, x + 1.15, r.y0, top, z - 1.15, z + 1.15); H.smokes.push({ at: [x, top + 0.2, z] })
}
