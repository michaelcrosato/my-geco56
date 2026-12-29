// The line that a run goes along. It is worked out ahead, half a metre at a time, and forgotten behind, so it never ends and never grows. Whoever
// knows how far along it somebody is, how far to the right and how high, asks here where in the world that is.
import { clamp, noise2, smooth, wrapAngle } from '../../core/math'

/** Metres between two samples, and how many are kept: what lies further back than that is gone. */ const STEP = 0.5, KEPT = 2048, MASK = KEPT - 1
export interface Bends {
  /** Metres of the radius of its tightest bend; 0: it goes straight on. */ radius: number
  /** Metres it goes down with every metre, below 0 up; and how much it waves up and down besides. */ down: number; waves: number
  /** It comes round again before it is so many metres from where it began: numbers far from the middle of the world are coarse. */ home: number
  /** It goes round an island: the sea is always on the right, and the middle of the island so many metres to the left. */ round?: number
  seed: number
}
/** Samples of a corner, which make a quarter of a turn together, and the radius on which the middle of the way goes round it. */ const TURN = 11; export const ROUND = TURN * STEP / (Math.PI / 2)

export class Way {
  private readonly x = new Float64Array(KEPT); private readonly y = new Float64Array(KEPT); private readonly z = new Float64Array(KEPT); private readonly a = new Float64Array(KEPT); private readonly g = new Float64Array(KEPT)
  /** The number of the last sample. */ private last = 0; private quiet: { from: number; to: number }[] = []; private corners: { at: number; to: number }[] = []
  /** The middle of the island. */ readonly mid = { x: 0, z: 0 }
  constructor(readonly o: Bends, start: { x: number; y: number; z: number }, yaw = 0) { this.mid.x = start.x + Math.cos(yaw) * (o.round ?? 0); this.mid.z = start.z - Math.sin(yaw) * (o.round ?? 0); this.x[0] = start.x; this.y[0] = start.y; this.z[0] = start.z; this.a[0] = yaw; this.g[0] = 0 }
  /** So far it is known, in metres. */ get end() { return this.last * STEP }
  /** Goes straight and level there: over a gap, on a bridge. Say it before the way gets there. */
  straight(from: number, to: number) { this.quiet.push({ from, to }); this.quiet = this.quiet.filter((q) => q.to > this.end - 60) }
  /** Turns by a quarter there, to the left (-1) or to the right (1): the middle of the bend lies at `at`. */
  corner(at: number, to: number) { this.corners.push({ at, to }); this.corners = this.corners.filter((q) => q.at > this.end - 60); this.straight(at - 26, at + 26) }
  /** Works out what comes, up to a place. */
  grow(to: number) {
    const { x, y, z, a, g, o } = this; while (this.last * STEP < to) {
      const i = this.last & MASK, k = ++this.last, j = k & MASK, s = (k - 0.5) * STEP; let calm = smooth(0, 60, s); for (const q of this.quiet) calm = Math.min(calm, 1 - smooth(q.from - 24, q.from, s) * (1 - smooth(q.to, q.to + 24, s)))
      let bend = 0; if (o.radius) {
        bend = clamp(noise2(s / 118, 3.7, o.seed) * 1.7 + noise2(s / 47, 9.1, o.seed) * 0.5, -1, 1) * calm
        // Far out it turns for home, by and by.
        const r = Math.hypot(x[i], z[i]), out = o.round ? 0 : smooth(o.home * 0.55, o.home, r); if (out > 0) bend = bend * (1 - out) + clamp(wrapAngle(Math.atan2(-x[i], -z[i]) - a[i]) * 1.4, -1, 1) * out * calm
        bend /= o.radius
      }
      // Round an island it goes for ever, a little nearer to the sea here, a little further off there.
      if (o.round) bend += 1 / o.round - clamp((o.round - Math.hypot(x[i] - this.mid.x, z[i] - this.mid.z)) / 9e3, -0.004, 0.004)
      for (const c of this.corners) if (Math.abs(k - Math.round(c.at / STEP)) <= TURN >> 1) bend = -c.to / ROUND
      const grade = -o.down + (noise2(s / 64, 5.3, o.seed + 1) * 0.075 + noise2(s / 27, 1.9, o.seed + 1) * 0.03) * o.waves * calm, fall = o.down > 0.1 ? Math.min(grade, -0.03) : grade /* whoever goes down a mountain never has to climb */, yaw = a[i] + bend * STEP, mid = a[i] + bend * STEP / 2; g[j] = g[i] + (fall - g[i]) * 0.12
      a[j] = yaw; x[j] = x[i] + Math.sin(mid) * STEP; z[j] = z[i] + Math.cos(mid) * STEP; y[j] = y[i] + g[j] * STEP
    }
  }
  private at(s: number) { return clamp(s / STEP, Math.max(0, this.last - KEPT + 2), this.last - 1e-6) }
  /** Which way it goes there, in radians: 0 along +Z, growing to the left. */
  yaw(s: number) { const f = this.at(s), i = Math.floor(f), k = f - i, { a } = this; return a[i & MASK] + (a[i + 1 & MASK] - a[i & MASK]) * k }
  /** How it rises there: metres up for each metre on. */ rise(s: number) { const f = this.at(s), i = Math.floor(f), { g } = this; return g[i & MASK] + (g[i + 1 & MASK] - g[i & MASK]) * (f - i) }
  /** How hard it bends there: radians to the left for each metre. */ bend(s: number) { const i = Math.floor(this.at(s)), { a } = this; return (a[i + 1 & MASK] - a[i & MASK]) / STEP }
  /** Height of the way itself. Down a mountain it came from farther up. */ level(s: number) { const f = this.at(s), i = Math.floor(f), { y } = this; return y[i & MASK] + (y[i + 1 & MASK] - y[i & MASK]) * (f - i) + this.above(s) }
  private above(s: number) { return s < 0 && this.o.down > 0.1 ? -s * this.o.down : 0 }
  /** The place in the world so many metres along, to the right of the middle and over the ground. Before its beginning it goes straight back. */
  place<T extends { x: number; y: number; z: number }>(s: number, right: number, up: number, out: T): T {
    const f = this.at(s), i = Math.floor(f), k = f - i, p = i & MASK, q = i + 1 & MASK, { x, y, z, a } = this, yaw = a[p] + (a[q] - a[p]) * k, sin = Math.sin(yaw), cos = Math.cos(yaw), over = s < 0 ? s : 0; if (over) up += this.above(s)
    out.x = x[p] + (x[q] - x[p]) * k - cos * right + sin * over; out.y = y[p] + (y[q] - y[p]) * k + up; out.z = z[p] + (z[q] - z[p]) * k + sin * right + cos * over; return out
  }
  /** Where along it a place in the world is, near a guess: for what comes from outside. */
  nearest(p: { x: number; z: number }, guess: number, reach = 12): number { let best = guess, d = Infinity; for (let s = guess - reach; s <= guess + reach; s += STEP) { const i = Math.floor(this.at(s)) & MASK, q = (this.x[i] - p.x) ** 2 + (this.z[i] - p.z) ** 2; if (q < d) { d = q; best = s } } return best }
}
