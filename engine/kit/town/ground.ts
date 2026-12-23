// The shape of the land a town stands on, as numbers only: heights, water, rock, woods and good soil. The same everywhere, whatever draws it.
import { clamp, noise2, Rng, smooth } from '../../core/math'
import { pickNamed } from '../../core/errors'

export type TownLand = 'river' | 'bay' | 'island' | 'valley' | 'desert' | 'snow' | 'planet'
/** Metres across a cell. */ export const S = 2
export const WATER = 1, STEEP = 2, ROCK = 4, LOW = 8
/** How far high water rises. */ export const FLOOD = 0.62
interface Lie { /** How wooded, 0 to 1. */ woods: number; hills: number; /** Outcrops of rock. */ rocks: number; /** Where the hall stands, in shares of the size from the middle. */ start: [number, number]; /** Metres to the nearest water; below 0 in it. */ dry: (x: number, z: number, H: number, w: number) => number }
const hyp = Math.hypot
const LIES: Record<TownLand, Lie> = {
  river: { woods: 0.62, hills: 1, rocks: 5, start: [0.04, -0.1], dry: (x, z, H, w) => { const sea = H * 0.74 - x + w * 5 + Math.sin(z * 0.09) * 3, bed = z - 7 - Math.sin(x * 0.085) * 7 - w * 3, half = 2.6 + smooth(-H * 0.2, H * 0.8, x) * 3.4; return Math.min(sea, Math.abs(bed) - half) } },
  bay: { woods: 0.6, hills: 1, rocks: 5, start: [0, -0.02], dry: (x, z, H, w) => Math.min(hyp(x * 0.8, z + H * 1.22) - H * 0.86 + w * 5, z + H * 0.93 + w * 3 + Math.abs(x) * 0.1) },
  island: { woods: 0.55, hills: 0.9, rocks: 4, start: [0, -0.16], dry: (x, z, H, w) => H * 0.8 + w * 9 - hyp(x, z * 1.06) - Math.max(0, 6 - hyp(x - H * 0.5, z + H * 0.55)) * 1.5 },
  valley: { woods: 0.8, hills: 1.7, rocks: 6, start: [0.05, -0.12], dry: (x, z, H, w) => Math.min(hyp((x - H * 0.18) * 0.7, z - H * 0.24) - H * 0.17 + w * 3, Math.abs(x - H * 0.18 + Math.sin(z * 0.1) * 5 + w * 2) - 1.9 + smooth(H * 0.2, H * 0.45, z) * 0) },
  desert: { woods: 0.2, hills: 0.8, rocks: 7, start: [0.02, -0.06], dry: (x, z, H, w) => Math.min(Math.abs(z - 9 - Math.sin(x * 0.07) * 6 - w * 4) - 2.8, hyp(x + H * 0.32, z - 8) - 6 + w * 3) },
  snow: { woods: 0.6, hills: 1.3, rocks: 5, start: [0, 0], dry: (x, z, H, w) => Math.min(z + H * 0.62 + w * 6 + Math.sin(x * 0.08) * 4, Math.abs(x - H * 0.42 + Math.sin(z * 0.09) * 5) - 2.4 + smooth(-H * 0.5, H * 0.5, z) * 0.6) },
  planet: { woods: 0.3, hills: 1.1, rocks: 7, start: [0, -0.05], dry: (x, z, H, w) => Math.min(hyp(x - H * 0.46, z - H * 0.2) - 7 + w * 3, hyp(x + H * 0.52, z + H * 0.34) - 9 + w * 4, hyp(x + H * 0.2, z - H * 0.62) - 8 + w * 3) },
}
export class Ground {
  readonly half: number; readonly flags: Uint8Array; /** Good soil, 0 to 1. */ readonly rich: Float32Array; /** Trees at the beginning: 0 none, 100 grown. */ readonly trees: Uint8Array; readonly start: [number, number]; readonly heights: Float32Array
  private lie: Lie; private seed: number; private knobs: { x: number; z: number; r: number }[] = []
  constructor(readonly kind: TownLand, readonly n: number, seed: number | string) {
    this.lie = pickNamed(LIES, kind, 'land', 'g.town'); const H = this.half = n * S / 2, rng = new Rng(`town/${kind}/${seed}`), L = this.lie; this.seed = rng.int(1, 9999); const N = n * n; this.flags = new Uint8Array(N); this.rich = new Float32Array(N); this.trees = new Uint8Array(N); this.heights = new Float32Array(N)
    // The hall: the nearest level, dry place to where this land wants it.
    const want = [Math.round(n / 2 + L.start[0] * n), Math.round(n / 2 + L.start[1] * n)], open = (c: number, r: number, m: number) => { for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) if (this.dry(this.x(c + i), this.z(r + j)) < 2.4) return false; return true }
    let best = want, far = 1e9; for (let r = 6; r < n - 6; r++) for (let c = 6; c < n - 6; c++) { const d = hyp(c - want[0], r - want[1]) + Math.abs(this.dry(this.x(c), this.z(r)) - 10) * 0.8; if (d < far && open(c, r, 3)) { far = d; best = [c, r] } } this.start = [best[0], best[1]]
    const hx = this.x(best[0]), hz = this.z(best[1]); this.flat = [hx, hz]
    for (let i = 0, t = 0; i < L.rocks && t < 400; t++) { const a = rng.range(0, 6.283), d = i ? rng.range(18, H * 0.92) : rng.range(15, 20), x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d, r = rng.range(2.6, 4.4); if (Math.abs(x) > H - 6 || Math.abs(z) > H - 6 || this.dry(x, z) < r + 3 || this.knobs.some((k) => hyp(k.x - x, k.z - z) < 15)) continue; this.knobs.push({ x, z, r }); i++ }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c, x = this.x(c), z = this.z(r), h = this.heights[i] = this.height(x, z); let lo = h, hi = h; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const q = this.height(x + a * 0.95, z + b * 0.95); lo = Math.min(lo, q); hi = Math.max(hi, q) }
      let f = 0; const near = Math.min(99, ...this.knobs.map((k) => hyp(k.x - x, k.z - z) - k.r)); if (h < 0.02 || lo < -0.14) f |= WATER; else { if (near < 0.4) f |= ROCK; else if (hi - lo > 1.15) f |= STEEP; if (h < FLOOD - 0.02) f |= LOW } this.flags[i] = f
      const wet = this.dry(x, z), soil = clamp(0.5 + noise2(x * 0.06, z * 0.06, this.seed + 3) * 0.7 + smooth(14, 2, wet) * 0.25); this.rich[i] = soil
      const wood = noise2(x * 0.075, z * 0.075, this.seed + 5) * 0.75 + noise2(x * 0.2, z * 0.2, this.seed + 6) * 0.35, home = hyp(x - hx, z - hz), grove = Math.max(0, 1 - Math.abs(home - 17) / 6) * smooth(0.2, 0.9, Math.sin(Math.atan2(z - hz, x - hx) * 2 + this.seed)) * 0.5
      if (!(f & (WATER | ROCK)) && home > 7.5 && wet > 1.2) { const p = clamp((wood + grove + (L.woods - 0.5) * 0.9) * 2.1) * (f & STEEP ? 0.6 : 1); if (rng.next() < p * 0.86) this.trees[i] = 60 + rng.int(0, 40) } else rng.next()
    }
  }
  private flat: [number, number] = [0, 0]
  /** Middle of a column. */ x(c: number) { return (c - this.n / 2 + 0.5) * S } /** Middle of a row. */ z(r: number) { return (r - this.n / 2 + 0.5) * S }
  /** Metres to the nearest water; below 0 in it. */
  dry(x: number, z: number) { return this.lie.dry(x, z, this.half, noise2(x * 0.055, z * 0.055, this.seed) + 0.25 * noise2(x * 0.21, z * 0.21, this.seed + 1)) }
  height(x: number, z: number) {
    const d = this.dry(x, z), k = this.kind, s = this.seed; if (d < 0) return Math.max(-2.6, d * 0.3 - 0.12 * smooth(0, -1, d))
    const H = this.half, home = this.flat[0] || this.flat[1] ? hyp(x - this.flat[0], z - this.flat[1]) : 99, rim = Math.max(Math.abs(x), Math.abs(z)), away = smooth(16, 42, home) * 0.5 + smooth(H * 0.62, H * 1.15, rim) * 0.75, open = smooth(1, 15, d)
    let y = smooth(0, 2.2, d) * 0.4 + smooth(3, 16, d) * 0.62 + open * noise2(x * 0.045, z * 0.045, s + 2) * 0.5 * smooth(6, 16, home)
    const hill = Math.max(0, noise2(x * 0.034, z * 0.034, s + 4) + 0.12); y += open * away * hill * hill * 13 * this.lie.hills + open * smooth(H * 0.98, H * 1.7, rim) * (3 + 5 * hill) * this.lie.hills
    if (k === 'desert') y += open * smooth(8, 24, home) * 0.32 * Math.sin(x * 0.35 + z * 0.16 + noise2(x * 0.05, z * 0.05, s) * 5); if (k === 'planet') { const c = Math.abs(noise2(x * 0.05, z * 0.05, s + 8)); y -= open * smooth(10, 20, home) * smooth(0.12, 0, c) * 0.5 }
    for (const q of this.knobs) { const e = hyp(q.x - x, q.z - z); if (e < q.r + 1) y += smooth(q.r + 0.8, q.r * 0.35, e) * (1.1 + 0.25 * q.r) }
    return y
  }
}
