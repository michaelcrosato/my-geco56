// What the hills of every biome look like, drawn for a land of some 200 metres. A file of its own, because a thread beside the game needs these and nothing else of a biome.
import { smooth } from '../core/math'
import { duneRidge, type ShapeFn } from './shape'

const roll = (big: number, amp: number, small = 0.5, lift = 3): ShapeFn => (t) => (x, z) => lift + (t.n(x, z, big, 3) * amp + t.n(x, z, big * 0.32, 2, 1) * amp * 0.22) * t.hills + t.n(x, z, 13, 2, 2) * small * 0.4
export const SHAPES = {
  meadow: roll(85, 4.6),
  forest: roll(62, 5.2, 0.8, 3.4),
  pinewood: (t) => (x, z) => 4.5 + (t.n(x, z, 78, 4) * 7 + t.ridge(x, z, 90, 4, 1) * 6 - 2) * t.hills,
  autumn: roll(66, 5, 0.7, 3.2),
  jungle: roll(58, 6.5, 0.9, 3.6),
  swamp: (t) => (x, z) => { const v = t.n(x, z, 34, 4) + t.n(x, z, 90, 2, 1) * 0.5; return 0.55 + (v > 0 ? v * 2.6 : v * 3.4) * t.hills },
  desert: (t) => (x, z) => 2 + (duneRidge(t, x, z, 58) * 9.5 * smooth(-0.35, 0.35, t.n(x, z, 130, 2, 5)) + t.n(x, z, 80, 3) * 3 + duneRidge(t, x + 40, z, 21, 3) * 0.9) * t.hills,
  canyon: (t) => (x, z) => { const v = t.n(x, z, 74, 3) * 0.8 + t.n(x, z, 24, 2, 1) * 0.16, m = Math.sqrt(x * x + z * z) / t.half; return 2 + t.terrace(Math.max(0, v - 0.1 + smooth(0.35, 0.95, m) * 0.22) * 44 * t.hills, 8.5, 0.84) + t.n(x, z, 40, 3, 2) * 1.3 },
  savanna: roll(110, 3.4, 0.4, 2.6),
  beach: (t) => { const a = 0.35 * (t.rng.next() - 0.5), c = Math.cos(a), s = Math.sin(a); return (x, z) => { const d = c * z + s * x - t.half * 0.2 + t.n(x, z, 62, 2) * 13 + t.n(x, z, 19, 2, 1) * 1.6; return d > 0 ? Math.max(-9, 0.25 - d * 0.075 - Math.max(0, d - 26) * 0.06) : 0.25 - d * 0.052 * (1 - smooth(-34, -8, d) * 0.35) + smooth(-14, -46, d) * (t.n(x, z, 44, 3, 2) * 3.4 + 1.6) * t.hills } },
  island: (t) => (x, z) => { const r = Math.sqrt(x * x + z * z) / t.half, w = t.n(x, z, 58, 3) * 0.17 + t.n(x, z, 21, 2, 1) * 0.045, d = 0.74 - r + w, ox = x - t.half * 0.3, oz = z + t.half * 0.28, peak = Math.max(0, 1 - Math.sqrt(ox * ox + oz * oz) / (t.half * 0.34)); return d < 0 ? Math.max(-10, d * 34) : 0.1 + smooth(0, 0.13, d) * 1.7 + smooth(0.08, 0.4, d) * (3 + t.n(x, z, 40, 3, 2) * 2.4) * t.hills + peak * peak * (3 - 2 * peak) * (22 + t.n(x, z, 24, 3, 4) * 9) * smooth(0, 0.2, d) },
  snow: roll(76, 5.4, 0.6, 3.4),
  tundra: roll(92, 4.6, 0.8, 2.6),
  volcano: (t) => (x, z) => { const ox = x + 40, oz = z - t.half - 210, r = Math.sqrt(ox * ox + oz * oz) / 205; return 2.6 + (t.n(x, z, 60, 4) * 4.4 + t.ridge(x, z, 46, 3, 1) * 3.2 - 1) * t.hills + (r < 1 ? (1 - r) ** 1.7 * 185 * (1 + 0.1 * t.n(x, z, 40, 3, 6)) - (1 - smooth(0.06, 0.13, r)) * 60 : 0) },
  alien: (t) => (x, z) => { const s = t.n(x, z, 30, 2, 3), m = Math.sqrt(x * x + z * z) / t.half; return 3 + (t.n(x, z, 70, 3) * 5 + Math.abs(t.n(x, z, 34, 2, 1)) * 3.4) * t.hills + smooth(0.3, 0.5, s) * 15 * smooth(0.25, 0.5, m) },
  moon: (t) => { const cr: [number, number, number][] = Array.from({ length: 26 }, () => [t.rng.range(-1.3, 1.3) * t.half, t.rng.range(-1.3, 1.3) * t.half, 4 + t.rng.next() ** 3 * 26] as [number, number, number]).filter((c) => Math.sqrt(c[0] ** 2 + c[1] ** 2) > c[2] + 12); return (x, z) => { let h = 3 + (t.n(x, z, 95, 3) * 4 + t.n(x, z, 18, 3, 1) * 0.6) * t.hills; for (const c of cr) { const dx = x - c[0], dz = z - c[1], d = Math.sqrt(dx * dx + dz * dz) / c[2]; if (d < 1.7) h += c[2] * 0.2 * (d < 1 ? Math.max(-1, d * d * 1.7 - 1.1) + 0.0 : 0.6 * (1 - smooth(1, 1.7, d))) } return h } },
  farmland: roll(120, 3, 0.25, 2.4),
  graveyard: roll(54, 4.2, 0.7, 3),
  wasteland: (t) => { const cr: [number, number, number][] = Array.from({ length: 9 }, () => [t.rng.range(-0.9, 0.9) * t.half, t.rng.range(-0.9, 0.9) * t.half, 5 + t.rng.next() * 9] as [number, number, number]).filter((c) => Math.sqrt(c[0] ** 2 + c[1] ** 2) > c[2] + 14); return (x, z) => { let h = 2.8 + (t.n(x, z, 80, 4) * 4.2 + t.n(x, z, 20, 2, 1) * 0.6) * t.hills; for (const c of cr) { const dx = x - c[0], dz = z - c[1], d = Math.sqrt(dx * dx + dz * dz) / c[2]; if (d < 1.8) h += c[2] * 0.2 * (d < 1 ? d * d * 1.5 - 1 : 0.5 * (1 - smooth(1, 1.8, d))) } return h } },
  mushroom: roll(56, 5.4, 0.9, 3.4),
  crystal: (t) => (x, z) => 3.2 + t.terrace((t.n(x, z, 58, 3) * 7.5 + t.ridge(x, z, 64, 3, 1) * 5) * t.hills, 3.1, 0.62) + t.n(x, z, 20, 2, 2) * 0.5,
  cherry: roll(72, 5.4, 0.4, 3.6),
} satisfies Record<string, ShapeFn>
