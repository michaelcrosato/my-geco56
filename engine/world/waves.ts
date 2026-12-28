// The waves that things make: numbers alone, in fixed steps, the same to the last bit on every machine. Whatever presses the water leaves waves that run as on deep water: the longer, the faster. That draws the feathered
// wake of a boat, the rings of a stone, the train of small ones behind a swimmer, all by itself.
// How it is done: water that stands higher than what is around it sinks the faster the narrower the hill is (w² = g k). No sum over neighbours says that, but four of them on nets of cells ever twice as wide do, to within a
// few percent for all waves from 2 to 30 m. Only tiles in which something moves are worked out, so a calm sea costs nothing.
// Nothing here pumps itself up: the sums give back what they take, a little is lost on every step, and what presses holds the water down to a depth instead of pushing without end.

/** Cells along a side of a tile, metres of a cell, metres of a tile. */
export const SIDE = 32, CELL = 0.5, TILE = SIDE * CELL
/** What draws a crest down, in metres per second squared. Everything in a game falls faster than it really does (Physics.gravity), and its waves run a little faster. */
export const FALL = 15
/** How many nets lie over each other, and how strongly each of them pulls: a least squares fit to k for cells of half a metre and steps of 1/15 s. For other cells it grows with their size. */
const NETS = 4, PULL = [0.3055, 0.6031, 0.5767, 2.9842].map((k) => k * FALL)
/** Steps of the game from one moment of the waves to the next, and the seconds between them. */
export const EVERY = 4, DT = EVERY / 60
/** What is left of a wave after such a step, and the acceleration downwards at which a crest topples and turns white. */
const KEEP = 0.988, TOPPLES = 0.43 * FALL
/** Foam goes slowly at first and then altogether. */
const FROTH = 0.984, FADES = 0.0022
/** What moves less than this many metres is calm. A wave that high wakes the next tile. */
const CALM = 0.003, WAKES = 0.007
/** Cells along a side of a net with the rim it borrows from its neighbours. */
const WIDE = Array.from({ length: NETS }, (_, l) => (SIDE >> l) + 2), nets = () => WIDE.map((w) => new Float32Array(w * w)), cells = () => new Float32Array(SIDE * SIDE)
/** The eight tiles around one: x, z. The opposite of the k-th is the (7 - k)-th. */
const ROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const

/** Where a tile is not open water. For each net and cell: how much of it is water, how freely waves cross it along x and along z. A wall shuts all nets, a pole only its share. */
interface Banks { open: Float32Array; whole: Float32Array[]; along: Float32Array[]; across: Float32Array[] }

export class Tile {
  /** Height of the water over its level, now and one moment ago; how fast it rises; how much foam lies on it. */ e = cells(); was = cells(); v = cells(); foam = cells(); froth = cells()
  /** What presses it down now, and how deep whatever floats there lies in it, now and a moment ago. Only where something does. */ press?: Float32Array; sunk?: Float32Array; sank?: Float32Array; pressed = false; bore = false
  readonly H = nets(); readonly A = nets(); banks?: Banks; readonly near: (Tile | undefined)[] = []; /** Moments for which nothing has moved. */ still = 0; /** Its number among all, for whoever draws it. */ turn = 0
  constructor(public x: number, public z: number) {}
}
const keyOf = (x: number, z: number) => (x + 32768) * 65536 + (z + 32768)

export class Waves {
  readonly tiles: Tile[] = []; private at = new Map<number, Tile>(); private spare: Tile[] = []; /** Counts the moments. */ turn = 0
  constructor(/** May there be waves in this tile? */ readonly may: (x: number, z: number) => boolean, /** Finds out where a new tile is open: fills in 0 to 1 for each of its cells, or says that all of it is. */ readonly survey: (x: number, z: number, open: Float32Array) => boolean, readonly most = 144) {}
  tile(x: number, z: number) { return this.at.get(keyOf(x, z)) }
  /** The tile there, woken if it slept. */
  wake(x: number, z: number): Tile | undefined {
    const key = keyOf(x, z), old = this.at.get(key); if (old) return old; if (this.tiles.length >= this.most || !this.may(x, z)) return
    const t = this.spare.pop() ?? new Tile(x, z); t.x = x; t.z = z; for (const f of [t.e, t.was, t.v, t.foam, t.froth]) f.fill(0); t.pressed = t.bore = false; t.still = 0; t.banks = undefined; this.at.set(key, t); this.tiles.push(t)
    for (let k = 0; k < 8; k++) { const o = t.near[k] = this.at.get(keyOf(x + ROUND[k][0], z + ROUND[k][1])); if (o) o.near[7 - k] = t } this.look(t); return t
  }
  /** Looks again where a tile is open. */
  look(t: Tile) { const open = t.banks?.open ?? cells(); if (this.survey(t.x, t.z, open)) { if (t.banks) { t.banks = undefined; this.stale = true } return } t.banks ??= { open, whole: nets(), along: nets(), across: nets() }; this.stale = true }
  /** Banks have changed: what tiles know of their neighbours' is out of date. */ private stale = false
  private drop(i: number) { const [t] = this.tiles.splice(i, 1); this.at.delete(keyOf(t.x, t.z)); for (let k = 0; k < 8; k++) { const o = t.near[k]; if (o) o.near[7 - k] = undefined; t.near[k] = undefined } if (t.banks) this.stale = true; if (this.spare.length < 24) this.spare.push(t) }
  clear() { this.tiles.length = 0; this.at.clear(); this.spare.length = 0 }

  /** Begins a moment: from now on presses count for the next step. */
  begin() { for (const t of this.tiles) { const d = t.sank; t.sank = t.sunk; t.sunk = d; t.bore = t.pressed; t.pressed = false } }
  /**
   * Presses the water for this moment: an egg-shaped place, rx metres to its sides and rz to its ends, which point to (sin, cos). depth: metres to which it is held down; below 0 it is lifted. sunk: how deep a hull lies in it, so
   * that whoever floats there is not carried down by the hole of its own making. Two that press the same place do not add up: the deeper one counts.
   */
  push(x: number, z: number, rx: number, rz: number, sin: number, cos: number, depth: number, sunk = 0) {
    const ex = Math.sqrt(rx * rx * cos * cos + rz * rz * sin * sin), ez = Math.sqrt(rx * rx * sin * sin + rz * rz * cos * cos), i0 = Math.floor((x - ex) / CELL), i1 = Math.floor((x + ex) / CELL), j0 = Math.floor((z - ez) / CELL), j1 = Math.floor((z + ez) / CELL)
    for (let tz = Math.floor(j0 / SIDE); tz <= Math.floor(j1 / SIDE); tz++) for (let tx = Math.floor(i0 / SIDE); tx <= Math.floor(i1 / SIDE); tx++) {
      const t = this.wake(tx, tz); if (!t) continue; t.still = 0; if (!t.pressed) { t.pressed = true; (t.press ??= cells()).fill(0); (t.sunk ??= cells()).fill(0) } const P = t.press!, D = t.sunk!, ox = tx * SIDE, oz = tz * SIDE
      for (let j = Math.max(j0, oz); j <= Math.min(j1, oz + SIDE - 1); j++) for (let i = Math.max(i0, ox); i <= Math.min(i1, ox + SIDE - 1); i++) {
        const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, a = (dx * cos - dz * sin) / rx, b = (dx * sin + dz * cos) / rz, r = 1 - a * a - b * b; if (r <= 0) continue; const s = r * r * (3 - 2 * r), k = (j - oz) * SIDE + i - ox, p = depth * s, d = sunk * s; if (depth > 0 ? p > P[k] : p < P[k]) P[k] = p; if (d > D[k]) D[k] = d
      }
    }
  }
  /** Leaves foam on a round place, 0 to 1. */
  whiten(x: number, z: number, r: number, much: number) {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const tx = Math.floor(i / SIDE), tz = Math.floor(j / SIDE), t = this.wake(tx, tz); if (!t) continue; t.still = 0; const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, q = 1 - (dx * dx + dz * dz) / (r * r), k = (j - tz * SIDE) * SIDE + i - tx * SIDE; if (q > 0) t.foam[k] = Math.max(t.foam[k], much * Math.min(1, q * 1.6)) }
  }

  /** Goes on by one moment. */
  step() {
    this.turn++; const { tiles } = this; if (!tiles.length) return; if (this.stale) this.shores()
    for (const t of tiles) { const { e, press: P } = t, H = t.H[0]; for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * WIDE[0] + 1; x < SIDE; x++, i++, j++) H[j] = t.pressed ? e[i] + P![i] : e[i] }
    for (let l = 1; l < NETS; l++) { rims(tiles, 'H', l - 1); for (const t of tiles) down(t, l) } rims(tiles, 'H', NETS - 1)
    for (let l = NETS - 1; l > 0; l--) { for (const t of tiles) { pull(t, l); if (l < NETS - 1) up(t, l) } if (this.tiles.some((t) => t.banks)) for (const t of tiles) if (t.banks) spread(t, l); rims(tiles, 'A', l) }
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i], most = turn(t); if (most > CALM) t.still = 0; else if (++t.still > 6) { this.drop(i); continue } }
    for (const t of [...tiles]) if (t.still === 0) this.grow(t)
  }
  /** A wave that comes to the rim of a tile wakes the next one. Where none may be it runs out. */
  private grow(t: Tile) {
    for (const [k, i0, di] of [[1, 0, 1], [6, SIDE * (SIDE - 1), 1], [3, 0, SIDE], [4, SIDE - 1, SIDE]] as const) {
      if (t.near[k]) continue; let most = 0; for (let n = 0, i = i0; n < SIDE; n++, i += di) most = Math.max(most, Math.abs(t.e[i]), Math.abs(t.v[i]) * 0.25); if (most < WAKES || this.wake(t.x + ROUND[k][0], t.z + ROUND[k][1])) continue
      const inwards = k === 1 ? SIDE : k === 6 ? -SIDE : k === 3 ? 1 : -1; for (let r = 0; r < 8; r++) { const keep = 0.72 + 0.035 * r; for (let n = 0, i = i0 + r * inwards; n < SIDE; n++, i += di) { t.e[i] *= keep; t.v[i] *= keep } }
    }
  }
  /** Works out for all nets of the tiles with banks how open they are. */
  private shores() {
    this.stale = false; const some = this.tiles.filter((t) => t.banks); for (const t of some) { const b = t.banks!; for (const F of [b.whole, b.along, b.across]) for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * WIDE[0] + 1; x < SIDE; x++, i++, j++) F[0][j] = b.open[i] }
    for (let l = 0; l < NETS; l++) {
      if (l) for (const { banks: b } of some) { const n = SIDE >> l, w = WIDE[l], W = WIDE[l - 1], F = b!.whole[l - 1], X = b!.along[l - 1], Z = b!.across[l - 1]
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = (y + 1) * w + x + 1, a = (2 * y + 1) * W + 2 * x + 1, c = a + W; b!.along[l][j] = (X[a] * X[a + 1] + X[c] * X[c + 1]) / 2; b!.across[l][j] = (Z[a] * Z[c] + Z[a + 1] * Z[c + 1]) / 2; let s = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) s += TAPS[v] * TAPS[u] * F[(2 * y + v) * W + 2 * x + u]; b!.whole[l][j] = s } }
      for (const F of ['whole', 'along', 'across'] as const) for (const t of some) rim(t.banks![F][l], WIDE[l], (k) => { const o = t.near[k]; return o && (o.banks?.[F][l] ?? ONES[l]) }, 1)
    }
  }

  /**
   * How high the water stands over its level at a place, for whatever floats: k is how far it is from the last moment to this one. The same soft curve through the cells as in the picture (ripples.ts).
   * out gets how steeply it rises along x and z, and how fast it rises, in metres per second.
   */
  height(x: number, z: number, k: number, out?: { x: number; y: number; z: number }): number {
    if (out) out.x = out.y = out.z = 0; if (!this.tiles.length) return 0
    const u = x / CELL, w = z / CELL, i = Math.floor(u), j = Math.floor(w), tx = Math.floor(i / SIDE), tz = Math.floor(j / SIDE), t = this.at.get(keyOf(tx, tz)), a = u - i, b = w - j, i0 = i - tx * SIDE, j0 = j - tz * SIDE, within = i0 > 0 && j0 > 0 && i0 < SIDE - 1 && j0 < SIDE - 1; if (!t && within) return 0
    X[0] = 0.5 * (1 - a) * (1 - a); X[1] = 0.5 + a - a * a; X[2] = 0.5 * a * a; Z[0] = 0.5 * (1 - b) * (1 - b); Z[1] = 0.5 + b - b * b; Z[2] = 0.5 * b * b; let s = 0, sx = 0, sz = 0, rise = 0
    for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) {
      let o = t, q = (j0 + v - 1) * SIDE + i0 + c - 1; if (!within) { const px = Math.floor((i + c - 1) / SIDE), pz = Math.floor((j + v - 1) / SIDE); o = px === tx && pz === tz ? t : this.at.get(keyOf(px, pz)); q = (j + v - 1 - pz * SIDE) * SIDE + i + c - 1 - px * SIDE } if (!o) continue
      const was = o.was[q] + (o.bore ? o.sank![q] : 0), now = o.e[q] + (o.pressed ? o.sunk![q] : 0), h = was + (now - was) * k; s += Z[v] * X[c] * h
      if (out) { sx += Z[v] * (c === 0 ? a - 1 : c === 1 ? 1 - 2 * a : a) * h; sz += X[c] * (v === 0 ? b - 1 : v === 1 ? 1 - 2 * b : b) * h; rise += Z[v] * X[c] * (now - was) }
    }
    if (out) { out.x = sx / CELL; out.z = sz / CELL; out.y = rise / DT } return s
  }
}
const X = new Float64Array(3), Z = new Float64Array(3)
const TAPS = [0.125, 0.375, 0.375, 0.125], ONES = WIDE.map((w) => new Float32Array(w * w).fill(1))

/** Fills the rim of a net with the cells of its neighbours, or with a number where there are none. */
function rim(F: Float32Array, w: number, of: (k: number) => Float32Array | undefined, none: number) {
  const n = w - 2, N = of(1), S = of(6), W = of(3), E = of(4), a = of(0), b = of(2), c = of(5), d = of(7), low = (n + 1) * w
  for (let i = 1; i <= n; i++) { const r = i * w; F[i] = N ? N[n * w + i] : none; F[low + i] = S ? S[w + i] : none; F[r] = W ? W[r + n] : none; F[r + n + 1] = E ? E[r + 1] : none }
  F[0] = a ? a[n * w + n] : none; F[n + 1] = b ? b[n * w + 1] : none; F[low] = c ? c[w + n] : none; F[low + n + 1] = d ? d[w + 1] : none
}
function rims(tiles: Tile[], F: 'H' | 'A', l: number) { let near!: Tile['near']; const of = (k: number) => near[k]?.[F][l]; for (const t of tiles) { near = t.near; rim(t[F][l], WIDE[l], of, 0) } }
/** The soft mean of four by four cells, on the net twice as wide. Only water counts. */
function down(t: Tile, l: number) {
  const F = t.H[l - 1], H = t.H[l], W = WIDE[l - 1], w = WIDE[l], n = SIDE >> l, B = t.banks
  if (B) { const o = B.whole[l - 1], all = B.whole[l]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = (y + 1) * w + x + 1; let s = 0; if (all[j] > 0.001) { for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const i = (2 * y + v) * W + 2 * x + u; s += TAPS[v] * TAPS[u] * F[i] * o[i] } s /= all[j] } H[j] = s } return }
  for (let y = 0; y < n; y++) for (let x = 0, a = 2 * y * W, j = (y + 1) * w + 1; x < n; x++, a += 2, j++) { const b = a + W, c = b + W, d = c + W; H[j] = (F[a] + F[a + 3] + F[d] + F[d + 3] + 3 * (F[a + 1] + F[a + 2] + F[d + 1] + F[d + 2] + F[b] + F[b + 3] + F[c] + F[c + 3]) + 9 * (F[b + 1] + F[b + 2] + F[c + 1] + F[c + 2])) * 0.015625 }
}
/** How much higher the four neighbours stand. */
function pull(t: Tile, l: number) {
  const H = t.H[l], A = t.A[l], w = WIDE[l], n = SIDE >> l, k = PULL[l] / (CELL * 2 ** l) ** 2, B = t.banks
  if (B) { const X = B.along[l], Z = B.across[l]; for (let y = 1; y <= n; y++) for (let x = 1, j = y * w + 1; x <= n; x++, j++) { const c = H[j]; A[j] = k * (X[j] * (X[j - 1] * (H[j - 1] - c) + X[j + 1] * (H[j + 1] - c)) + Z[j] * (Z[j - w] * (H[j - w] - c) + Z[j + w] * (H[j + w] - c))) } return }
  for (let y = 1; y <= n; y++) for (let x = 1, j = y * w + 1; x <= n; x++, j++) A[j] = k * (H[j - 1] + H[j + 1] + H[j - w] + H[j + w] - 4 * H[j])
}
/** Adds what the next wider net says. */
function up(t: Tile, l: number) { const C = t.A[l + 1], A = t.A[l], w = WIDE[l], W = WIDE[l + 1], n = SIDE >> l; for (let y = 0; y < n; y++) { const a = ((y >> 1) + 1) * W + 1, b = a + (y & 1 ? W : -W); for (let x = 0, j = (y + 1) * w + 1; x < n; x++, j++) { const i = x >> 1, o = x & 1 ? 1 : -1; A[j] += (9 * C[a + i] + 3 * (C[a + i + o] + C[b + i]) + C[b + i + o]) * 0.0625 } } }
/** Where only a part of a cell is water, that part takes all of the pull. */
function spread(t: Tile, l: number) { const A = t.A[l], o = t.banks!.whole[l], w = WIDE[l], n = SIDE >> l; for (let y = 1; y <= n; y++) for (let x = 1, j = y * w + 1; x <= n; x++, j++) A[j] = o[j] > 0.001 ? A[j] / o[j] : 0 }
/** The finest net, and the step itself. Gives how much the water still moves. */
function turn(t: Tile): number {
  const H = t.H[0], C = t.A[1], w = WIDE[0], W = WIDE[1], K = PULL[0] / (CELL * CELL), { e, was, v, foam, froth } = t, B = t.banks?.whole[0], P = t.pressed ? t.press : undefined; let most = 0
  for (let y = 0, i = 0; y < SIDE; y++) {
    const a = ((y >> 1) + 1) * W + 1, b = a + (y & 1 ? W : -W)
    for (let x = 0, j = (y + 1) * w + 1; x < SIDE; x++, i++, j++) {
      const c = H[j], q = a + (x >> 1), p = b + (x >> 1), o = x & 1 ? 1 : -1; let f = (9 * C[q] + 3 * (C[q + o] + C[p]) + C[p + o]) * 0.0625, s = 1
      if (B) { s = B[j]; f = s > 0 ? f + K * (B[j - 1] * (H[j - 1] - c) + B[j + 1] * (H[j + 1] - c) + B[j - w] * (H[j - w] - c) + B[j + w] * (H[j + w] - c)) : 0 } else f += K * (H[j - 1] + H[j + 1] + H[j - w] + H[j + w] - 4 * c)
      let r = (v[i] + f * DT) * KEEP, m = foam[i] * FROTH - FADES; if (m < 0) m = 0
      if (f < -TOPPLES && !(P && P[i])) { const white = Math.min(1, (-f - TOPPLES) * 0.3); r *= 1 - 0.3 * white; if (white * 0.8 > m) m = white * 0.8 } // water falls no faster than anything else: such a crest breaks
      if (B) r = s > 0 ? r * (0.8 + 0.2 * s) : 0
      let h = e[i] + r * DT; if (h > 3) h = 3; else if (h < -3) h = -3; if (B && s < 0.02) h = 0; v[i] = r; was[i] = h; froth[i] = m; const u = h < 0 ? -h : h, z = (r < 0 ? -r : r) * 0.25, g = m * 0.05; if (u > most) most = u; if (z > most) most = z; if (g > most) most = g
    }
  }
  if (B) lip(was, B, w)
  t.e = was; t.was = e; t.foam = froth; t.froth = foam; return most
}
/** Beside a wall the water stands as high as in front of it: so the curve through the cells does not sink towards it. */
function lip(e: Float32Array, B: Float32Array, w: number) { for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * w + 1; x < SIDE; x++, i++, j++) if (B[j] < 0.02) { let s = 0, n = 0; if (x && B[j - 1] >= 0.02) { s += e[i - 1]; n++ } if (x < SIDE - 1 && B[j + 1] >= 0.02) { s += e[i + 1]; n++ } if (y && B[j - w] >= 0.02) { s += e[i - SIDE]; n++ } if (y < SIDE - 1 && B[j + w] >= 0.02) { s += e[i + SIDE]; n++ } e[i] = n ? s / n : 0 } }
