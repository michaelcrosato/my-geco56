// What a land of kilometres looks like where nobody has shaped it: ranges with valleys between them, basins that hold lakes, and on all of it the small hills that belong to the biome.
// Only numbers go in and out, the same on every machine; a thread beside the game works with it too.
import { noise2, Rng, smooth } from '../../core/math'
import { duneRidge, Tools, type Horizon, type ShapeFn } from '../shape'

/** Noise that leaves out what is too small for the net it is worked out for (cell metres from point to point): from afar that would only flicker. What is left keeps its height. */
export class Broad extends Tools {
  /** Metres from point to point. */ cell = 0
  private fit(metres: number, octaves: number) { let n = 0; for (let w = metres; n < octaves && w > this.cell * 2.1; w /= 2.03) n++; return n }
  override n = (x: number, z: number, metres: number, octaves = 4, k = 0) => {
    const most = this.cell ? this.fit(metres, octaves) : octaves; let a = x / metres + 31.7 * k, b = z / metres - 17.3 * k, sum = 0, amp = 1, all = 0; const seed = this.seed + k * 13
    for (let i = 0; i < octaves; i++) { if (i < most) { sum += amp * noise2(a, b, seed + i * 7); a = a * 2.03 + 17.3; b = b * 2.03 - 9.1 } all += amp; amp *= 0.5 } return sum / all
  }
  override ridge = (x: number, z: number, metres: number, octaves = 5, k = 0) => {
    const most = this.cell ? this.fit(metres, octaves) : octaves; let a = x / metres + 11.3 * k, b = z / metres + 23.1 * k, sum = 0, amp = 0.5, was = 1; const seed = this.seed + 5 + k * 13
    for (let i = 0; i < octaves; i++) { if (i >= most) { sum += amp * was * 0.62; break } let n = 1 - Math.abs(noise2(a, b, seed + i * 7)); n *= n; sum += n * amp * was; was = n; amp *= 0.5; a = a * 2.03 + 11.7; b = b * 2.03 - 5.3 } sum *= 1.15; return sum > 1 ? 1 : sum
  }
}
/** Bowls with a rim, one or none in every square of so many metres. */
function bowls(x: number, z: number, wide: number, seed: number) {
  const i0 = Math.floor(x / wide), j0 = Math.floor(z / wide); let h = 0
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const a = noise2(i * 0.731 + 0.31, j * 0.619 + 0.17, seed) * 3.1, b = noise2(i * 0.577 + 0.53, j * 0.813 + 0.41, seed + 3) * 3.1, u = a - Math.floor(a), v = b - Math.floor(b); if (u + v < 0.7) continue
    const r = wide * (0.14 + 0.24 * v), dx = x - (i + 0.25 + 0.5 * u) * wide, dz = z - (j + 0.25 + 0.5 * v) * wide, d = Math.sqrt(dx * dx + dz * dz) / r; if (d < 1.8) h += r * 0.24 * (d < 1 ? Math.max(-1, d * d * 1.7 - 1.1) : 0.6 * (1 - smooth(1, 1.8, d)))
  } return h
}
/** So large is the land for which the shape of a biome was drawn: from the middle to the edge. */ export const DRAWN = 300
/** Around the middle, where players start, it is as gentle as in a small land. */ const HOME: [number, number] = [150, 620]

/** A burning mountain: where it stands, how far its foot reaches, how high its rim and how wide its crater are. */
export interface Cone { x: number; z: number; r: number; h: number; hole: number }
export function coneOf(seed: number, half: number): Cone { const a = (seed % 360) / 57.29578, d = half * 0.5, r = Math.min(1100, half * 0.42); return { x: Math.round(Math.sin(a) * d), z: Math.round(Math.cos(a) * d), r, h: Math.round(r * 0.46), hole: Math.round(r * 0.115) } }
export interface Relief { cone?: Cone; seed: number; half: number; hills: number; level: number | null; horizon: Horizon; far: number; /** The biome's own shape has a coast. */ ocean: boolean }
/** Heights of a land that is so large: x, z, and how many metres lie from point to point. */
export function relief(shape: ShapeFn, o: Relief): (x: number, z: number, cell?: number) => number {
  const { half, hills, horizon, far, ocean, cone } = o, k = DRAWN / half, high = (1 / k) ** 0.75, wet = o.level !== null, low = o.level ?? 0, own = (h: number) => new Broad(o.seed % 997, h, hills, low, new Rng(`relief/${o.seed}`))
  // The biome's shape twice: drawn large, with its coasts and mountains, and at its own size, where it is all inland.
  const wide = own(DRAWN), near = own(1e9), T = own(half), big = shape(wide), small = shape(near), lift = ocean ? 0 : mean(small)
  return (x, z, cell = 0) => {
    T.cell = near.cell = cell; wide.cell = cell * k; const r = Math.sqrt(x * x + z * z), out = smooth(HOME[0], HOME[1], r), fine = cell > 24 ? 0 : ocean ? T.n(x, z, 64, 4, 21) * 4.6 * hills : small(x, z) - lift
    let h = ocean ? low + (big(x * k, z * k) - low) * high : lift + (big(x * k, z * k) - lift) * high * out * 0.8; const land = ocean ? smooth(1.5, 16, h - low) : 1, away = cone ? Math.sqrt((x - cone.x) ** 2 + (z - cone.z) ** 2) / cone.r : 9, range = smooth(0.02, 0.36, T.n(x, z, 2700, 2, 51) + (ocean ? 0.12 : 0)) * out * land * hills * smooth(0.6, 1.25, away)
    if (wet && !ocean) h += (T.n(x, z, 3300, 3, 52) * 34 + 5) * out * Math.min(1, hills) * (1 - range * 0.7)
    if (horizon === 'peaks') { const m = T.ridge(x, z, 1250, 6, 53), n = T.n(x, z, 900, 2, 54) * 0.5 + 0.5; h += range * (m * m * 0.85 + m * 0.2) * (250 + 260 * n) * far }
    else if (horizon === 'hills') { const m = T.ridge(x, z, 900, 5, 53); h += range * (46 + T.n(x, z, 620, 3, 54) * 40 + m * m * 60) * far + T.n(x, z, 380, 3, 55) * 11 * out * hills * land }
    else if (horizon === 'mesas') { const m = T.n(x, z, 760, 4, 53); h += out * hills * (T.terrace(smooth(-0.08, 0.3, m) * 150 + smooth(0.2, 0.42, T.n(x, z, 300, 3, 55)) * 64, 31, 0.8) - 6) * far }
    else if (horizon === 'dunes') { const m = T.n(x, z, 1150, 3, 56); h += out * hills * (duneRidge(T, x, z, 240, 6) * 30 * smooth(0.25, 0, m) + T.n(x, z, 900, 2, 54) * 16 + T.terrace(smooth(0.16, 0.36, m) * 130, 32, 0.8)) * far }
    else if (horizon === 'spires') { const m = T.n(x, z, 190, 2, 53); h += out * hills * (range * T.ridge(x, z, 800, 5, 54) * 130 + smooth(0.16, 0.52, m) ** 2 * 120) * far }
    else if (horizon === 'craters') { const m = T.ridge(x, z, 1000, 5, 53); h += out * hills * (range * m * m * 230 + bowls(x, z, 520, o.seed % 251) + bowls(x + 170, z + 90, 170, o.seed % 251 + 9)) * far }
    else if (horizon === 'plain') h += out * hills * (T.n(x, z, 1100, 3, 53) * 15 + smooth(0.34, 0.5, T.n(x, z, 430, 3, 54)) * 34) * far
    else { const m = T.ridge(x, z, 760, 5, 53); h += range * m * m * 190 * far * smooth(6, 60, h - low) + smooth(2, 40, h - low) * T.n(x, z, 340, 3, 55) * 9 * hills } // islands, a coast
    if (cone && away < 1) { // it rises ever steeper to the rim, and falls into the crater behind it
      const u = 1 - away, w = cone.hole / cone.r, rim = (1 - w) ** 2.3, wild = T.n(x, z, 260, 4, 57) * 26 * u; h += (away < w ? rim * (0.8 + 0.2 * smooth(0.45, 1, away / w)) : u ** 2.3) * cone.h / rim + wild * smooth(w * 0.7, w * 1.6, away) }
    return h + fine * (1 - 0.35 * range) * land * smooth(0.05, 0.5, away)
  }
}
/** How high a small land lies on the whole. */
function mean(f: (x: number, z: number) => number) { let s = 0; for (let i = 0; i < 64; i++) s += f((i % 8 - 3.5) * 47.3, ((i >> 3) - 3.5) * 53.9); return s / 64 }
