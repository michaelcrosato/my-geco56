// What stands on and beside a house: chimneys, towers, vents and hatches, the lamp at the door.
import { CylinderGeometry, Matrix4, type BufferGeometry } from 'three'
import { DIRS } from '../map'
import type { Surf } from '../surface'
import type { Outside } from './house'
import { heightOver, type Built } from './roof'
import type { V3 } from './solid'
import type { How } from './stuff'
import type { Plan } from './wings'

const T: How = { top: true }, POT: Surf = { map: 'roof_red', plain: true, tile: 1, tint: '#a8593c', rough: 0.85 }, SOOT: Surf = { tint: '#17130f', rough: 1 }, ZINC: Surf = { tint: '#8d9396', metal: 0.35, rough: 0.5 }, DARK: Surf = { tint: '#1d2023', rough: 0.7 }
const HEARTH = /fireplace|stove|oven|hearth|furnace|boiler|forge|range|kiln|campfire/
/** Chimneys over every hearth, and more for the look of it. */
export function chimneys(H: Outside) {
  const { l, look: K, rng, roofs, stuff } = H, last = l.read.storeys.length - 1, spots: { x: number; z: number; thing?: (typeof l.things)[number] }[] = [], apart = (x: number, z: number, d: number) => spots.every((s) => Math.hypot(s.x - x, s.z - z) > d); if (K.chimneys < 0) return
  for (const t of l.things) if (HEARTH.test(t.name) && !t.room.outside && apart(t.pos.x, t.pos.z, 2.6)) spots.push({ x: t.pos.x, z: t.pos.z, thing: t })
  // Without a hearth they stand where they look best: at the ends of the ridge.
  const main = roofs.filter((b) => b.w.rank === 0 && b.w.lean === undefined).sort((a, b) => (b.w.x1 - b.w.x0) * (b.w.z1 - b.w.z0) - (a.w.x1 - a.w.x0) * (a.w.z1 - a.w.z0)); for (const b of main) for (const e of rng.chance(0.5) ? [1, -1] : [-1, 1]) { if (spots.length >= K.chimneys) break; const w = b.w, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, u = e * (len / 2 - (H.roof.form === 'gables' ? 0.6 : Math.min(len / 2 - 0.5, span / 2 + 0.2))), v = rng.pick([-1, 1]) * span * 0.08, x = (w.x0 + w.x1) / 2 + (w.axis ? v : u), z = (w.z0 + w.z1) / 2 + (w.axis ? u : v); if (apart(x, z, 3)) spots.push({ x, z }) }
  for (const s of spots) {
    const pipe = K.walls === 'iron' || K.walls === 'panels' || K.walls === 'planks' && !!s.thing || K.walls === 'concrete', here = Math.max(heightOver(roofs, s.x, s.z), H.deck(s.x, s.z)); if (here === -Infinity) continue; let ridge = here; for (let a = 0; a < 8; a++) ridge = Math.max(ridge, heightOver(roofs, s.x + Math.sin(a * 0.785) * 1.7, s.z + Math.cos(a * 0.785) * 1.7)); const top = Math.min(ridge + 0.85, here + 3.2)
    if (pipe) { stuff.tube(ZINC, [s.x, here - 0.3, s.z], [s.x, top, s.z], 0.13, { ...T, sides: 10 }); stuff.tube(ZINC, [s.x, top + 0.1, s.z], [s.x, top + 0.24, s.z], 0.24, { ...T, r2: 0.02, sides: 10 }); stuff.tube(DARK, [s.x, here - 0.05, s.z], [s.x, here + 0.16, s.z], 0.2, { ...T, r2: 0.14, sides: 10 }) }
    else {
      const w = 0.86, d = 0.62, turn = main[0]?.w.axis ? [d, w] : [w, d], n = rng.int(1, 2); stuff.box(K.stack, turn[0], top - here + 1.6, turn[1], s.x, (top + here - 1.6) / 2, s.z, T); for (const [y, o, h] of [[top - 0.32, 0.1, 0.09], [top - 0.14, 0.16, 0.12], [top, 0.08, 0.1]]) stuff.box(y === top ? K.stone : K.stack, turn[0] + o, h, turn[1] + o, s.x, y, s.z, T); stuff.box(H.roof.valley, turn[0] + 0.14, 0.05, turn[1] + 0.14, s.x, here + 0.02, s.z, T)
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.36, x = s.x + (turn[0] > turn[1] ? o : 0), z = s.z + (turn[0] > turn[1] ? 0 : o); stuff.tube(POT, [x, top + 0.04, z], [x, top + 0.46, z], 0.125, { ...T, r2: 0.105, sides: 10 }); stuff.tube(POT, [x, top + 0.4, z], [x, top + 0.47, z], 0.13, { ...T, sides: 10 }); stuff.disc(SOOT, [x, top + 0.465, z], [0, 1, 0], 0.115, T) }
    }
    H.block4(s.x - 0.4, s.x + 0.4, here - 0.4, top, s.z - 0.3, s.z + 0.3); if (s.thing) H.smokes.push({ at: [s.x, top + (pipe ? 0.2 : 0.5), s.z], thing: s.thing })
  } void last
}
/** What works on a flat roof: a hatch, vents, boxes that hum. */
export function machines(H: Outside, P: Plan, on: (k: number) => boolean, y: number, boxes: { x0: number; z0: number; x1: number; z1: number }[]) {
  const { rng, stuff, look: K } = H; if (K.roof.parapet.merlon) return; const area = boxes.reduce((n, b) => n + (b.x1 - b.x0) * (b.z1 - b.z0), 0), taken: [number, number, number][] = [], spot = (r: number): [number, number] | undefined => { for (let i = 0; i < 12; i++) { const b = rng.pick(boxes), m = r + 0.7; if (b.x1 - b.x0 < m * 2 || b.z1 - b.z0 < m * 2) continue; const x = rng.range(b.x0 + m, b.x1 - m), z = rng.range(b.z0 + m, b.z1 - m); if (taken.every(([a, c, q]) => Math.hypot(a - x, c - z) > q + r + 0.3)) { taken.push([x, z, r]); return [x, z] } } }
  const hatch = spot(0.7); if (hatch) { const [x, z] = hatch; stuff.box(ZINC, 1.1, 0.4, 1.1, x, y + 0.2, z, T); stuff.box({ ...ZINC, light: 0.8 }, 1.2, 0.08, 1.2, x, y + 0.44, z, T); H.block4(x - 0.55, x + 0.55, y, y + 0.46, z - 0.55, z + 0.55) }
  for (let i = 0; i < Math.min(4, Math.round(area / 70)); i++) { const s = spot(0.8); if (!s) break; const [x, z] = s, w = rng.range(1, 1.5), h = rng.range(0.7, 1), d = rng.range(0.8, 1.1); stuff.box({ tint: '#aeb4b6', metal: 0.25, rough: 0.5, tone: 0.2, grime: 0.3 }, w, h, d, x, y + 0.12 + h / 2, z, T); for (const e of [-1, 1]) for (let k = 0; k < 6; k++) stuff.box(DARK, w * 0.8, h * 0.05, 0.02, x, y + 0.24 + k * h * 0.12, z + e * d / 2, { ...T, fine: true }); stuff.disc(DARK, [x, y + 0.125 + h, z], [0, 1, 0], Math.min(w, d) * 0.36, T); for (const e of [-1, 1]) stuff.box(DARK, 0.08, 0.12, d, x + e * w * 0.4, y + 0.06, z, T); H.block4(x - w / 2, x + w / 2, y, y + 0.12 + h, z - d / 2, z + d / 2) }
  for (let i = 0; i < Math.min(6, Math.round(area / 45)); i++) { const s = spot(0.25); if (!s) break; const [x, z] = s, h = rng.range(0.4, 0.8); stuff.tube(ZINC, [x, y, z], [x, y + h, z], 0.1, { ...T, sides: 8 }); stuff.tube(ZINC, [x, y + h, z], [x, y + h + 0.12, z], 0.2, { ...T, r2: 0.04, sides: 8 }) } void P; void on; void DIRS
}
/** Round towers at the corners of a castle, some with a pointed roof. */
export function towers(H: Outside, corners: { x: number; z: number; y0: number; y1: number }[]) {
  const { stuff, look: K, rng, l, wear } = H, r = Math.min(1.9, l.skin.thick * 1.35), Q = K.roof.parapet; for (const c of corners) {
    const top = c.y1 + rng.range(1.2, 2.4), sides = 20, broken = wear > 0.5 && rng.chance(0.5), high = broken ? c.y1 - rng.range(0.2, 1.2) : top; stuff.tube(K.main, [c.x, c.y0, c.z], [c.x, high, c.z], r, { ...T, sides }); if (K.base) stuff.tube(K.base, [c.x, c.y0, c.z], [c.x, c.y0 + 1.3, c.z], r + 0.16, { sides, r2: r + 0.08 }); H.drum(c.x, c.z, r, c.y0, high)
    if (broken) { stuff.disc(DARK, [c.x, high - 0.25, c.z], [0, 1, 0], r - 0.02, T); for (let i = 0; i < 9; i++) if (rng.chance(0.55)) { const a = i / 9 * 6.283, h = rng.range(0.2, 0.9); stuff.box(K.main, 0.7, h, 0.36, c.x + Math.sin(a) * (r - 0.2), high + h / 2 - 0.05, c.z + Math.cos(a) * (r - 0.2), { ...T, yaw: a }) } continue }
    stuff.tube(Q.cope, [c.x, high - 0.6, c.z], [c.x, high - 0.15, c.z], r, { ...T, sides, r2: r + 0.28 }); stuff.tube(K.main, [c.x, high - 0.15, c.z], [c.x, high + 0.5, c.z], r + 0.28, { ...T, sides }); stuff.disc(K.roof.deck, [c.x, high + 0.12, c.z], [0, 1, 0], r + 0.26, T)
    if (K.cones) { stuff.tube(K.cones, [c.x, high + 0.42, c.z], [c.x, high + 0.5 + r * 2.1, c.z], r + 0.5, { ...T, sides, r2: 0.02 }); stuff.tube(Q.cope, [c.x, high + 0.4, c.z], [c.x, high + 0.42, c.z], r + 0.28, { ...T, r2: r + 0.5, sides }); stuff.tube({ tint: '#3a3d40', metal: 0.5, rough: 0.5 }, [c.x, high + 0.4 + r * 2.1, c.z], [c.x, high + 1.3 + r * 2.1, c.z], 0.03, { ...T, sides: 5 }) }
    else { const n = 9; stuff.tube(K.main, [c.x, high + 0.1, c.z], [c.x, high + 0.5, c.z], r, { ...T, sides, inside: true }); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283, w = 2 * Math.PI * (r + 0.1) / n * 0.62; if (wear > 0.3 && rng.chance(wear * 0.5)) continue; stuff.box(K.main, w, 0.62, 0.3, c.x + Math.sin(a) * (r + 0.12), high + 0.8, c.z + Math.cos(a) * (r + 0.12), { ...T, yaw: a, round: 0.03 }) } }
    for (const [a, y] of [[0.6, 0.35], [2.6, 0.62], [4.4, 0.42]]) { const h = c.y0 + (high - c.y0) * y; stuff.box(DARK, 0.13, 0.8, 0.06, c.x + Math.sin(a) * r, h, c.z + Math.cos(a) * r, { ...T, yaw: a }) }
  }
}
/** Smoke of a hearth: thin, slow, and taken along by the wind. */
export const CHIMNEY = { about: 'Smoke over a roof', color: '#a5a19c', loop: true, layers: [{ sprite: 'puff', rate: 3.2, life: [3.4, 5.6], shape: 'disc', r: 0.08, go: 'up', spread: 0.16, speed: [0.7, 1.15], drag: 0.35, wind: 0.8, swirl: 0.6, size: [0.3, 2.3], color: ['#8c8884', '#b4b0ac'], alpha: [[0, 0], [0.12, 0.42], [0.45, 0.24], [1, 0]], wear: [[0, 0.05], [0.5, 0.3], [1, 0.85]], spin: 0.25 }] }
let glassG: BufferGeometry | undefined
/** The lamp at a door. Gives back where it shines. */
export function lantern(H: Outside, at: V3, n: V3, hang: boolean): V3 {
  const { stuff, look: K } = H, yaw = Math.atan2(n[0], n[2]), P = (a: number, y: number, d: number): V3 => [at[0] + n[2] * a + n[0] * d, at[1] + y, at[2] - n[0] * a + n[2] * d], IRON: Surf = { tint: '#26282a', metal: 0.4, rough: 0.55 }, box = (w: number, h: number, d: number, p: V3) => stuff.box(IRON, w, h, d, ...p, { yaw, top: hang }); glassG ??= new CylinderGeometry(0.058, 0.045, 0.2, 8)
  if (K.lamp === 'bulkhead') { box(0.26, 0.16, 0.05, P(0, 0, 0.025)); const c = P(0, 0, 0.09); H.stills.geometry(H.glow, glassG, new Matrix4().makeRotationZ(Math.PI / 2).premultiply(new Matrix4().makeRotationY(yaw)).setPosition(...c), { top: hang, far: 160 }, 'lamp glass'); box(0.3, 0.03, 0.17, P(0, 0.1, 0.08)); return P(0, -0.02, 0.2) }
  const d = hang ? 0 : 0.24, y = hang ? -0.36 : 0; if (hang) stuff.tube(IRON, P(0, 0, 0), P(0, -0.2, 0), 0.008, { top: true, sides: 4 }); else { box(0.07, 0.24, 0.02, P(0, 0.06, 0.01)); box(0.025, 0.025, d, P(0, 0.17, d / 2)); stuff.beam(IRON, P(0, 0.0, 0.02), P(0, 0.16, 0.17), 0.018, 0.018, [n[2], 0, -n[0]]) }
  H.stills.geometry(H.glow, glassG, new Matrix4().makeTranslation(...P(0, y, d)), { top: hang, far: 160 }, 'lamp glass'); box(0.13, 0.022, 0.13, P(0, y - 0.11, d)); box(0.17, 0.02, 0.17, P(0, y + 0.115, d)); const [a, b] = [P(0, y + 0.12, d), P(0, y + 0.2, d)]; stuff.tube(IRON, a, b, 0.085, { top: hang, r2: 0.015, sides: 4 }); for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.01, 0.22, 0.01, P(i * 0.055, y, d + k * 0.055)); return P(0, y - 0.02, d + 0.05)
}
export type { Built }
