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
/** Less than this can hardly be seen: where nothing more of it is near, it goes by itself. */
const FAINT = 0.1
/** Ticks after which the clock of the edges begins anew; what the word of a place has more where an edge took it away, and where it is going. */
export const ROUND = 255, GONE = 1048576, GOES = 2097152

export interface Tile {
  /** Its number: row times how many there are in a row, and column. */ key: number
  /** How much lies at the middle of each place. */ a: Float32Array
  /** The step in which an edge went over each place: above 0 something came, below 0 it went. */ when: Int32Array
  /** The youngest of these, without its sign. */ hot: number
  /** How far an edge runs ahead or stays behind here, -1 to 1: no edge of anything that grows is a circle. */ rough: Float32Array
  /** What growth makes of each place: 0 nothing gets in, 1 as fast as anywhere. */ may?: Float32Array
  /** Where nothing gets on from one place to the next, for a wall or what stops it: 1 to the right, 2 to the next row. Laid out as P is, and there only if there is such a thing. */ shut?: Uint8Array
  /** Where things go by themselves: the step in which each place got it, below 0 that in which it was rid of it, 0 if neither. */ since?: Int32Array
  /** 1 where it is going, 0 where it is coming, for whoever shows it: leaves burn on the way there and grow on the way back. */ readonly back: Uint8Array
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
  /** What it lays goes by itself after a while: so it is laid where the edge runs, and not again behind it. */ brief?: boolean
  /** What has been said after it, as long as it is on its way: the last word counts. */ later?: Bounds
}
/** Square by square what newer ones have said: between which two amounts a place has to stay, two numbers for each place, or only two if they hold for all of the square. Is the first one below 0, whatever is no more than that goes. */
export type Bounds = Map<number, Float32Array>
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
/** What is kept of a number is rounded: so much more or less is the same. */ const SAME = 1e-6
/** What becomes of an amount there. */
const within = (B: Float32Array, i: number, v: number) => v <= SAME - B[i] ? 0 : v < B[i] ? B[i] : v > B[i + 1] ? B[i + 1] : v
/** Writes down what is said now at a place: no less than that comes, or no more than that is left; and whatever is no more than gone goes. */
function told(B: Float32Array, i: number, on: boolean, to: number, gone: number) {
  if (on) { if (to > B[i]) B[i] = to } else B[i] = B[i] <= gone ? Math.min(B[i], -gone) : Math.min(B[i], to); if (on ? to > B[i + 1] : to < B[i + 1]) B[i + 1] = to
}
/** The numbers of a square, two for each of its places. */
function roomIn(B: Bounds, k: number): Float32Array { let l = B.get(k); if (l && l.length > 2) return l; const all = new Float32Array(ALL * 2); for (let i = 0; i < all.length; i += 2) { all[i] = l ? l[0] : 0; all[i + 1] = l ? l[1] : 1 } B.set(k, l = all); return l }

type Wall = (x0: number, z0: number, x1: number, z1: number) => boolean

/** By square: how many of its places count, and which if not all do; and how much lay on them when somebody asked last, in which tile and at which turn of that. */
export type Counted = Map<number, { readonly many: number; readonly of?: Uint8Array; tile?: Tile; turn: number; sum: number }>

export class Cells {
  /** One number for each square that is alike all over; what the others have stands in tiles. */ readonly even: Float32Array
  readonly tiles: (Tile | undefined)[]; /** How many there are. */ many = 0
  /** All around the land. */ rim = 0
  /** Counts all changes. */ turn = 0
  /** Which of the squares that are alike all over are losing it: see back of a tile. */ readonly back: Uint8Array
  /** Squares in which something still grows. */ private readonly front = new Set<number>()
  /** Which squares have changed since somebody asked. */ readonly fresh = new Set<number>()
  /** Squares in which an edge runs, for whoever shows it: no rule looks at them. */ readonly edges = new Set<Tile>()
  /** The step it is now. */ now = 0
  /** How well something grows at a place, 0 to 1; asked once for each. Without it, everywhere alike. */ may?: (x: number, z: number) => number
  /** The walls that stand in a box, if there are any: is one of them at a place, or between two that lie beside each other? It may be thinner than they are apart. */ walls?: (x0: number, z0: number, x1: number, z1: number) => Wall | undefined
  /** Is told of every place that it has just come to, by square and number, or of a whole square: for other regions that it takes away there. */ eats?: (k: number, q: number) => void
  /** All of it goes by itself after a while. Then growth is a fire that passes: it is only handed on by what has just begun to burn. */ passes = false; /** For so many steps a place burns; 0 as long as nothing grows. */ private burns = 0
  /** cell: metres of a place. n: squares along the land. x0, z0: its corner. */
  constructor(readonly cell: number, readonly n: number, readonly x0: number, readonly z0: number, readonly seed = 0) { this.even = new Float32Array(n * n); this.back = new Uint8Array(n * n); this.tiles = new Array(n * n).fill(undefined) }
  /** Metres of a square. */ get side() { return this.cell * SIDE }

  // ---- questions ----
  /** What lies at the middle of a place, by its column and row. */
  get(i: number, j: number): number {
    const n = this.n, u = i >> 5, v = j >> 5; if (u < 0 || v < 0 || u >= n || v >= n) return this.rim; const k = v * n + u, t = this.tiles[k]; return t ? t.a[(j & 31) * SIDE + (i & 31)] : this.even[k]
  }
  /** The step in which an edge went over that place, below 0 as it went away; 0 if that is long ago. */
  crossed(i: number, j: number): number { const n = this.n, u = i >> 5, v = j >> 5; if (u < 0 || v < 0 || u >= n || v >= n) return 0; return this.tiles[v * n + u]?.when[(j & 31) * SIDE + (i & 31)] ?? 0 }
  /** All that whoever shows a place has to know of it, in one number: how much lies there in 4095 parts, in which of 255 ticks of eight steps an edge went over it, 0 for none, whether that brought it or took it away, and whether it is going now. */
  word(i: number, j: number): number {
    const n = this.n, u = i >> 5, v = j >> 5; if (u < 0 || v < 0 || u >= n || v >= n) return Math.round(this.rim * 4095); const k = v * n + u, t = this.tiles[k]; if (!t) return Math.round(this.even[k] * 4095) + this.back[k] * GOES
    const q = (j & 31) * SIDE + (i & 31), w = t.when[q]; return Math.round(t.a[q] * 4095) + (w ? (Math.floor(Math.abs(w) / 8) % ROUND + 1) * 4096 + (w < 0 ? GONE : 0) : 0) + t.back[q] * GOES
  }
  /** How much of an edge that brings it is at a place, 0 to 1: all of it where it has just come, and nothing any more after so many steps. */
  edge(x: number, z: number, steps: number): number {
    const u = (x - this.x0) / this.cell - 0.5, v = (z - this.z0) / this.cell - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (c: number, d: number) => { const w = this.crossed(i + c, j + d); return w > 0 ? Math.max(0, 1 - (this.now - w) / steps) : 0 }
    return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b
  }
  /** How much lies at a place in the world: evenly from the middle of one place to the next, exactly as it is drawn. */
  at(x: number, z: number): number {
    const u = (x - this.x0) / this.cell - 0.5, v = (z - this.z0) / this.cell - 0.5, most = this.n * SIDE; if (!(u >= 0 && v >= 0 && u < most && v < most)) return this.rim
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j >> 5) * this.n + (i >> 5), p = i & 31, q = j & 31, t = this.tiles[k]
    if (!t && p < 31 && q < 31) return this.even[k]
    const g = (c: number, d: number) => t && p + c < 32 && q + d < 32 ? t.a[(q + d) * SIDE + p + c] : this.get(i + c, j + d)
    return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b
  }
  /** The mean over a rectangle of the land, 0 to 1. known: where the same rectangle and the same places are asked for again and again, what has been found out of them so far. */
  share(x0: number, z0: number, x1: number, z1: number, inside?: (x: number, z: number) => boolean, known?: Counted): number {
    const { n, side, cell } = this; let sum = 0, all = 0
    for (let v = Math.max(0, Math.floor((z0 - this.z0) / side)); v < n && this.z0 + v * side < z1; v++) for (let u = Math.max(0, Math.floor((x0 - this.x0) / side)); u < n && this.x0 + u * side < x1; u++) {
      const k = v * n + u, t = this.tiles[k], X = this.x0 + u * side, Z = this.z0 + v * side, counts = (i: number, j: number) => { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell; return !(x < x0 || z < z0 || x > x1 || z > z1 || inside && !inside(x, z)) }
      let c = known?.get(k); if (!c) { const whole = !inside && X >= x0 && Z >= z0 && X + side <= x1 && Z + side <= z1, of = whole ? undefined : new Uint8Array(ALL); let many = whole ? ALL : 0; if (of) for (let j = 0, q = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, q++) if (counts(i, j)) { of[q] = 1; many++ } c = { many, of: many < ALL ? of : undefined, turn: -1, sum: 0 }; known?.set(k, c) }
      if (!c.many) continue; all += c.many; if (!t) { sum += this.even[k] * c.many; continue } if (c.tile !== t || c.turn !== t.turn) { const { of } = c; let s = 0; for (let q = 0; q < ALL; q++) if (!of || of[q]) s += t.a[q]; c.sum = s; c.tile = t; c.turn = t.turn } sum += c.sum
    } return all ? sum / all : this.at((x0 + x1) / 2, (z0 + z1) / 2)
  }

  // ---- squares ----
  private open(k: number): Tile {
    let t = this.tiles[k]; if (t) return t; const { n, cell, seed } = this, X = this.x0 + (k % n) * this.side, Z = this.z0 + Math.floor(k / n) * this.side, rough = new Float32Array(ALL)
    for (let j = 0, o = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, o++) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell; rough[o] = noise2(x * 0.012, z * 0.012, seed + 9) * 0.55 + noise2(x * 0.045, z * 0.045, seed + 5) * 0.5 + noise2(x * 0.13, z * 0.13, seed) * 0.4 + noise2(x * 0.41, z * 0.41, seed + 3) * 0.18 }
    this.tiles[k] = t = { key: k, a: new Float32Array(ALL).fill(this.even[k]), when: new Int32Array(ALL), hot: 0, rough, back: new Uint8Array(ALL).fill(this.back[k]), turn: 0 }; if (this.passes) t.since = new Int32Array(ALL).fill(this.even[k] > 0 ? LONG : 0); this.many++; return t
  }
  /** Something in it is another number now. */
  private touched(t: Tile) { this.news(t.key); t.turn = this.turn }
  /** That square is another one now, and so are those before it, which have its first places at their rim. */
  private news(k: number) { const { n, fresh } = this; this.turn++; for (const s of k % n ? k >= n ? [k, k - 1, k - n, k - n - 1] : [k, k - 1] : k >= n ? [k, k - n] : [k]) fresh.add(s) }
  private wake(k: number) {
    const { n, front } = this, u = k % n, v = Math.floor(k / n); front.add(k); if (u > 0) front.add(k - 1); if (u < n - 1) front.add(k + 1); if (v > 0) front.add(k - n); if (v < n - 1) front.add(k + n)
  }
  /** A place gets another number. Whether it comes or goes is settled at both ends and well past the middle: an edge that a fire holds against the snow would change its mind with every step. */
  private put(t: Tile, q: number, b: number, a: number) { t.a[q] = a; if (a > b ? b <= 0.02 || b < 0.65 && a >= 0.65 : b >= 0.98 || b > 0.35 && a <= 0.35) t.back[q] = a > b ? 0 : 1 }
  /** One number is enough for it, once it is alike all over and no edge glows there any more. */
  private close(t: Tile, all: number) { this.even[t.key] = all; this.back[t.key] = t.back[0]; this.tiles[t.key] = undefined; this.edges.delete(t); this.many--; this.news(t.key) }
  /** Squares whose edges have been cold for so many steps: whoever shows them forgets the glow. still: nothing is on its way; then a trace that nobody can see, with nothing more of it beside it, goes too, so that all of it can be gone. */
  cool(steps: number, still: boolean) {
    const { tiles, even, n } = this, most = (k: number) => { const t = tiles[k]; if (!t) return even[k]; let m = 0; for (const v of t.a) if (v > m) m = v; return m }
    for (const t of tiles) if (t) {
      if (t.hot && this.now - t.hot > steps) { t.hot = 0; t.when.fill(0); this.touched(t) } const first = t.a[0], much = still ? most(t.key) : 0
      if (much > 0 && much < FAINT) { const u = t.key % n, v = Math.floor(t.key / n); let alone = true; for (let b = Math.max(0, v - 1); b <= Math.min(n - 1, v + 1); b++) for (let a = Math.max(0, u - 1); a <= Math.min(n - 1, u + 1); a++) { const k = b * n + a; if (tiles[k] ? most(k) >= FAINT : even[k] > 0) alone = false } if (alone) { t.a.fill(0); t.since?.fill(-this.now); this.touched(t); if (!t.hot) this.close(t, 0); continue } }
      if (!t.hot && t.a.every((v) => v === first)) this.close(t, first)
    }
  }

  // ---- what comes and goes ----
  /** All of it at once, as snow that falls everywhere: k is how far that has got, 0 to 1. later: what has been said since at some places. */
  flood(on: boolean, amount: number, k: number, later?: Bounds) {
    const to = on ? amount * k : 1 - amount * k, { even, now } = this; if (on ? this.rim < to : this.rim > to) this.rim = to
    for (let i = 0; i < even.length; i++) {
      const B = later?.get(i), many = !!B && B.length > 2, at = (q: number) => Math.max(B![q], Math.min(B![q + 1], to)), one = B ? at(0) : to; let t = this.tiles[i]
      if (!t) { if (on ? even[i] >= to : even[i] <= to) continue; if (!many) { if (on ? even[i] < one : even[i] > one) { if (even[i] < 0.5 && one >= 0.5) this.eats?.(i, -1); even[i] = one; this.back[i] = on ? 0 : 1; this.news(i) } continue } t = this.open(i) }
      let some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q], a = many ? at(q * 2) : one; if (on ? b < a : b > a) { this.put(t, q, b, a); if (b < 0.5 !== a < 0.5) { t.when[q] = on ? now : -now; if (t.since) t.since[q] = on ? LONG : 0; if (on) this.eats?.(i, q) } some = true } } if (some) { t.hot = now; this.edges.add(t); this.touched(t); if (k >= 1 && t.a.every((v) => v === to)) this.close(t, to) }
    } this.turn++; if (k >= 1) this.front.clear()
  }
  /**
   * Lays a stroke on the land as far as it has got. was: how far that was the last time, so what is finished is left alone. The last word counts: it keeps to what was said after it (o.later), and writes down for older ones that are still on their way
   * where they have nothing to say any more. What is taken away is gone up to the edge, and with it every trace that is thinner than what is taken: so the same words undo what they have done.
   */
  press(o: Stroke, was = -1e9, older: readonly Bounds[] = NONE) {
    const { n, side, cell, now } = this, { on, x, z, r, half, c, s, line, amount, soft, torn, reach, only, brief } = o, far = soft + torn, all = !on && amount >= 1; let x0 = x, z0 = z, x1 = x, z1 = z
    if (line) for (let i = 0; i < line.length; i += 2) { x0 = Math.min(x0, line[i]); x1 = Math.max(x1, line[i]); z0 = Math.min(z0, line[i + 1]); z1 = Math.max(z1, line[i + 1]) }
    const wide = half ? Math.abs(half[0] * c) + Math.abs(half[1] * s) : r, deep = half ? Math.abs(half[0] * s) + Math.abs(half[1] * c) : r, out = line ? r : 0; x0 = Math.max(x0 - wide, x - reach - out) - far; x1 = Math.min(x1 + wide, x + reach + out) + far; z0 = Math.max(z0 - deep, z - reach - out) - far; z1 = Math.min(z1 + deep, z + reach + out) + far
    const u0 = Math.max(0, Math.floor((x0 - this.x0) / side)), u1 = Math.min(n - 1, Math.floor((x1 - this.x0) / side)), v0 = Math.max(0, Math.floor((z0 - this.z0) / side)), v1 = Math.min(n - 1, Math.floor((z1 - this.z0) / side)), full = on ? amount : 1 - amount
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const k = v * n + u, X = this.x0 + u * side, Z = this.z0 + v * side, B = o.later?.get(k); let t = this.tiles[k]
      // The nearest and the farthest corner of the square decide whether there is anything to do in it at all.
      const nx = Math.max(X - x, 0, x - X - side), nz = Math.max(Z - z, 0, z - Z - side), fx = Math.max(Math.abs(X - x), Math.abs(X + side - x)), fz = Math.max(Math.abs(Z - z), Math.abs(Z + side - z)), near = Math.sqrt(nx * nx + nz * nz), most = Math.sqrt(fx * fx + fz * fz)
      if (near > reach + out + far || !line && most < was - far) continue; const way = line && nearby(line, X + side / 2, Z + side / 2, r + far + side * 0.71); if (way && !way.length) continue
      if (!t && !B && !half && !line && most < Math.min(r, reach) - far) { // all of it lies within
        for (const O of older) { const l = O.get(k); if (!l) O.set(k, new Float32Array(on ? [full, 1] : [all ? -1 : 0, full])); else for (let i = 0; i < l.length; i += 2) told(l, i, on, full, all ? 1 : 0) } if (on ? this.even[k] < full : this.even[k] > full) { if (this.even[k] < 0.5 && full >= 0.5) this.eats?.(k, -1); this.even[k] = full; this.back[k] = on ? 0 : 1; this.news(k); this.wake(k) } continue
      }
      if (!t && !older.length && (on ? this.even[k] >= full : this.even[k] <= full)) continue
      t ??= this.open(k); const { a, when, rough } = t, tell = older.length ? older.map((O) => roomIn(O, k)) : NOTHING, many = B && B.length > 2 ? 2 : 0; let some = false, lo = 2, hi = -1
      for (let j = 0, q = 0; j < SIDE; j++) {
        const pz = Z + (j + 0.5) * cell, dz = pz - z; for (let i = 0; i < SIDE; i++, q++) {
          const px = X + (i + 0.5) * cell, dx = px - x, b = a[q]; let went = Math.sqrt(dx * dx + dz * dz), past = went - r // how far it is from where it begins, and outside its outline
          if (half) { const a1 = Math.abs(dx * c - dz * s) - half[0] + r, b1 = Math.abs(dx * s + dz * c) - half[1] + r, a2 = a1 > 0 ? a1 : 0, b2 = b1 > 0 ? b1 : 0; past = Math.sqrt(a2 * a2 + b2 * b2) + Math.min(Math.max(a1, b1), 0) - r } else if (way) { past = along(way, px, pz) - r; went = WENT }
          const e = rough[q] * torn; let w = 0.5 - (Math.max(went - reach, past) + e) / soft; if (w > 0 && (!only || only(px, pz))) {
            const again = brief && Math.min(1, 0.5 - (Math.max(went - was, past) + e) / soft) >= Math.min(1, w); w = w >= 1 ? 1 : w * w * (3 - 2 * w); let to = on ? amount * w : all && w >= 0.5 ? 0 : 1 - amount * w; if (B) to = within(B, q * many, to); for (const l of tell) told(l, q * 2, on, to, all ? w : 0)
            if (all && b <= w + SAME && !(B && B[q * many] > 0)) to = 0; if ((on ? to > b : to < b) && !again) { this.put(t, q, b, to); some = true; if (b < 0.5 !== to < 0.5) { when[q] = on ? now : -now; if (t.since) t.since[q] = on ? now || 1 : 0; t.hot = now; this.edges.add(t); if (on) this.eats?.(k, q) } }
          }
          const h = a[q]; if (h < lo) lo = h; if (h > hi) hi = h
        }
      }
      if (some) { this.touched(t); this.wake(k) } if (lo === hi && !t.hot && !older.length) this.close(t, lo)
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
            a += q * f * (D * by + (back ? -K * b * (1 - b) * (1 - b) : K * b * b * (1 - b))); a = a < LEAST ? 0 : a > 1 - LEAST ? 1 : a; const d = Math.abs(a - b); if (d > moved) moved = d; if (b < 0.5 !== a < 0.5) { t.when[o] = back ? -now : now; if (t.since) t.since[o] = back ? 0 : now; t.hot = now; this.edges.add(t); if (!back) this.eats?.(k, o) } if (a !== b) this.put(t, o, b, a)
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
  /** Another region has come to a place, or to all of a square (q below 0), and takes it away there. now: the step it is. */
  lose(k: number, q: number, now: number) {
    let t = this.tiles[k]; if (!t) { if (!this.even[k]) return; if (q < 0) { this.even[k] = 0; this.back[k] = 1; this.news(k); this.wake(k); return } t = this.open(k) } let some = false
    for (let i = q < 0 ? 0 : q; i < (q < 0 ? ALL : q + 1); i++) { const b = t.a[i]; if (!b) continue; this.put(t, i, b, 0); if (b >= 0.5) { t.when[i] = -now; t.hot = now; this.edges.add(t) } if (t.since) t.since[i] = -now; some = true } if (some) { this.touched(t); this.wake(k) }
  }
  /** What has grown in this step does not get on where another region lies that takes it away: on char nothing creeps back before that has healed. */
  yields(o: Cells) {
    const { now } = this; for (const k of this.front) {
      const t = this.tiles[k], u = o.tiles[k]; if (k % BEAT !== now % BEAT || !t || !u && o.even[k] < 0.5) continue; let some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (!b || u && u.a[q] < 0.5) continue; this.put(t, q, b, 0); if (b >= 0.5) { t.when[q] = -now; t.hot = now; this.edges.add(t) } if (t.since) t.since[q] = -now; some = true } if (some) this.touched(t)
    }
  }
  /** The same once more, for whoever wants to know what becomes of it. */
  copy(): Cells {
    const c = new Cells(this.cell, this.n, this.x0, this.z0, this.seed); c.even.set(this.even); c.back.set(this.back); c.rim = this.rim; c.now = this.now; c.passes = this.passes; c.many = this.many
    this.tiles.forEach((t, k) => { if (t) c.tiles[k] = { ...t, a: t.a.slice(), when: t.when.slice(), since: t.since?.slice(), back: t.back.slice() } }); return c
  }
  /**
   * All of it in letters, for whoever keeps it: how much lies at each place, in 63 parts, and where things go by themselves also how long ago each has caught fire: in fours of steps from 1 on, 63 for long ago, 0 for not at all.
   * One after the other: which number it is, and at how many places on end.
   */
  write(): string[] {
    const { now, even, tiles } = this, all = (one: (k: number) => number, of: (t: Tile, q: number) => number) => {
      let s = '', v = 0, n = 0; const add = (w: number, many: number) => { if (w !== v) { if (n) { s += LETTERS[v]; for (; n > 31; n = Math.floor(n / 32)) s += LETTERS[32 + n % 32]; s += LETTERS[n] } v = w; n = 0 } n += many }
      for (let k = 0; k < even.length; k++) { const t = tiles[k]; if (!t) add(one(k), ALL); else for (let q = 0; q < ALL; q++) add(of(t, q), 1) } add(-1, 0); return s
    }
    const l = [all((k) => Math.round(even[k] * 63), (t, q) => Math.round(t.a[q] * 63))]; if (this.passes) l.push(all((k) => even[k] > 0 ? 63 : 0, (t, q) => { const s = t.since![q]; return s > 0 ? Math.min(63, 1 + ((now - s) >> 2)) : s === LONG ? 63 : 0 })); return l
  }
  /** Lays it as it was written down, and what burned then burns on. */
  read([much, young]: readonly string[]) {
    const { even, tiles, now } = this, all = (s: string, to: (k: number, q: number, n: number, w: number) => void) => {
      for (let i = 0, k = 0, q = 0; i < s.length;) { const w = LETTERS.indexOf(s[i++]); let n = 0; for (let m = 1, d = 32; d > 31; m *= 32) { d = LETTERS.indexOf(s[i++]); n += d % 32 * m } for (; n > 0 && k < even.length;) { const m = Math.min(n, ALL - q); to(k, q, m, w); n -= m; q += m; if (q === ALL) { q = 0; k++ } } }
    }; this.front.clear(); this.edges.clear()
    all(much, (k, q, n, w) => {
      const a = w / 63; if (n === ALL) { if (tiles[k]) { tiles[k] = undefined; this.many-- } even[k] = a; this.back[k] = 0; this.news(k); return } const t = this.open(k); if (!q) { t.when.fill(0); t.back.fill(0); t.hot = 0 }
      t.a.fill(a, q, q + n); t.since?.fill(0, q, q + n); if (q + n === ALL) this.touched(t)
    })
    if (young) all(young, (k, q, n, w) => { if (!w || !tiles[k] && n === ALL) return; const t = this.open(k); if (w === 63) { t.since!.fill(LONG, q, q + n); return } const s = Math.max(1, now - (w - 1) * 4); for (let e = q; e < q + n; e++) { t.since![e] = s; if (t.a[e] >= 0.5) t.when[e] = s } t.hot = Math.max(t.hot, s); this.edges.add(t) }); this.stir()
  }
  /** Everything gets so much more of it, up to a share: snow that falls. */
  rise(by: number, most: number) {
    if (this.rim < most) this.rim = Math.min(most, this.rim + by); const { even } = this
    for (let k = 0; k < even.length; k++) { const t = this.tiles[k]; if (!t) { if (even[k] < most) { even[k] = Math.min(most, even[k] + by); this.back[k] = 0; this.news(k) } continue } let some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (b < most) { this.put(t, q, b, Math.min(most, b + by)); some = true } } if (some) this.touched(t); else if (!t.hot && t.a.every((v) => v === most)) this.close(t, most) }
  }
  /** What has come as far as from there goes up to another amount at once. What lies lower was cleared, and stays so. */
  lift(from: number, to: number) {
    if (this.rim >= from) this.rim = Math.max(this.rim, to); const { even } = this; for (let k = 0; k < even.length; k++) { const t = this.tiles[k]; if (!t) { if (even[k] >= from && even[k] < to) { even[k] = to; this.news(k) } continue } let some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (b >= from && b < to) { this.put(t, q, b, to); some = true } } if (some) this.touched(t) }
  }
  /** Everything loses so much of itself: what is not renewed goes by itself. Each call does the squares whose turn it is. */
  fade(by: number) {
    const { even, now, burns } = this; if (this.rim > 0 && now % BEAT === 0) this.rim = Math.max(0, this.rim - by)
    for (let k = now % BEAT; k < even.length; k += BEAT) { const t = this.tiles[k]; if (!t) { if (even[k] > 0) { even[k] = Math.max(0, even[k] - by); this.back[k] = 1; this.news(k) } continue }
      let left = 0, some = false; for (let q = 0; q < ALL; q++) { const b = t.a[q]; if (!b) continue; if (burns) { const s = t.since![q]; if (s ? s > 0 && now - s <= burns : b < 0.5) { left += b; continue } } /* it has only just caught fire */ const a = b - by < LEAST ? 0 : b - by; this.put(t, q, b, a); some = true; if (!a && t.since) t.since[q] = -now; if (b >= 0.5 && a < 0.5) { t.when[q] = -now; t.hot = now; this.edges.add(t) } left += a } if (!left && !t.hot) this.close(t, 0); else if (left || some /* also by the last of it, or whoever asks for the share hears that there is some */) this.touched(t) }
  }
}
const WIDE = SIDE + 2, /** A square with a row of its neighbours all around. */ P = new Float64Array(WIDE * WIDE), OLD = new Uint8Array(WIDE * WIDE + WIDE), CUT = new Uint8Array(WIDE * WIDE), /** Since ever: such a place takes no part in growth before it is rid of it. */ LONG = -1e9
/** Nothing more comes to a place, or to all of a square if q is below 0: another region has taken it away there. */
export function shut(B: Bounds, k: number, q: number) { if (q < 0) { B.set(k, new Float32Array([-1, 0])); return } const l = roomIn(B, k); l[q * 2] = -1; l[q * 2 + 1] = 0 }
const NONE: readonly Bounds[] = [], NOTHING: readonly Float32Array[] = []
/** The pieces of a line of points that come within r of a place: x, z, x, z of each, and how far along the line it begins. */
function nearby(l: readonly number[], x: number, z: number, r: number): number[] {
  const near: number[] = []; for (let i = 0, went = 0; i + 3 < l.length; i += 2) { const one = [l[i], l[i + 1], l[i + 2], l[i + 3], went]; if (along(one, x, z) < r) near.push(...one); went += Math.sqrt((l[i + 2] - l[i]) ** 2 + (l[i + 3] - l[i + 1]) ** 2) } return near
}
/** How far along the line the place is that along() has found nearest. */ let WENT = 0
/** Metres from a place to pieces of a line. */
function along(l: readonly number[], x: number, z: number): number {
  let best = Infinity; for (let i = 0; i + 4 < l.length; i += 5) { const ax = l[i], az = l[i + 1], dx = l[i + 2] - ax, dz = l[i + 3] - az, m = dx * dx + dz * dz; let t = m > 0 ? ((x - ax) * dx + (z - az) * dz) / m : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = ax + dx * t - x, v = az + dz * t - z, d = u * u + v * v; if (d < best) { best = d; WENT = l[i + 4] + t * Math.sqrt(m) } } return Math.sqrt(best)
}
