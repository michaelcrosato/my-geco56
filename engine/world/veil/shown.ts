// What the graphics card knows of a region: a table with one word for each square of the land, and a leaf of the book for each square that is not alike all over (gpu/book.ts). Only what has changed is sent.
import { COVER, LEAF, type Book } from '../../gpu/book'
import { SIDE, type Cells } from './cells'
import { FIRST, ROW, writeLook, type Look } from './looks'
import { EDGE, ROUND } from './wgsl'

/** This word of a table is the number of a leaf, and not how much lies there. */ const OWN = 8388608
export class Shown {
  private readonly table: number; private readonly long: number; private readonly leaves = new Map<number, number>()
  constructor(private readonly book: Book, private readonly cells: Cells) { this.long = Math.ceil(cells.n * cells.n / LEAF); this.table = book.take(this.long); for (let k = 0; k < cells.n * cells.n; k++) cells.fresh.add(k) }
  /** Writes its row, the i-th of all, and the squares that have changed. between: heights below and above which nothing of it is seen. falls: it comes from the sky, so none of it lies under a roof. */
  write(i: number, look: Look, between: readonly [number, number], falls: boolean) {
    const { book, cells, leaves, table } = this, { floats: f } = book, at = FIRST + i * ROW, c = cells; writeLook(f, at, look); f[at] = c.x0; f[at + 1] = c.z0; f[at + 2] = 1 / c.cell; f[at + 3] = c.n; f[at + 4] = table; f[at + 5] = c.rim; f[at + 7] = between[0]; f[at + 8] = between[1]; f[at + 46] = +falls; book.changed(at, ROW)
    if (!c.fresh.size) return; const { n } = c, all = new Set<number>(); for (const k of c.fresh) { all.add(k); if (k % n) all.add(k - 1); if (k >= n) { all.add(k - n); if (k % n) all.add(k - n - 1) } } c.fresh.clear() // those before it have its first row and column in them
    let lo = Infinity, hi = -1; for (const k of all) {
      const own = this.uneven(k); let leaf = leaves.get(k); if (own && leaf === undefined) leaves.set(k, leaf = book.take()); else if (!own && leaf !== undefined) { book.give(leaf); leaves.delete(k) }
      book.ints[table + k] = own ? OWN + (leaf! - COVER) / LEAF : Math.round(c.even[k] * 4095); if (k < lo) lo = k; if (k > hi) hi = k; if (own) this.fill(k, leaf!)
    } book.changed(table + lo, hi - lo + 1)
  }
  /** Does it take more than one number? Also where only its neighbours are others: up to them it is drawn evenly. */
  private uneven(k: number) {
    const { cells: c } = this; if (c.tiles[k]) return true; const u = k % c.n * SIDE, v = Math.floor(k / c.n) * SIDE, e = c.even[k]; if (u + SIDE >= c.n * SIDE || v + SIDE >= c.n * SIDE) return e !== c.rim || c.get(u + SIDE, v) !== e || c.get(u, v + SIDE) !== e
    if (!c.tiles[k + 1] && !c.tiles[k + c.n] && !c.tiles[k + c.n + 1]) return c.even[k + 1] !== e || c.even[k + c.n] !== e || c.even[k + c.n + 1] !== e
    for (let i = 0; i <= SIDE; i++) if (c.get(u + SIDE, v + i) !== e || c.get(u + i, v + SIDE) !== e) return true; return false
  }
  private fill(k: number, at: number) {
    const { cells: c, book: { ints } } = this, u = k % c.n * SIDE, v = Math.floor(k / c.n) * SIDE; for (let j = 0, o = at; j < EDGE; j++) for (let i = 0; i < EDGE; i++, o++) { const w = c.crossed(u + i, v + j); ints[o] = Math.round(c.get(u + i, v + j) * 4095) + (w ? (Math.floor(Math.abs(w) / 8) % ROUND + 1) * 4096 + (w < 0 ? 1048576 : 0) : 0) }
    this.book.changed(at, EDGE * EDGE)
  }
  /** It is no longer there. */ end() { for (const l of this.leaves.values()) this.book.give(l); this.leaves.clear(); this.book.give(this.table, this.long) }
}
