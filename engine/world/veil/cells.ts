// How much of something lies where, 0 to 1: the numbers of a region, worked out in steps and the same on every machine. Nothing in here knows a scene, a picture or a clock on the wall.
// The land is cut into squares of 32 by 32 places. Where all of a square is alike one number stands for it, so a region costs what its edges cost, on eight kilometres as on eighty metres.
import { noise2 } from '../../core/math'

/** Places along a square. */
export const SIDE = 32
const ALL = SIDE * SIDE
/** Less than this is nothing, or the first breath of a front would keep the whole land awake. */
const LEAST = 0.004
/** Growth goes on in every sixth step, not for all squares in the same one. */
export const BEAT = 6

export interface Tile {
  /** Its number: row times how many there are in a row, and column. */ key: number
  /** How much lies at the middle of each place. */ a: Float32Array
  /** The step in which an edge went over each place: above 0 something came, below 0 it went. */ when: Int32Array
  /** The youngest of these, without its sign. */ hot: number
  /** How far an edge runs ahead or stays behind here, -1 to 1: no edge of anything that grows is a circle. */ rough: Float32Array
  /** What growth makes of each place: 0 nothing gets in, 1 as fast as anywhere. */ may?: Float32Array
  /** Where nothing gets on from one place to the next, for a wall or what stops it: 1 to the right, 2 to the next row. Laid out as P is, and there only if there is such a thing. */ shut?: Uint8Array
  /** Where things go by themselves: the step in which each place got it, below 0 that in which it was rid of it, 0 if neither. */ since?: Int32Array
  /** Another number after each change, that no square ever had before: for whoever shows it. */ turn: number
}
/** Something that comes or goes at a place: a round one, a rectangle, or a line. */
export interface Stroke {
  /** Does it come, or go? */ on: boolean
  /** Where it begins. */ x: number; z: number
  /** Metres to its edge: of a round one from the middle, of a line to both sides, of a rectangle how round its corners are. */ r: number
  /** Half its width and depth, if it is a rectangle, and which way that is turned. */ half?: readonly [number, number]; c: number; s: number
  /** Points of a line instead: x, z, x, z. */ line?: readonly number[]
  /** How much of it there will be. */ amount: number
  /** Metres over which its edge goes from nothing to all. */ soft: number
  /** Metres by which its edge is torn. */ torn: number
  /** How far it has got: metres from where it begins. */ reach: number
  /** Leaves out places for which this is false: another room behind the wall. */ only?: (x: number, z: number) => boolean
}

type Wall = (x0: number, z0: number, x1: number, z1: number) => boolean

export class Cells {
  /** One number for each square that is alike all over; what the others have stands in tiles. */ readonly even: Float32Array
  readonly tiles: (Tile | undefined)[]; /** How many there are. */ many = 0
  /** All around the land. */ rim = 0
  /** Counts all changes. */ turn = 0
  /** Squares in which something still grows. */ private readonly front = new Set<number>()
  /** Which squares have changed since somebody asked. */ readonly fresh = new Set<number>()
  /** Squares in which an edge runs, for whoever shows it: no rule looks at them. */ readonly edges = new Set<Tile>()
  /** The step it is now. */ now = 0
  /** How well something grows at a place, 0 to 1; asked once for each. Without it, everywhere alike. */ may?: (x: number, z: number) => number
  /** The walls that stand in a box, if there are any: is one of them at a place, or between two that lie beside each other? It may be thinner than they are apart. */ walls?: (x0: number, z0: number, x1: number, z1: number) => Wall | undefined
  /** All of it goes by itself after a while. Then growth is a fire that passes: it is only handed on by what has just begun to burn. */ passes = false; /** For so many steps a place burns; 0 as long as nothing grows. */ private burns = 0
  /** cell: metres of a place. n: squares along the land. x0, z0: its corner. */
  constructor(readonly cell: number, readonly n: number, readonly x0: number, readonly z0: number, readonly seed = 0) { this.even = new Float32Array(n * n); this.tiles = new Array(n * n).fill(undefined) }
  /** Metres of a square. */ get side() { return this.cell * SIDE }

  // ---- questions ----
  /** What lies at the middle of a place, by its column and row. */
  get(i: number, j: number): number {
    const n = this.n, u = i >> 5, v = j >> 5; if (u < 0 || v < 0 || u >= n || v >= n) return this.rim; const k = v * n + u, t = this.tiles[k]; return t ? t.a[(j & 31) * SIDE + (i & 31)] : this.even[k]
  }
  /** The step in which an edge went over that place, below 0 as it went away; 0 if that is long ago. */
  crossed(i: number, j: number): number { const n = this.n, u = i >> 5, v = j >> 5; if (u < 0 || v < 0 || u >= n || v >= n) return 0; return this.tiles[v * n + u]?.when[(j & 31) * SIDE + (i & 31)] ?? 0 }
  /** How much lies at a place in the world: evenly from the middle of one place to the next, exactly as it is drawn. */
  at(x: number, z: number): number {
    const u = (x - this.x0) / this.cell - 0.5, v = (z - this.z0) / this.cell - 0.5, most = this.n * SIDE; if (!(u >= 0 && v >= 0 && u < most && v < most)) return this.rim
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j >> 5) * this.n + (i >> 5), p = i & 31, q = j & 31, t = this.tiles[k]
    if (!t && p < 31 && q < 31) return this.even[k]
    const g = (c: number, d: number) => t && p + c < 32 && q + d < 32 ? t.a[(q + d) * SIDE + p + c] : this.get(i + c, j + d)
    return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b
  }
  /** The mean over a rectangle of the land, 0 to 1. */
  share(x0: number, z0: number, x1: number, z1: number, inside?: (x: number, z: number) => boolean): number {
    const { n, side, cell } = this; let sum = 0, all = 0
    for (let v = Math.max(0, Math.floor((z0 - this.z0) / side)); v < n && this.z0 + v * side < z1; v++) for (let u = Math.max(0, Math.floor((x0 - this.x0) / side)); u < n && this.x0 + u * side < x1; u++) {
      const k = v * n + u, t = this.tiles[k], X = this.x0 + u * side, Z = this.z0 + v * side, whole = !inside && X >= x0 && Z >= z0 && X + side <= x1 && Z + side <= z1
      if (whole && !t) { sum += this.even[k] * ALL; all += ALL; continue }
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell; if (!whole && (x < x0 || z < z0 || x > x1 || z > z1 || inside && !inside(x, z))) continue; sum += t ? t.a[j * SIDE + i] : this.even[k]; all++ }
    } return all ? sum / all : this.at((x0 + x1) / 2, (z0 + z1) / 2)
  }

  // ---- squares ----
  private open(k: number): Tile {
    let t = this.tiles[k]; if (t) return t; const { n, cell, seed } = this, X = this.x0 + (k % n) * this.side, Z = this.z0 + Math.floor(k / n) * this.side, rough = new Float32Array(ALL)
    for (let j = 0, o = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, o++) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell; rough[o] = noise2(x * 0.012, z * 0.012, seed + 9) * 0.55 + noise2(x * 0.045, z * 0.045, seed + 5) * 0.5 + noise2(x * 0.13, z * 0.13, seed) * 0.4 + noise2(x * 0.41, z * 0.41, seed + 3) * 0.18 }
    this.tiles[k] = t = { key: k, a: new Float32Array(ALL).fill(this.even[k]), when: new Int32Array(ALL), hot: 0, rough, turn: 0 }; if (this.passes) t.since = new Int32Array(ALL).fill(this.even[k] > 0 ? LONG : 0); this.many++; return t
  }
  /** Something in it is another number now. */
  private touched(t: Tile) { this.news(t.key); t.turn = this.turn }
  /** That square is another one now, and so are those before it, which have its first places at their rim. */
  private news(k: number) { const { n, fresh } = this; this.turn++; for (const s of k % n ? k >= n ? [k, k - 1, k - n, k - n - 1] : [k, k - 1] : k >= n ? [k, k - n] : [k]) fresh.add(s) }
  private wake(k: number) {
    const { n, front } = this, u = k % n, v = Math.floor(k / n); front.add(k); if (u > 0) front.add(k - 1); if (u < n - 1) front.add(k + 1); if (v > 0) front.add(k - n); if (v < n - 1) front.add(k + n)
  }
  /** One number is enough for it, once it is alike all over and no edge glows there any more. */
  private close(t: Tile, all: number) { this.even[t.key] = all; this.tiles[t.key] = undefined; this.edges.delete(t); this.many--; this.news(t.key) }
  /** Squares whose edges have been cold for so many steps: whoever shows them forgets the glow. */
  cool(steps: number) { for (const t of this.tiles) if (t && t.hot && this.now - t.hot > steps) { t.hot = 0; t.when.fill(0); this.touched(t); const first = t.a[0]; if ((first === 0 || first === 1) && t.a.every((v) => v === first)) this.close(t, first) } }

  // ---- what comes and goes ----
  /** All of it at once, as snow that falls everywhere: k is how far that has got, 0 to 1. */
  flood(on: boolean, amount: number, k: number) {
    const to = on ? amount * k : 1 - amount * k, { even, now } = this; if (on ? this.rim < to : this.rim > to) this.rim = to
    for (let i = 0; i < even.length; i++) {
      const t = this.tiles[i]; if (!t) { if (on ? even[i] < to : even[i] > to) { even[i] = to; this.news(i) } continue }
      let some = false; for (let q = 0; q < ALL; q++) { const v = t.a[q]; if (on ? v < to : v > to) { t.a[q] = to; if (v < 0.5 !== to < 0.5) { t.when[q] = on ? now : -now; if (t.since) t.since[q] = on ? LONG : 0 } some = true } } if (some) { t.hot = now; this.edges.add(t); this.touched(t); if (k >= 1 && t.a.every((v) => v === to)) this.close(t, to) }
    } this.turn++; if (k >= 1) this.front.clear()
  }
  /** Lays a stroke on the land as far as it has got. was: how far that was the last time, so what is finished is left alone. */
  press(o: Stroke, was = -1e9) {
    const { n, side, cell, now } = this, { on, x, z, r, half, c, s, line, amount, soft, torn, reach, only } = o, far = soft + torn; let x0 = x, z0 = z, x1 = x, z1 = z
    if (line) for (let i = 0; i < line.length; i += 2) { x0 = Math.min(x0, line[i]); x1 = Math.max(x1, line[i]); z0 = Math.min(z0, line[i + 1]); z1 = Math.max(z1, line[i + 1]) }
    const wide = half ? Math.abs(half[0] * c) + Math.abs(half[1] * s) : r, deep = half ? Math.abs(half[0] * s) + Math.abs(half[1] * c) : r, out = line ? r : Infinity; x0 = Math.max(x0 - wide, x - reach - out) - far; x1 = Math.min(x1 + wide, x + reach + out) + far; z0 = Math.max(z0 - deep, z - reach - out) - far; z1 = Math.min(z1 + deep, z + reach + out) + far
    const u0 = Math.max(0, Math.floor((x0 - this.x0) / side)), u1 = Math.min(n - 1, Math.floor((x1 - this.x0) / side)), v0 = Math.max(0, Math.floor((z0 - this.z0) / side)), v1 = Math.min(n - 1, Math.floor((z1 - this.z0) / side)), full = on ? amount : 1 - amount
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const k = v * n + u, X = this.x0 + u * side, Z = this.z0 + v * side; let t = this.tiles[k]
      // The nearest and the farthest corner of the square decide whether there is anything to do in it at all.
      const nx = Math.max(X - x, 0, x - X - side), nz = Math.max(Z - z, 0, z - Z - side), fx = Math.max(Math.abs(X - x), Math.abs(X + side - x)), fz = Math.max(Math.abs(Z - z), Math.abs(Z + side - z)), near = Math.sqrt(nx * nx + nz * nz), most = Math.sqrt(fx * fx + fz * fz)
      if (near > reach + far || most < was - far) continue
      if (!t && (on ? this.even[k] >= full : this.even[k] <= full)) continue
      if (!half && !line && most < Math.min(r, reach) - far) { // all of it lies within
        if (!t) { this.even[k] = full; this.news(k); this.wake(k); continue }
      }
      t ??= this.open(k); const { a, when, rough } = t; let some = false, lo = 2, hi = -1
      for (let j = 0, q = 0; j < SIDE; j++) {
        const pz = Z + (j + 0.5) * cell, dz = pz - z; for (let i = 0; i < SIDE; i++, q++) {
          const px = X + (i + 0.5) * cell, dx = px - x, d = Math.sqrt(dx * dx + dz * dz); let e = d - Math.min(reach, half || line ? reach : r)
          if (half) { const a1 = Math.abs(dx * c - dz * s) - half[0] + r, b1 = Math.abs(dx * s + dz * c) - half[1] + r, a2 = a1 > 0 ? a1 : 0, b2 = b1 > 0 ? b1 : 0; e = Math.max(e, Math.sqrt(a2 * a2 + b2 * b2) + Math.min(Math.max(a1, b1), 0) - r) } else if (line) e = Math.max(e - r, along(line, px, pz) - Math.min(r, reach))
          e += rough[q] * torn; let w = 0.5 - e / soft; const b = a[q]; if (w > 0 && (!only || only(px, pz))) { w = w >= 1 ? 1 : w * w * (3 - 2 * w); const to = on ? amount * w : 1 - amount * w; if (on ? to > b : to < b) { a[q] = to; some = true; if (b < 0.5 !== to < 0.5) { when[q] = on ? now : -now; if (t.since) t.since[q] = on ? now || 1 : 0; t.hot = now; this.edges.add(t) } } }
          const h = a[q]; if (h < lo) lo = h; if (h > hi) hi = h
        }
      }
      if (some) { this.touched(t); this.wake(k) } if (lo === hi && !t.hot) this.close(t, lo)
    }
  }
  /** How many squares something still grows in. */ get growing() { return this.front.size }
  /** Wakes everything that has an edge, after it was told to grow. */
  stir() { for (const t of this.tiles) if (t) this.wake(t.key); for (let k = 0; k < this.even.length; k++) if (this.even[k] > 0 && !this.tiles[k]) { const { n } = this, u = k % n; if (u < n - 1 && this.even[k + 1] !== this.even[k] || k + n < this.even.length && this.even[k + n] !== this.even[k]) this.wake(k) } }
  /**
   * Lets it spread from where it is, speed metres in a second; below 0 it draws back as fast. Heat runs like that along a fuse: each place takes a little from its neighbours, and what has some makes more of it by itself. So a front is as steep
   * everywhere, goes round what stops it, and closes behind it. Each call does the squares whose turn it is.
   */
  grow(speed: number) {
    const { front, n, tiles, even, cell, now } = this; if (!speed || !front.size) return; const back = speed < 0, c = Math.abs(speed) * 1.12 /* what rounding and small numbers left out take away */, w = Math.max(0.6, cell * 1.2), D = c * w / (cell * cell), K = 2 * c / w, dt = BEAT / 60, parts = Math.max(1, Math.ceil(D * dt * 4 / 0.8)), q = dt / parts, burns = this.burns = this.passes && !back ? Math.ceil(480 * w / c) : 0 // eight times what the front takes for its own width
    for (const k of front) {
      if (k % BEAT !== now % BEAT) continue; const u = k % n, v = Math.floor(k / n); let t = tiles[k]
      if (!t) { // alike all over: it only wakes when something else stands at its rim
        const e = even[k], X = u * SIDE, Z = v * SIDE; let edge = false; for (let i = 0; i < SIDE && !edge; i += 1) edge = Math.abs(this.get(X - 1, Z + i) - e) > LEAST || Math.abs(this.get(X + SIDE, Z + i) - e) > LEAST || Math.abs(this.get(X + i, Z - 1) - e) > LEAST || Math.abs(this.get(X + i, Z + SIDE) - e) > LEAST
        if (!edge || (back ? e === 0 : e === 1)) { front.delete(k); continue } t = this.open(k)
      }
      const may = t.may ??= this.soil(t), s = burns ? this.burnt(t) : t.shut; let moved = 0, lo = 2, hi = -1
      for (let p = 0; p < parts; p++) {
        for (let i = 0; i < SIDE; i++) { P[(i + 1) * WIDE] = this.get(u * SIDE - 1, v * SIDE + i); P[(i + 1) * WIDE + SIDE + 1] = this.get(u * SIDE + SIDE, v * SIDE + i); P[i + 1] = this.get(u * SIDE + i, v * SIDE - 1); P[(SIDE + 1) * WIDE + i + 1] = this.get(u * SIDE + i, v * SIDE + SIDE) } for (let j = 0; j < SIDE; j++) P.set(t.a.subarray(j * SIDE, j * SIDE + SIDE), (j + 1) * WIDE + 1)
        lo = 2; hi = -1; for (let j = 0, o = 0, m = WIDE + 1; j < SIDE; j++, m += 2) for (let i = 0; i < SIDE; i++, o++, m++) {
          const f = burns && OLD[m] ? 0 : may[o], b = P[m]; let a = b; if (f > 0) {
            const by = s ? (s[m - 1] & 1 ? 0 : P[m - 1] - b) + (s[m] & 1 ? 0 : P[m + 1] - b) + (s[m - WIDE] & 2 ? 0 : P[m - WIDE] - b) + (s[m] & 2 ? 0 : P[m + WIDE] - b) : P[m - 1] + P[m + 1] + P[m - WIDE] + P[m + WIDE] - 4 * b
            a += q * f * (D * by + (back ? -K * b * (1 - b) * (1 - b) : K * b * b * (1 - b))); a = a < LEAST ? 0 : a > 1 - LEAST ? 1 : a; const d = Math.abs(a - b); if (d > moved) moved = d; if (b < 0.5 !== a < 0.5) { t.when[o] = back ? -now : now; if (t.since) t.since[o] = back ? 0 : now; t.hot = now; this.edges.add(t) } t.a[o] = a
          }
          if (a < lo) lo = a; if (a > hi) hi = a
        }
      }
      if (moved > 1e-5) { this.touched(t); if (u > 0) front.add(k - 1); if (u < n - 1) front.add(k + 1); if (v > 0) front.add(k - n); if (v < n - 1) front.add(k + n) } else front.delete(k)
      if (lo === hi && !t.hot && !(burns && lo)) { this.close(t, lo); front.delete(k) }
    }
  }
  /** Cuts off what has burnt out, until some time after it has come back: it hands on nothing, and does not catch fire from those beside it. Gives back where nothing gets through, walls and all. */
  private burnt(t: Tile): Uint8Array {
    const { n, tiles, even, now, burns } = this, X = t.key % n * SIDE - 1, Z = Math.floor(t.key / n) * SIDE - 1; for (let j = 0, m = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++, m++) {
      const x = X + i, z = Z + j, u = x >> 5, v = z >> 5; if (u < 0 || v < 0 || u >= n || v >= n) { OLD[m] = 1; continue } const k = v * n + u, q = tiles[k]; if (!q) { OLD[m] = even[k] > 0 ? 1 : 0; continue } const o = (z & 31) * SIDE + (x & 31), s = q.since![o]; OLD[m] = (s > 0 ? now - s > burns : s < 0 ? now + s <= burns : q.a[o] >= 0.5) ? 1 : 0
    } for (let m = 0; m < WIDE * WIDE; m++) CUT[m] = (t.shut ? t.shut[m] : 0) | (OLD[m] || OLD[m + 1] ? 1 : 0) | (OLD[m] || OLD[m + WIDE] ? 2 : 0); return CUT
  }
  /** How well it grows at each place of a square: never quite the same, so that no front is a line. And where nothing gets through. */
  private soil(t: Tile) {
    const { n, cell, side, seed } = this, far = cell < 1 ? 0 : 0.3 /* on a land that is seen from the air it runs ahead here and stays behind there, though as fast as it was told on the whole: else a fire is a disc */, X = this.x0 + (t.key % n) * side, Z = this.z0 + Math.floor(t.key / n) * side, wall = this.walls?.(X - cell, Z - cell, X + side + cell, Z + side + cell), may = (x: number, z: number) => wall?.(x, z, x, z) ? 0 : this.may ? this.may(x, z) : 1, f = new Float32Array(ALL); for (let j = 0, o = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, o++) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell, k = 1 + 0.55 * noise2(x * 0.21, z * 0.21, seed + 11) + 0.3 * noise2(x * 0.7, z * 0.7, seed + 17) + far * noise2(x * 0.026, z * 0.026, seed + 13); f[o] = Math.max(0.12, k) * may(x, z) } if (!wall && !this.may) return f
    const shut = new Uint8Array(WIDE * WIDE), at = (i: number) => (i - 0.5) * cell; let any = false; for (let j = 0, m = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++, m++) P[m] = i && j && i <= SIDE && j <= SIDE ? f[(j - 1) * SIDE + i - 1] : may(X + at(i), Z + at(j))
    for (let j = 0, m = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++, m++) { const x = X + at(i), z = Z + at(j); let s = 0; if (i <= SIDE && (!P[m] || !P[m + 1] || wall?.(x, z, x + cell, z))) s = 1; if (j <= SIDE && (!P[m] || !P[m + WIDE] || wall?.(x, z, x, z + cell))) s |= 2; if (s) any = true; shut[m] = s }
    if (any) t.shut = shut; return f
  }
  /** Everything gets so much more of it, up to a share: snow that falls. */
  rise(by: number, most: number) {
    if (this.rim < most) this.rim = Math.min(most, this.rim + by); const { even } = this
    for (let k = 0; k < even.length; k++) { const t = this.tiles[k]; if (!t) { if (even[k] < most) { even[k] = Math.min(most, even[k] + by); this.news(k) } continue } let some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (b < most) { t.a[q] = Math.min(most, b + by); some = true } } if (some) this.touched(t); else if (!t.hot && t.a.every((v) => v === most)) this.close(t, most) }
  }
  /** Everything loses so much of itself: what is not renewed goes by itself. Each call does the squares whose turn it is. */
  fade(by: number) {
    const { even, now, burns } = this; if (this.rim > 0 && now % BEAT === 0) this.rim = Math.max(0, this.rim - by)
    for (let k = now % BEAT; k < even.length; k += BEAT) { const t = this.tiles[k]; if (!t) { if (even[k] > 0) { even[k] = Math.max(0, even[k] - by); this.news(k) } continue }
      let left = 0; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (!b) continue; if (burns) { const s = t.since![q]; if (s ? s > 0 && now - s <= burns : b < 0.5) { left += b; continue } } /* it has only just caught fire */ const a = b - by < LEAST ? 0 : b - by; t.a[q] = a; if (!a && t.since) t.since[q] = -now; if (b >= 0.5 && a < 0.5) { t.when[q] = -now; t.hot = now; this.edges.add(t) } left += a } if (!left && !t.hot) this.close(t, 0); else if (left) this.touched(t) }
  }
}
const WIDE = SIDE + 2, /** A square with a row of its neighbours all around. */ P = new Float64Array(WIDE * WIDE), OLD = new Uint8Array(WIDE * WIDE + WIDE), CUT = new Uint8Array(WIDE * WIDE), /** Since ever: such a place takes no part in growth before it is rid of it. */ LONG = -1e9
/** Metres from a place to a line of points. */
function along(l: readonly number[], x: number, z: number): number {
  let best = Infinity; for (let i = 0; i + 3 < l.length; i += 2) { const ax = l[i], az = l[i + 1], dx = l[i + 2] - ax, dz = l[i + 3] - az, m = dx * dx + dz * dz; let t = m > 0 ? ((x - ax) * dx + (z - az) * dz) / m : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = ax + dx * t - x, v = az + dz * t - z, d = u * u + v * v; if (d < best) best = d } return Math.sqrt(best)
}
