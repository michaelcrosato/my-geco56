// What stands on and beside a house: chimneys, towers, vents and hatches, the lamp at the door and the words over it.
import { CanvasTexture, CylinderGeometry, Matrix4, MeshStandardMaterial, SRGBColorSpace, type BufferGeometry } from 'three'
import { canvas } from '../../../core/canvas'
import { clamp } from '../../../core/math'
import { shown } from '../../../ui/lines'
import { DIRS } from '../map'
import { Sheet } from '../mesh'
import type { Surf } from '../surface'
import { Door } from '../doors'
import type { Hole } from '../lattice'
import { HEAD, sideOf, wallFace, type Exit } from '../shell'
import { lining, place, slab, type Front } from './fronts'
import type { Board, Outside } from './house'
import { paint, steel } from './looks'
import { heightOver } from './roof'
import { unit, type V3 } from './solid'
import type { How } from './stuff'
import type { Box } from './wings'

const T: How = { top: true }, POT = paint('#a8593c'), SOOT = paint('#17130f'), ZINC = steel('#8d9396'), DARK = steel('#1d2023'), IRON = steel('#26282a')
const HEARTH = /fireplace|stove|oven|hearth|furnace|boiler|forge|range|kiln|campfire/
/** Chimneys over every hearth, and more for the look of it. */
export function chimneys(H: Outside) {
  const { l, look: K, rng, roofs, stuff } = H, spots: { x: number; z: number; thing?: (typeof l.things)[number] }[] = [], apart = (x: number, z: number, d: number) => spots.every((s) => Math.hypot(s.x - x, s.z - z) > d); if (K.chimneys < 0 || K.kind === 'mound') return
  for (const t of l.things) if (HEARTH.test(t.name) && !t.room.outside && apart(t.pos.x, t.pos.z, 2.6)) spots.push({ x: t.pos.x, z: t.pos.z, thing: t })
  // Without a hearth they stand where they look best: at the ends of the ridge.
  const main = roofs.filter((b) => b.w.rank === 0 && b.w.lean === undefined).sort((a, b) => (b.w.x1 - b.w.x0) * (b.w.z1 - b.w.z0) - (a.w.x1 - a.w.x0) * (a.w.z1 - a.w.z0)), inset = H.roof.form === 'gables' || H.roof.form === 'barn' ? 0.6 : 0
  for (const { w } of main) for (const e of rng.chance(0.5) ? [1, -1] : [-1, 1]) { if (spots.length >= K.chimneys) break; const len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, u = e * (len / 2 - (inset || Math.min(len / 2 - 0.5, span / 2 + 0.2))), v = rng.pick([-1, 1]) * span * 0.08, x = (w.x0 + w.x1) / 2 + (w.axis ? v : u), z = (w.z0 + w.z1) / 2 + (w.axis ? u : v); if (apart(x, z, 3)) spots.push({ x, z }) }
  for (const s of spots) {
    const pipe = /^(iron|panels|hull|concrete)$/.test(K.walls), here = H.high(s.x, s.z); if (here === -Infinity) continue; let ridge = here; for (let a = 0; a < 8; a++) ridge = Math.max(ridge, heightOver(roofs, s.x + Math.sin(a * 0.785) * 1.7, s.z + Math.cos(a * 0.785) * 1.7)); const top = Math.min(ridge + 0.85, here + 3.2)
    if (pipe) { stuff.tube(ZINC, [s.x, here - 0.3, s.z], [s.x, top, s.z], 0.13, { ...T, sides: 10 }); stuff.tube(ZINC, [s.x, top + 0.1, s.z], [s.x, top + 0.24, s.z], 0.24, { ...T, r2: 0.02, sides: 10 }); stuff.tube(DARK, [s.x, here - 0.05, s.z], [s.x, here + 0.16, s.z], 0.2, { ...T, r2: 0.14, sides: 10 }) }
    else {
      const [w, d] = main[0]?.w.axis ? [0.62, 0.86] : [0.86, 0.62], n = rng.int(1, 2); stuff.box(K.stack, w, top - here + 1.6, d, s.x, (top + here - 1.6) / 2, s.z, T); for (const [y, o, h] of [[top - 0.32, 0.1, 0.09], [top - 0.14, 0.16, 0.12], [top, 0.08, 0.1]]) stuff.box(y === top ? K.stone : K.stack, w + o, h, d + o, s.x, y, s.z, T); stuff.box(H.roof.valley, w + 0.14, 0.05, d + 0.14, s.x, here + 0.02, s.z, T)
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.36, x = s.x + (w > d ? o : 0), z = s.z + (w > d ? 0 : o); stuff.tube(POT, [x, top + 0.04, z], [x, top + 0.46, z], 0.125, { ...T, r2: 0.105, sides: 10 }); stuff.tube(POT, [x, top + 0.4, z], [x, top + 0.47, z], 0.13, { ...T, sides: 10 }); stuff.disc(SOOT, [x, top + 0.465, z], [0, 1, 0], 0.115, T) }
    }
    H.solidBox(s.x - 0.4, s.x + 0.4, here - 0.4, top, s.z - 0.3, s.z + 0.3); if (s.thing) H.smokes.push({ at: [s.x, top + (pipe ? 0.2 : 0.5), s.z], thing: s.thing })
  }
}
/** What works on a flat roof: a hatch, vents, boxes that hum. */
export function machines(H: Outside, y: number, boxes: Box[]) {
  const { rng, stuff, look: K, l } = H; if (K.roof.parapet.merlon) return; const area = boxes.reduce((n, b) => n + (b.x1 - b.x0) * (b.z1 - b.z0), 0), taken = l.shell.exits.map((q): [number, number, number] => [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, Math.hypot(q.x1 - q.x0, q.z1 - q.z0) / 2 + 0.6]), spot = (r: number): [number, number] | undefined => { for (let i = 0; i < 12; i++) { const b = rng.pick(boxes), m = r + 0.7; if (b.x1 - b.x0 < m * 2 || b.z1 - b.z0 < m * 2) continue; const x = rng.range(b.x0 + m, b.x1 - m), z = rng.range(b.z0 + m, b.z1 - m); if (taken.every(([a, c, q]) => Math.hypot(a - x, c - z) > q + r + 0.3)) { taken.push([x, z, r]); return [x, z] } } }
  const hatch = spot(0.7); if (hatch) { const [x, z] = hatch; stuff.box(ZINC, 1.1, 0.4, 1.1, x, y + 0.2, z, T); stuff.box({ ...ZINC, light: 0.8 }, 1.2, 0.08, 1.2, x, y + 0.44, z, T); H.solidBox(x - 0.55, x + 0.55, y, y + 0.46, z - 0.55, z + 0.55) }
  for (let i = 0; i < Math.min(4, Math.round(area / 70)); i++) { const s = spot(0.8); if (!s) break; const [x, z] = s, w = rng.range(1, 1.5), h = rng.range(0.7, 1), d = rng.range(0.8, 1.1); stuff.box(steel('#aeb4b6'), w, h, d, x, y + 0.12 + h / 2, z, T); for (const e of [-1, 1]) for (let k = 0; k < 6; k++) stuff.box(DARK, w * 0.8, h * 0.05, 0.02, x, y + 0.24 + k * h * 0.12, z + e * d / 2, { ...T, fine: true }); stuff.disc(DARK, [x, y + 0.125 + h, z], [0, 1, 0], Math.min(w, d) * 0.36, T); for (const e of [-1, 1]) stuff.box(DARK, 0.08, 0.12, d, x + e * w * 0.4, y + 0.06, z, T); H.solidBox(x - w / 2, x + w / 2, y, y + 0.12 + h, z - d / 2, z + d / 2) }
  for (let i = 0; i < Math.min(6, Math.round(area / 45)); i++) { const s = spot(0.25); if (!s) break; const [x, z] = s, h = rng.range(0.4, 0.8); stuff.tube(ZINC, [x, y, z], [x, y + h, z], 0.1, { ...T, sides: 8 }); stuff.tube(ZINC, [x, y + h, z], [x, y + h + 0.12, z], 0.2, { ...T, r2: 0.04, sides: 8 }) }
}
/** An outer corner of a house: where, from which height to which its walls go, and the way into the house, turned as yaw is. */
export interface Corner { x: number; z: number; y0: number; y1: number; into: number }
/** Round towers at the corners, those in front first: of a castle with battlements, some under a pointed roof; of a manor with windows all the way up. As high as the walls go they stand round the corner only: a quarter of them would be in the rooms. */
export function towers(H: Outside, corners: Corner[]) {
  const { stuff, look: K, rng, l, wear } = H, keep = !!K.roof.parapet.merlon, Q = K.roof.parapet, r = keep ? Math.min(2.3, Math.max(1.7, l.cell * 0.7)) : 1.65, sides = 20, list = corners.map((c) => ({ c, v: c.z + rng.range(0, 3) })).sort((a, b) => b.v - a.v).slice(0, K.towers)
  for (const [i, { c }] of list.entries()) {
    H.round.push([c.x, c.z, r]); const top = c.y1 + (keep ? (i ? rng.range(1.6, 2.6) : 3.4) : 2.1), broken = keep && wear > 0.5 && rng.chance(0.5), high = broken ? c.y1 - rng.range(0.2, 1.2) : top, y = l.origin.y, edge = Math.min(high, c.y1), round = (a: number, d: number, y: number): V3 => [c.x + Math.sin(a) * d, y, c.z + Math.cos(a) * d]
    const from = Math.atan2(-Math.cos(c.into), Math.sin(c.into)) + Math.PI / 4 - 0.02, part = { from, to: from + Math.PI * 1.5 + 0.04, sides: 15 }, out = (a: number) => Math.cos(a - c.into) < 0.62, up = (s: Surf, a: number, b: number, r1: number, r2 = r1, o: How & { from?: number; to?: number; sides?: number } = b > c.y1 + 0.01 ? { sides } : part) => stuff.tube(s, [c.x, a, c.z], [c.x, b, c.z], r1, { ...T, ...o, r2 })
    up(K.main, c.y0, edge, r, r, part); if (high > edge) up(K.main, edge, high, r); if (K.base) { up(K.base, c.y0, y + 1, r + 0.2, r + 0.12); up(K.stone, y + 1, y + 1.12, r + 0.12, r) } for (const q of [1, 2, 3]) H.wedge(c.x, c.z, r, c.into + q * Math.PI / 2, c.y0, edge); if (high > edge) H.drum(c.x, c.z, r, edge, high)
    if (broken) { const lid: V3[] = [[c.x, high - 0.25, c.z]]; for (let i = 0; i <= 12; i++) lid.push(round(c.into + Math.PI * (0.25 + 1.5 * i / 12), r - 0.02, high - 0.25)); stuff.face(lid, [0, 1, 0], DARK, T); for (let i = 0; i < 9; i++) if (rng.chance(0.55)) { const a = i / 9 * 6.283, h = rng.range(0.2, 0.9); if (out(a)) stuff.box(K.main, 0.7, h, 0.36, ...round(a, r - 0.2, high + h / 2 - 0.05), { ...T, yaw: a }) } continue }
    if (keep) { up(Q.cope, high - 0.7, high - 0.2, r, r + 0.3); up(K.main, high - 0.2, high + 0.5, r + 0.3); stuff.disc(K.roof.deck, [c.x, high + 0.12, c.z], [0, 1, 0], r + 0.28, T) } else { up(K.stone, high - 0.3, high, r, r + 0.12); for (let f = 1; f < l.read.storeys.length; f++) up(K.stone, y + f * l.shell.rise - 0.1, y + f * l.shell.rise + 0.1, r + 0.05) }
    if (K.cones) { const e = keep ? high + 0.5 : high, R = r + (keep ? 0.55 : 0.42), h = r * (keep ? 2.3 : 2.7); up(K.cones, e, e + h, R, 0.02); if (K.snow) up(K.snow, e + 0.1, e + h + 0.07, R - 0.04, 0.02); up(K.roof.under, e - 0.12, e - 0.05, r, R); up(K.roof.edge, e - 0.05, e + 0.02, R); up(IRON, e + h - 0.12, e + h + 0.75, 0.035); stuff.lump(IRON, [c.x, e + h + 0.3, c.z], 0.12, 0, T) }
    else { const n = 9; stuff.tube(K.main, [c.x, high + 0.1, c.z], [c.x, high + 0.5, c.z], r, { ...T, sides, inside: true }); up(Q.cope, high + 0.5, high + 0.501, r, r + 0.3); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283, w = 2 * Math.PI * (r + 0.1) / n * 0.62; if (wear > 0.3 && rng.chance(wear * 0.5)) continue; stuff.box(K.main, w, 0.7, 0.34, ...round(a, r + 0.12, high + 0.84), { ...T, yaw: a, round: 0.03 }) } }
    if (keep) { for (const [a, k] of [[0.6, 0.35], [2.6, 0.62], [4.4, 0.42], [1.7, 0.8], [5.4, 0.75]]) if (out(a) || c.y0 + (high - c.y0) * k > c.y1 + 0.6) { stuff.box(K.stone, 0.42, 1.1, 0.08, ...round(a, r - 0.01, c.y0 + (high - c.y0) * k), { ...T, yaw: a }); stuff.box(DARK, 0.14, 0.8, 0.08, ...round(a, r + 0.005, c.y0 + (high - c.y0) * k), { ...T, yaw: a }) } }
    else for (let f = 0; f <= l.read.storeys.length; f++) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.26, p = round(a, r + 0.6, 0), v = f === l.read.storeys.length ? high - 1.15 : y + f * l.shell.rise + 1.75; if (H.taken(p[0], p[2]) || v < y + 1) continue; let g = Math.min(f, l.read.storeys.length - 1); const x = c.x + Math.sin(c.into) * 2.4, z = c.z + Math.cos(c.into) * 2.4; while (g > 0 && !l.under([x, y, z], g)?.room) g--; H.eye(round(a, r * Math.cos(Math.PI / sides) + 0.01, v), [Math.sin(a), 0, Math.cos(a)], 0.28, f === l.read.storeys.length ? 0.55 : 0.72, false, -1, [x, z, g]) }
  }
}
/** The way hay goes up into a loft: a hatch in the gable, and over it a beam with a hook. */
export function hatch(H: Outside, at: V3, n: V3, w: number, h: number) {
  const { stuff, look: K } = H, T = { top: true }, yaw = Math.atan2(n[0], n[2]), P = (a: number, v: number, d: number): V3 => [at[0] + n[2] * a + n[0] * d, at[1] + v, at[2] - n[0] * a + n[2] * d], box = (s: Surf, a: number, b: number, d: number, p: V3) => stuff.box(s, a, b, d, ...p, { ...T, yaw })
  box(K.leaf, w * 2, h * 2, 0.04, P(0, 0, 0.02)); for (const e of [-1, 1]) { box(K.trim, 0.12, h * 2 + 0.24, 0.06, P(e * (w + 0.05), 0, 0.03)); box(K.trim, w * 2 + 0.22, 0.12, 0.06, P(0, e * (h + 0.05), 0.031)); stuff.beam(K.trim, P(-w, -h * e, 0.055), P(w, h * e, 0.055), 0.1, 0.02, n, T); box(IRON, w * 0.7, 0.04, 0.02, P(-w * 0.62, e * h * 0.62, 0.065)) }
  const y = h + 0.5, out = 1.15; stuff.beam(K.roof.rafters ?? K.deck, P(0, y, -0.2), P(0, y, out), 0.13, 0.17, [0, 1, 0], T); stuff.tube(IRON, P(0, y - 0.08, out - 0.14), P(0, y - 0.2, out - 0.14), 0.07, { ...T, sides: 8 }); stuff.tube(H.look.deck, P(0, y - 0.2, out - 0.14), P(0, y - 0.75, out - 0.14), 0.013, { ...T, sides: 5 }); stuff.lump(IRON, P(0, y - 0.78, out - 0.14), 0.045, 0, T)
}
/** Stairs of the top storey come out on a flat roof in a little house of their own, through a door. Its roof falls as the stairs do; on a castle it is a turret. */
export function stairhead(H: Outside, q: Exit) {
  const { stuff, look: K, l } = H, { y, dir, w, h, back } = q.out!, t = HEAD, b: Box = { x0: q.x0 - t, z0: q.z0 - t, x1: q.x1 + t, z1: q.z1 + t }, [dx, dz] = DIRS[dir], long = dir % 2 ? b.x1 - b.x0 : b.z1 - b.z0, from = dx + dz > 0 ? (dx ? b.x0 : b.z0) : dx ? -b.x1 : -b.z1, foot = y - 0.05, lid = K.snow ?? K.roof.parapet.cope
  /** How high its walls are at a place. */ const high = (p: V3) => 0.02 + back + (q.top - back) * clamp((p[0] * dx + p[2] * dz - from) / long), walls = stuff.sheet(K.main, T)
  for (let e = 0; e < 4; e++) {
    const r = { ...sideOf(b, e), f: l.read.storeys.length - 1, y, y0: foot, y1: q.top } as Front, m = r.len / 2, way: Hole | undefined = e === dir ? { s0: m - w / 2, s1: m + w / 2, y0: y, y1: y + h, top: 'flat', cell: undefined as any } : undefined
    if (!way) { const A = place(r, 0, foot, 0), B = place(r, r.len, foot, 0); stuff.face([A, B, [B[0], high(B), B[2]], [A[0], high(A), A[2]]], [r.nx, 0, r.nz], K.main, T); continue }
    const frame = K.casing === 'stone' ? K.stone : K.frame; wallFace(walls, r, 0, r.len, foot, q.top + 0.02, 0, [way]); lining(H, frame, r, way, t, K.stone, T); for (const [a, c, v0, v1] of [[way.s0 - 0.1, way.s0, y, way.y1], [way.s1, way.s1 + 0.1, y, way.y1], [way.s0 - 0.14, way.s1 + 0.14, way.y1, way.y1 + 0.12]]) slab(H, frame, r, a, c, v0, v1, -0.02, 0.045, T)
    const p = place(r, m, y, -t / 2), d = new Door(H.g, { at: p, rot: dir % 2 ? Math.PI / 2 : 0, size: [w, h], look: K.door?.look ?? l.style.door ?? 'steel', color: K.door?.color }, H.stills.surfaces); l.doors.push(d); H.gates.push({ door: d, room: q.room }); if (K.lamp !== 'torch') H.lamps.push({ at: place(r, way.s1 + 0.26, y + 1.95, 0.02), n: [r.nx, 0, r.nz], off: 0.02, hang: false, main: false, top: true })
  }
  // Its roof stands out a little all round; from below one sees it over the stairs.
  const o = 0.12, c: V3[] = [[b.x0 - o, 0, b.z0 - o], [b.x1 + o, 0, b.z0 - o], [b.x1 + o, 0, b.z1 + o], [b.x0 - o, 0, b.z1 + o]], k = (q.top - back) / long, n = unit([-dx * k, 1, -dz * k]), up = (p: V3) => 0.02 + back + (q.top - back) * (p[0] * dx + p[2] * dz - from) / long
  stuff.plate(lid, c.map((p): V3 => [p[0], up(p) + 0.06, p[2]]), n, 0.12, T); if (K.roof.parapet.merlon) for (const [a, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]) stuff.box(K.main, 0.6, 0.55, 0.6, a, q.top + 0.4, z, T)
  for (let i = 0; i < 5; i++) { const u = i / 5, v = (i + 1) / 5, s: Box = { x0: dx ? b.x0 + (dx > 0 ? u : 1 - v) * long : b.x0, x1: dx ? b.x0 + (dx > 0 ? v : 1 - u) * long : b.x1, z0: dz ? b.z0 + (dz > 0 ? u : 1 - v) * long : b.z0, z1: dz ? b.z0 + (dz > 0 ? v : 1 - u) * long : b.z1 }; H.decks.push({ b: s, y: 0.14 + back + (q.top - back) * (u + v) / 2 }) }
}
/** Smoke of a hearth: thin, slow, and taken along by the wind. */
export const CHIMNEY = { about: 'Smoke over a roof', color: '#a5a19c', loop: true, layers: [{ sprite: 'puff', rate: 3.2, life: [3.4, 5.6], shape: 'disc', r: 0.08, go: 'up', spread: 0.16, speed: [0.7, 1.15], drag: 0.35, wind: 0.8, swirl: 0.6, size: [0.3, 2.3], color: ['#8c8884', '#b4b0ac'], alpha: [[0, 0], [0.12, 0.42], [0.45, 0.24], [1, 0]], wear: [[0, 0.05], [0.5, 0.3], [1, 0.85]], spin: 0.25 }] }
let glassG: BufferGeometry | undefined
/** The lamp at a door. Gives back where it shines. */
export function lantern(H: Outside, at: V3, n: V3, hang: boolean, top: boolean, glass: MeshStandardMaterial): V3 {
  const { stuff, look: K } = H, yaw = Math.atan2(n[0], n[2]), P = (a: number, y: number, d: number): V3 => [at[0] + n[2] * a + n[0] * d, at[1] + y, at[2] - n[0] * a + n[2] * d], box = (w: number, h: number, d: number, p: V3) => stuff.box(IRON, w, h, d, ...p, { yaw, top }); glassG ??= new CylinderGeometry(0.058, 0.045, 0.2, 8)
  if (K.lamp === 'bulkhead') { box(0.26, 0.16, 0.05, P(0, 0, 0.025)); H.stills.geometry(glass, glassG, new Matrix4().makeRotationZ(Math.PI / 2).premultiply(new Matrix4().makeRotationY(yaw)).setPosition(...P(0, 0, 0.09)), { top, far: 160 }, 'lamp glass'); box(0.3, 0.03, 0.17, P(0, 0.1, 0.08)); return P(0, -0.02, 0.2) }
  if (K.lamp === 'torch' && !hang) { for (const y of [-0.12, 0.12]) box(0.1, 0.05, 0.16, P(0, y, 0.08)); stuff.beam(K.deck, P(0, -0.3, 0.1), P(0, 0.3, 0.24), 0.06, 0.06, n); stuff.tube(IRON, P(0, 0.24, 0.22), P(0, 0.4, 0.27), 0.06, { r2: 0.1, sides: 8 }); const f = P(0, 0.5, 0.29); H.fire.push({ at: f, size: 0.3 }); return P(0, 0.55, 0.4) }
  const d = hang ? 0 : 0.24, y = hang ? -0.36 : 0; if (hang) stuff.tube(IRON, P(0, 0, 0), P(0, -0.2, 0), 0.008, { top: true, sides: 4 }); else { box(0.07, 0.24, 0.02, P(0, 0.06, 0.01)); box(0.025, 0.025, d, P(0, 0.17, d / 2)); stuff.beam(IRON, P(0, 0.0, 0.02), P(0, 0.16, 0.17), 0.018, 0.018, [n[2], 0, -n[0]]) }
  H.stills.geometry(glass, glassG, new Matrix4().makeTranslation(...P(0, y, d)), { top, far: 160 }, 'lamp glass'); box(0.13, 0.022, 0.13, P(0, y - 0.11, d)); box(0.17, 0.02, 0.17, P(0, y + 0.115, d)); stuff.tube(IRON, P(0, y + 0.12, d), P(0, y + 0.2, d), 0.085, { top, r2: 0.015, sides: 4 }); for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.01, 0.22, 0.01, P(i * 0.055, y, d + k * 0.055)); return P(0, y - 0.02, d + 0.05)
}
/** Words over the way in, on a board that is as long as they need, where whoever comes can read them: long names in two lines. */
export function named(H: Outside, text: string): CanvasTexture | undefined {
  const { stuff, look: K, main } = H; if (!main) return; const { r, s, y } = main, old = K.lamp !== 'bulkhead', wood = old && K.casing !== 'stone', font = `700 ${old ? 84 : 88}px ${old ? 'Georgia, "Times New Roman", serif' : '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'}`, [, ruler] = canvas(8, 8); ruler.font = font; const long = (t: string) => ruler.measureText(t).width + 90
  // On the bare wall, if there is any to be seen under the eaves, else on their edge.
  const wall: Board = { d: K.roof.parapet.corbels ? 0.27 : 0.09, y: Math.min(r.y1 - 0.4, y + (K.kind === 'bunker' ? 1.25 : 0.83)), wide: Math.min(5, r.len - 0.5), high: 0.6 }, B = H.board ?? (H.clear(r, s, wall.y, 0.1) ? wall : { d: K.roof.eave + 0.16, y: r.y1 - 0.2, wide: 3.2, high: 0.42, top: true })
  const said = shown(text), words = said.split(/\s+/), cut = words.map((_, i) => i).slice(1).sort((a, b) => Math.max(long(words.slice(0, a).join(' ')), long(words.slice(a).join(' '))) - Math.max(long(words.slice(0, b).join(' ')), long(words.slice(b).join(' '))))[0], rows = cut && long(said) * B.high / 128 > B.wide * 1.35 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [said]
  const h = rows.length > 1 ? 224 : 128, W = Math.min(2048, Math.ceil(Math.max(...rows.map(long)))), high = Math.min(B.high * (rows.length > 1 ? 1.4 : 1), B.wide * h / W), wide = high * W / h, [c, x] = canvas(W, h), [back, line, ink] = wood ? ['#3a2a1c', '#d8b56a', '#ecd294'] : old ? ['#2b2a28', '#8c8470', '#e4dabd'] : ['#20303a', '', '#f2f5f6']
  x.fillStyle = back; x.fillRect(0, 0, W, h); if (line) { x.strokeStyle = line; x.lineWidth = 5; x.strokeRect(12, 12, W - 24, h - 24) } x.font = font; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; rows.forEach((t, i) => x.fillText(t, W / 2, h / 2 + 4 + (i - (rows.length - 1) / 2) * 92))
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; const mat = new MeshStandardMaterial({ map, roughness: 0.6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 }); mat.name = 'sign of a house'; const S = new Sheet(1), a = wide / 2, b = high / 2; S.quad([-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1])
  const { d, top } = B, yaw = Math.atan2(r.nx, r.nz), m = clamp(s, a + 0.1, r.len - a - 0.1), P = (q: number, v: number, d: number): V3 => [r.x + r.dx * (m + q) + r.nx * d, B.y + v, r.z + r.dz * (m + q) + r.nz * d]; stuff.box(old && !wood ? K.stone : K.beam ?? K.trim, wide + 0.1, high + 0.1, 0.07, ...P(0, 0, d - 0.036), { yaw, top }); if (d > 0.3) for (const e of [-1, 1]) stuff.box(IRON, 0.04, 0.04, 0.3, ...P(e * a * 0.6, 0, d - 0.2), { yaw, top })
  H.stills.geometry(mat, S.geometry(), H.stills.matrix(...P(0, 0, d + 0.004), yaw), { far: 150, top }, 'sign of a house'); return map
}
