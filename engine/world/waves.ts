// The waves that things make: numbers alone, in fixed steps, the same to the last bit on every machine. Whatever presses the water leaves waves that run as on deep water: the longer, the faster. That draws the feathered
// wake of a boat, the rings of a stone, the train of small ones behind a swimmer, all by itself.
// How it is done: water that stands higher than what is around it sinks the faster the narrower the hill is (w² = g k). No sum over neighbours says that, but four of them on nets of cells ever twice as wide do, to within a
// few percent for all waves from 2 to 30 m. Only tiles in which something moves are worked out, so a calm sea costs nothing. Fifteen times a second there is a new moment of the waves, and it is worked out in as many parts as
// the game goes steps until then, so that none of them has much more to do than the others.
// Nothing here pumps itself up: the sums give back what they take, a little is lost on every step, and what presses holds the water down to a depth instead of pushing without end.

/** Cells along a side of a tile, metres of a cell, metres of a tile. */
export const SIDE = 32, CELL = 0.5, TILE = SIDE * CELL
/** What draws a crest down, in metres per second squared. Everything in a game falls faster than it really does (Physics.gravity), and its waves run a little faster. */
export const FALL = 15
/** How many nets lie over each other, and how strongly each of them pulls: a least squares fit to k for cells of half a metre and steps of 1/15 s. For other cells it grows with their size. */
const NETS = 4, PULL = [0.3272, 0.6239, 0.4988, 3.3989].map((k, l) => k * FALL / (6 * (CELL * 2 ** l) ** 2))
/** Steps of the game from one moment of the waves to the next, and the seconds between them. */
export const EVERY = 4, DT = EVERY / 60
/** What is left of the speed of a wave after such a step, and of its height: water that was heaped up in a basin finds its level again. Where hardly anything moves any more it is less: rings no higher than a hand are gone within seconds. */
const KEEP = 0.984, LEVELS = 0.996, SMALL = 0.05, STILLS = 0.96
/** The acceleration downwards at which a crest topples and turns white. */
const TOPPLES = 0.43 * FALL
/** Foam goes slowly at first, and the last of it in a moment. */
const FROTH = 0.984, FADES = 0.0022, LAST = 0.022
/** What moves less than this many metres is calm. A wave that high wakes the next tile. Both are more where the sea has waves of its own, by that share of their height, and far from those who play: nobody sees the last ones there. */
const CALM = 0.01, WAKES = 0.02, UNSEEN = 0.05
/** No crest that is lower than this topples, in metres. */
const LOW = 0.06
/** Cells along a side of a net with the rim it borrows from its neighbours. */
const WIDE = Array.from({ length: NETS }, (_, l) => (SIDE >> l) + 2), nets = () => WIDE.map((w) => new Float32Array(w * w)), cells = () => new Float32Array(SIDE * SIDE)
/** The eight tiles around one: x, z. The opposite of the k-th is the (7 - k)-th. */
const ROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const

/** Where a tile is not open water. For each net: how much of a cell is water, how freely waves cross it along x and along z, and how freely they pass from it to the cell beside it, below it and across its two lower corners. A wall shuts all nets, a pole only its share. */
interface Banks { open: Float32Array; whole: Float32Array[]; along: Float32Array[]; across: Float32Array[]; right: Float32Array[]; down: Float32Array[]; falls: Float32Array[]; rises: Float32Array[]; /** How strongly each cell is pulled: the less of it is water, the harder. */ gain: Float32Array[]; /** What is left of the speed of the water there after a moment: waves run up to the beach nearly as they came, and end on its last metres. */ keep: Float32Array; /** How high a wave can stand there before it breaks. */ bears: Float32Array; /** Cells in a wall beside open water. */ lips: number[]; /** The number of this shore, which another one with the same open cells has as well. */ id: number }

export class Tile {
  /** Height of the water over its level: now, one moment ago and one ahead. */ e = cells(); was = cells(); next = cells(); /** How fast it rises. */ v = cells(); /** How much foam lies on it, in the same three moments. */ foam = cells(); froth = cells(); after = cells()
  /** What presses it down for the moment ahead, and how deep whatever floats there lies in it: ahead, now and a moment ago. Only where something does. */ press?: Float32Array; sinks?: Float32Array; sunk?: Float32Array; sank?: Float32Array; presses = false; pressed = false; bore = false
  readonly H = nets(); readonly A = nets(); banks?: Banks; readonly near: (Tile | undefined)[] = []; /** Moments for which nothing has moved. */ still = 0; /** Hardly anything moves in it. */ small = false; /** Nothing in it is high enough to break. */ low = false; /** How thick its foam is at most. */ froths = 0; /** How high the waves are that the sea has there by itself. */ rough = 0; /** Moments for which there may be foam on it yet. */ white = 0; /** When it was last looked at. */ looked = -9
  constructor(public x: number, public z: number) {}
}
/** The nets of a shore for which nothing has been worked out yet, and what they are called. */ const NONE = nets(), NETTED = ['whole', 'along', 'across', 'right', 'down', 'falls', 'rises', 'gain'] as const
const keyOf = (x: number, z: number) => (x + 32768) * 65536 + (z + 32768)

export class Waves {
  readonly tiles: Tile[] = []; private at = new Map<number, Tile>(); private spare: Tile[] = []; /** Counts the moments. */ turn = 0
  constructor(/** May there be waves in this tile? */ readonly may: (x: number, z: number) => boolean, /** Finds out where a new tile is open: fills in 0 to 1 for each of its cells, or says that all of it is. */ readonly survey: (x: number, z: number, open: Float32Array) => boolean, /** How high the sea's own waves are there. */ readonly rough: (x: number, z: number) => number = () => 0, /** How many times higher than close to those who play a wave has to be there to count. */ readonly far: (x: number, z: number) => number = () => 1, readonly most = 144) {}
  tile(x: number, z: number) { return this.at.get(keyOf(x, z)) }
  /** The tile there, woken if it slept. */
  wake(x: number, z: number): Tile | undefined {
    const key = keyOf(x, z), old = this.at.get(key); if (old) return old; if (this.tiles.length >= this.most || !this.may(x, z)) return
    const t = this.spare.pop() ?? new Tile(x, z); t.x = x; t.z = z; for (const f of [t.e, t.was, t.next, t.v, t.foam, t.froth, t.after]) f.fill(0); t.presses = t.pressed = t.bore = t.small = t.low = false; t.still = t.white = t.froths = 0; t.banks = undefined; this.at.set(key, t); this.tiles.push(t)
    for (let k = 0; k < 8; k++) { const o = t.near[k] = this.at.get(keyOf(x + ROUND[k][0], z + ROUND[k][1])); if (o) o.near[7 - k] = t } this.look(t); return t
  }
  /** Looks again where a tile is open. A tide that has come up by a hand's breadth is no news. */
  look(t: Tile) {
    t.looked = this.turn; const all = this.survey(t.x, t.z, seen), b = t.banks; t.rough = this.rough(t.x, t.z); if (all) { if (b) { t.banks = undefined; this.stale = true } return }
    if (b) { let k = 0; while (k < seen.length && Math.abs(seen[k] - b.open[k]) < 0.05 && seen[k] > 0 === b.open[k] > 0) k++; if (k === seen.length) return; b.open.set(seen); b.id = this.shoreAt(t, seen) } else t.banks = { open: seen.slice(), id: this.shoreAt(t, seen), whole: NONE, along: NONE, across: NONE, right: NONE, down: NONE, falls: NONE, rises: NONE, gain: NONE, keep: NONE[0], bears: NONE[0], lips: [] }; this.stale = true
  }
  /** Banks have changed: what tiles know of their neighbours' is out of date. */ private stale = false
  /** Shores that were seen in each tile, the last few of them, and what was worked out for so many tiles with such shores, by all of their numbers. At the rim of the waves tiles fall asleep and wake again every second, and all of it would be worked out anew each time. */
  private readonly shored = new Map<number, { open: Float32Array; id: number }[]>(); private readonly known = new Map<string, Omit<Banks, 'open'>[]>(); private last = 0
  private shoreAt(t: Tile, open: Float32Array): number {
    const key = keyOf(t.x, t.z); let l = this.shored.get(key); if (!l) { if (this.shored.size > 199) this.shored.clear(); this.shored.set(key, l = []) } const had = l.find((x) => x.open.every((v, k) => v === open[k])); if (had) return had.id
    if (l.length > 3) l.shift(); l.push({ open: open.slice(), id: ++this.last }); return this.last
  }
  private drop(i: number) { const [t] = this.tiles.splice(i, 1); this.at.delete(keyOf(t.x, t.z)); for (let k = 0; k < 8; k++) { const o = t.near[k]; if (o) o.near[7 - k] = undefined; t.near[k] = undefined } if (t.banks) this.stale = true; if (this.spare.length < 24) this.spare.push(t) }
  /** Calm water, as at the start of a scene: how long the title has run before is another thing on every machine. */
  clear() { this.tiles.length = 0; this.at.clear(); this.spare.length = this.turn = 0; this.stale = false; this.shored.clear(); this.known.clear() }

  /** Begins a moment: what has been worked out becomes what is, and from now on presses count for the one after it. */
  begin() {
    for (const t of this.tiles) {
      const e = t.was, f = t.froth, d = t.sank; t.was = t.e; t.e = t.next; t.next = e; t.froth = t.foam; t.foam = t.after; t.after = f; t.sank = t.sunk; t.sunk = t.sinks; t.sinks = d; t.bore = t.pressed; t.pressed = t.presses; t.presses = false
    }
  }
  /**
   * Presses the water for this moment: an egg-shaped place, rx metres to its sides and rz to its ends, which point to (sin, cos). depth: metres to which it is held down; below 0 it is lifted. sunk: how deep a hull lies in it, so
   * that whoever floats there is not carried down by the hole of its own making. Two that press the same place do not add up: the deeper one counts. Nothing presses through a wall.
   */
  push(x: number, z: number, rx: number, rz: number, sin: number, cos: number, depth: number, sunk = 0) {
    const ex = Math.sqrt(rx * rx * cos * cos + rz * rz * sin * sin), ez = Math.sqrt(rx * rx * sin * sin + rz * rz * cos * cos), i0 = Math.floor((x - ex) / CELL), i1 = Math.floor((x + ex) / CELL), j0 = Math.floor((z - ez) / CELL), j1 = Math.floor((z + ez) / CELL)
    for (let tz = Math.floor(j0 / SIDE); tz <= Math.floor(j1 / SIDE); tz++) for (let tx = Math.floor(i0 / SIDE); tx <= Math.floor(i1 / SIDE); tx++) {
      const t = this.wake(tx, tz); if (!t) continue; t.still = 0; if (!t.presses) { t.presses = true; (t.press ??= cells()).fill(0); (t.sinks ??= cells()).fill(0) } const P = t.press!, D = t.sinks!, walls = !!t.banks?.lips.length, ox = tx * SIDE, oz = tz * SIDE
      for (let j = Math.max(j0, oz); j <= Math.min(j1, oz + SIDE - 1); j++) for (let i = Math.max(i0, ox); i <= Math.min(i1, ox + SIDE - 1); i++) {
        const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, a = (dx * cos - dz * sin) / rx, b = (dx * sin + dz * cos) / rz, r = 1 - a * a - b * b; if (r <= 0 || walls && this.shut(x, z, x + dx, z + dz)) continue; const s = r * r * (3 - 2 * r), k = (j - oz) * SIDE + i - ox, p = depth * s, d = sunk * s; if (depth > 0 ? p > P[k] : p < P[k]) P[k] = p; if (d > D[k]) D[k] = d
      }
    }
  }
  /** Is there a wall, or land, somewhere on the straight way from one place to another? */
  shut(x0: number, z0: number, x1: number, z1: number) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) / CELL * 2); for (let k = 1; k <= n; k++) { const i = Math.floor((x0 + (x1 - x0) * k / n) / CELL), j = Math.floor((z0 + (z1 - z0) * k / n) / CELL), tx = Math.floor(i / SIDE), tz = Math.floor(j / SIDE), o = this.tile(tx, tz)?.banks?.open; if (o && o[(j - tz * SIDE) * SIDE + i - tx * SIDE] <= 0) return true } return false
  }
  /** Leaves foam on a round place, 0 to 1. */
  whiten(x: number, z: number, r: number, much: number) {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const tx = Math.floor(i / SIDE), tz = Math.floor(j / SIDE), t = this.wake(tx, tz); if (!t) continue; t.still = 0; t.white = 3; const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, q = 1 - (dx * dx + dz * dz) / (r * r), k = (j - tz * SIDE) * SIDE + i - tx * SIDE; if (q > 0) t.foam[k] = Math.max(t.foam[k], much * Math.min(1, q * 1.6)) }
  }

  /** Works out the moment ahead, the n-th of EVERY parts of it. */
  work(n: number) {
    const { tiles } = this; if (n === 0) this.turn++; if (!tiles.length) return
    if (n === 0) { if (this.stale) this.shores(); for (const t of tiles) weigh(t); rims(tiles, 'H', 0) }
    else if (n === 1) {
      for (let l = 1; l < NETS; l++) { for (const t of tiles) down(t, l); rims(tiles, 'H', l) }
      for (let l = NETS - 1; l > 0; l--) { for (const t of tiles) { pull(t, l); if (l < NETS - 1) up(t, l) } rims(tiles, 'A', l) }
    } else for (let i = Math.floor(tiles.length * (n - 2) / (EVERY - 2)), end = Math.floor(tiles.length * (n - 1) / (EVERY - 2)); i < end; i++) { const t = tiles[i]; if (t.banks) { pull(t, 0); up(t, 0) } turn(t) }
    if (n < EVERY - 1) return
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i], much = stirs(t), own = t.rough * UNSEEN, k = this.far(t.x, t.z); t.small = much < (SMALL + 3 * own) * k; t.low = much < LOW; if (much > (CALM + own) * k || t.froths > 0.2) t.still = 0; else if (++t.still > 6) this.drop(i) }
    for (const t of [...tiles]) if (t.still === 0) this.grow(t)
  }
  /** A wave that comes to the rim of a tile wakes the next one. Where none may be it runs out. */
  private grow(t: Tile) {
    const least = (WAKES + t.rough * UNSEEN * 2) * this.far(t.x, t.z)
    for (const [k, i0, di] of [[1, 0, 1], [6, SIDE * (SIDE - 1), 1], [3, 0, SIDE], [4, SIDE - 1, SIDE]] as const) {
      if (t.near[k]) continue; let most = 0; for (let n = 0, i = i0; n < SIDE; n++, i += di) most = Math.max(most, Math.abs(t.next[i]), Math.abs(t.v[i]) * 0.25); if (most < least || this.wake(t.x + ROUND[k][0], t.z + ROUND[k][1])) continue
      const inwards = k === 1 ? SIDE : k === 6 ? -SIDE : k === 3 ? 1 : -1; for (let r = 0; r < 8; r++) { const keep = 0.72 + 0.035 * r; for (let n = 0, i = i0 + r * inwards; n < SIDE; n++, i += di) { t.next[i] *= keep; t.v[i] *= keep } }
    }
  }
  /** Works out for all nets of the tiles with banks how open they are. */
  private shores() {
    this.stale = false; const some = this.tiles.filter((t) => t.banks), name = this.tiles.map((t) => `${keyOf(t.x, t.z)}:${t.banks?.id ?? 0}`).sort().join(), had = this.known.get(name)
    if (had) { for (const t of some) Object.assign(t.banks!, had.find((x) => x.id === t.banks!.id)); return } if (this.known.size > 7) this.known.delete(this.known.keys().next().value!); for (const { banks: b } of some) { for (const F of NETTED) b![F] = nets(); b!.keep = cells(); b!.bears = cells(); b!.lips = [] }
    for (const t of some) { const b = t.banks!; for (const F of [b.whole, b.along, b.across]) for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * WIDE[0] + 1; x < SIDE; x++, i++, j++) F[0][j] = b.open[i] }
    for (let l = 0; l < NETS; l++) {
      if (l) for (const { banks: b } of some) { const n = SIDE >> l, w = WIDE[l], W = WIDE[l - 1], F = b!.whole[l - 1], X = b!.along[l - 1], Z = b!.across[l - 1]
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = (y + 1) * w + x + 1, a = (2 * y + 1) * W + 2 * x + 1, c = a + W; b!.along[l][j] = (X[a] * X[a + 1] + X[c] * X[c + 1]) / 2; b!.across[l][j] = (Z[a] * Z[c] + Z[a + 1] * Z[c + 1]) / 2; let s = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) s += TAPS[v] * TAPS[u] * F[(2 * y + v) * W + 2 * x + u]; b!.whole[l][j] = s } }
      for (const F of ['whole', 'along', 'across'] as const) for (const t of some) rim(t.banks![F][l], WIDE[l], (k) => { const o = t.near[k]; return o && (o.banks?.[F][l] ?? ONES[l]) }, 1)
      for (const { banks: b } of some) { const w = WIDE[l], { along: { [l]: X }, across: { [l]: Z }, right: { [l]: R }, down: { [l]: D }, falls: { [l]: F }, rises: { [l]: U } } = b!
        for (let j = 0; j < w * (w - 1); j++) { R[j] = 4 * X[j] * X[j + 1]; D[j] = 4 * Z[j] * Z[j + w]; F[j] = (X[j] * X[j + 1] * Z[j + 1] * Z[j + w + 1] + Z[j] * Z[j + w] * X[j + w] * X[j + w + 1]) / 2; if (j) U[j] = (X[j] * X[j - 1] * Z[j - 1] * Z[j + w - 1] + Z[j] * Z[j + w] * X[j + w] * X[j + w - 1]) / 2 }
        const o = b!.whole[l], G = b!.gain[l]; for (let j = 0; j < o.length; j++) G[j] = o[j] > 0.001 ? PULL[l] / o[j] : 0 }
    }
    for (const { banks: b } of some) { const { open: o, keep, bears, lips } = b!; lips.length = 0; for (let i = 0; i < o.length; i++) { keep[i] = o[i] >= 1 ? KEEP : o[i] > 0.25 ? 0.995 : o[i] > 0 ? 0.895 + 0.4 * o[i] : 0; bears[i] = o[i] < 1 ? 0.06 + 0.5 * o[i] : 9; const x = i % SIDE; if (o[i] < 0.02 && (x && o[i - 1] >= 0.02 || x < SIDE - 1 && o[i + 1] >= 0.02 || i >= SIDE && o[i - SIDE] >= 0.02 || i < SIDE * (SIDE - 1) && o[i + SIDE] >= 0.02)) lips.push(i) } }
    this.known.set(name, some.map(({ banks }) => { const { open: _, ...rest } = banks!; return rest }))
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
const seen = cells(), TAPS = [0.125, 0.375, 0.375, 0.125], ONES = WIDE.map((w) => new Float32Array(w * w).fill(1))

/** Fills the rim of a net with the cells of its neighbours, or with a number where there are none. */
function rim(F: Float32Array, w: number, of: (k: number) => Float32Array | undefined, none: number) {
  const n = w - 2, N = of(1), S = of(6), W = of(3), E = of(4), a = of(0), b = of(2), c = of(5), d = of(7), low = (n + 1) * w
  for (let i = 1; i <= n; i++) { const r = i * w; F[i] = N ? N[n * w + i] : none; F[low + i] = S ? S[w + i] : none; F[r] = W ? W[r + n] : none; F[r + n + 1] = E ? E[r + 1] : none }
  F[0] = a ? a[n * w + n] : none; F[n + 1] = b ? b[n * w + 1] : none; F[low] = c ? c[w + n] : none; F[low + n + 1] = d ? d[w + 1] : none
}
function rims(tiles: Tile[], F: 'H' | 'A', l: number) { let near!: Tile['near']; const of = (k: number) => near[k]?.[F][l]; for (const t of tiles) { near = t.near; rim(t[F][l], WIDE[l], of, 0) } }
/** How high the water stands and what presses on it, together: water flees from where that is most. */
function weigh(t: Tile) {
  const { e } = t, H = t.H[0], w = WIDE[0], P = t.presses ? t.press! : undefined
  if (P) for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * w + 1; x < SIDE; x++, i++, j++) H[j] = e[i] + P[i]; else for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0, j = (y + 1) * w + 1; x < SIDE; x++, i++, j++) H[j] = e[i]
}
/** The soft mean of four by four cells, on the net twice as wide: along the rows first, then across them. Only water counts. */
function down(t: Tile, l: number) {
  const F = t.H[l - 1], H = t.H[l], W = WIDE[l - 1], w = WIDE[l], n = SIDE >> l, B = t.banks
  if (B) { const o = B.whole[l - 1]; for (let i = 0; i < F.length; i++) F[i] *= o[i] }
  for (let y = 0, r = 0; y < W; y++) for (let x = 0, a = y * W; x < n; x++, a += 2, r++) ROWS[r] = F[a] + F[a + 3] + 3 * (F[a + 1] + F[a + 2])
  for (let y = 0, r = 0; y < n; y++, r += n) for (let x = 0, j = (y + 1) * w + 1; x < n; x++, r++, j++) H[j] = (ROWS[r] + ROWS[r + 3 * n] + 3 * (ROWS[r + n] + ROWS[r + 2 * n])) * 0.015625
  if (B) { const all = B.whole[l]; for (let j = 0; j < H.length; j++) H[j] = all[j] > 0.001 ? H[j] / all[j] : 0 }
}
const ROWS = new Float64Array(WIDE[0] * SIDE / 2)
/** How much higher the eight neighbours stand: the four beside it count four times as much as those across its corners, so that waves run alike in all directions. */
function pull(t: Tile, l: number) {
  const H = t.H[l], A = t.A[l], w = WIDE[l], n = SIDE >> l; if (t.banks) { seep(H, A, w, t.banks, l); return } const k = PULL[l]
  for (let y = 1; y <= n; y++) { // b, c and d are the cells to the left, in the middle and to the right, p, q and r what stands over and under each of them
    let j = y * w, b = H[j], c = H[j + 1], p = H[j - w] + H[j + w], q = H[j - w + 1] + H[j + w + 1]
    for (let x = 0; x < n; x++) { j++; const d = H[j + 1], r = H[j - w + 1] + H[j + w + 1]; A[j] = k * (4 * (b + d + q) + p + r - 20 * c); b = c; c = d; p = q; q = r }
  }
}
/** The same where there are banks: through what is shut nothing goes, and where only a part of a cell is water that part takes all of the pull. What one cell gives, the other takes: so each pair is asked once. */
function seep(H: Float32Array, A: Float32Array, w: number, B: Banks, l: number) {
  const G = B.gain[l], R = B.right[l], D = B.down[l], F = B.falls[l], U = B.rises[l], g = GIVEN; g.fill(0, 0, w + 1) // what the row above has given to this one
  for (let y = 0; y < w - 1; y++) { let left = 0, a = 0, b = 0; for (let x = 0, j = y * w; x < w; x++, j++) {
    const c = H[j], r = x < w - 1 ? R[j] * (H[j + 1] - c) : 0, d = D[j] * (H[j + w] - c), f = x < w - 1 ? F[j] * (H[j + w + 1] - c) : 0, u = x ? U[j] * (H[j + w - 1] - c) : 0
    A[j] = G[j] * (r + d + f + u - left - g[x]); left = r; if (x) g[x - 1] = a + u; a = b + d; b = f
  } g[w - 1] = a }
}
const GIVEN = new Float64Array(WIDE[0] + 1)
/** Adds what the next wider net says, whose cells are four of these: each takes most from its own and some from the three beside its corner. */
function up(t: Tile, l: number) {
  const C = t.A[l + 1], A = t.A[l], w = WIDE[l], W = WIDE[l + 1], n = SIDE >> l + 1
  for (let y = 0; y < 2 * n; y++) {
    const at = ((y >> 1) + 1) * W, o = y & 1 ? W : -W; let j = (y + 1) * w + 1, a = 3 * C[at] + C[at + o], b = 3 * C[at + 1] + C[at + 1 + o]
    for (let q = at + 2; q < at + n + 2; q++, j += 2) { const c = 3 * C[q] + C[q + o]; A[j] += (3 * b + a) * 0.0625; A[j + 1] += (3 * b + c) * 0.0625; a = b; b = c }
  }
}
/** What draws at the cells of a row, in an open tile: pull() of the finest net and up() in one go, two cells at a time. That net has most of all cells, and so it is gone through only once. */
function draws(t: Tile, y: number) {
  const H = t.H[0], C = t.A[1], w = WIDE[0], W = WIDE[1], k = PULL[0], at = ((y >> 1) + 1) * W, o = y & 1 ? W : -W
  let j = (y + 1) * w, b = H[j], c = H[j + 1], p = H[j - w] + H[j + w], q = H[j - w + 1] + H[j + w + 1], l = 3 * C[at] + C[at + o], m = 3 * C[at + 1] + C[at + 1 + o]
  for (let x = 0, n = at + 2; x < SIDE; x += 2, j += 2, n++) {
    const r = 3 * C[n] + C[n + o], d = H[j + 2], s = H[j - w + 2] + H[j + w + 2], f = H[j + 3], u = H[j - w + 3] + H[j + w + 3]
    ROW[x] = k * (4 * (b + d + q) + p + s - 20 * c) + (3 * m + l) * 0.0625; ROW[x + 1] = k * (4 * (c + f + s) + q + u - 20 * d) + (3 * m + r) * 0.0625; b = d; c = f; p = s; q = u; l = m; m = r
  }
}
const ROW = new Float64Array(SIDE)
/** The step itself. */
function turn(t: Tile) {
  const { e, next, v, after, banks } = t, A = t.A[0], w = WIDE[0], P = t.presses ? t.press : undefined, keep = banks?.keep, bears = banks?.bears, k = t.small ? STILLS / KEEP : 1, all = k * KEEP; let n = 0
  if (t.white > 0) { const { foam } = t; let most = 0; for (let i = 0; i < foam.length; i++) { let m = foam[i] * FROTH - FADES; if (m < 0.4) m -= (0.4 - m) * LAST; if (m < 0) m = 0; else if (m > most) most = m; after[i] = m } t.froths = most; if (most > 0) t.white = 3; else t.white-- }
  if (t.low && !banks && !P) { for (let y = 0, i = 0; y < SIDE; y++) { draws(t, y); for (let x = 0; x < SIDE; x++, i++) { const r = (v[i] + ROW[x] * DT) * all; v[i] = r; next[i] = e[i] * LEVELS + r * DT } } return }
  for (let y = 0, i = 0; y < SIDE; y++) { if (banks) for (let x = 0, j = (y + 1) * w + 1; x < SIDE; x++, j++) ROW[x] = A[j]; else draws(t, y); for (let x = 0; x < SIDE; x++, i++) {
    const f = ROW[x], h = e[i]; let r = (v[i] + f * DT) * (keep ? keep[i] * k : all)
    if (f < -TOPPLES && !(P && P[i])) { TOPS[n] = i; const white = FALLS[n++] = Math.min(1, (-f - TOPPLES) * 0.3); if (white * 0.8 > after[i]) { after[i] = white * 0.8; t.white = 3 } }
    if (h > 0.1 || h < -0.1) r *= 1 - Math.min(0.25, 0.035 * h * h) // the higher, the more is lost in eddies: in a basin a boat may race round for hours
    if (bears && h > bears[i]) { r -= (h - bears[i]) * 1.5; if (after[i] < 0.5) { after[i] = 0.5; t.white = 3 } } // too high for so little water: it falls over on the beach
    const to = h * LEVELS + r * DT; v[i] = r; next[i] = to > 3 ? 3 : to < -3 ? -3 : to
  } }
  // Water falls no faster than anything else: such a crest breaks, and drags along the water beside it. What one cell gets the other gives, or a basin would fill up by and by.
  for (let k = 0; k < n; k++) { const i = TOPS[k], x = i % SIDE, c = FALLS[k] * 0.075; if (x) drags(v, next, i, i - 1, c, keep); if (x < SIDE - 1) drags(v, next, i, i + 1, c, keep); if (i >= SIDE) drags(v, next, i, i - SIDE, c, keep); if (i < SIDE * (SIDE - 1)) drags(v, next, i, i + SIDE, c, keep) }
  // Beside a wall the water stands as high as in front of it: so the curve through the cells does not sink towards it.
  if (banks) { const o = banks.open; for (const i of banks.lips) { const x = i % SIDE; let s = 0, n = 0; if (x && o[i - 1] >= 0.02) { s += next[i - 1]; n++ } if (x < SIDE - 1 && o[i + 1] >= 0.02) { s += next[i + 1]; n++ } if (i >= SIDE && o[i - SIDE] >= 0.02) { s += next[i - SIDE]; n++ } if (i < SIDE * (SIDE - 1) && o[i + SIDE] >= 0.02) { s += next[i + SIDE]; n++ } v[i] = 0; next[i] = n ? s / n : 0 } }
}
/** The cells of a tile in which a crest topples, and how much. */ const TOPS = new Int32Array(SIDE * SIDE), FALLS = new Float32Array(SIDE * SIDE)
function drags(v: Float32Array, next: Float32Array, i: number, n: number, much: number, keep?: Float32Array) { if (keep && !(keep[n] > 0)) return; const d = (v[n] - v[i]) * much; v[i] += d; v[n] -= d; next[i] += d * DT; next[n] -= d * DT }
/** How much the water moves in it, in metres: how high it stands and how fast it goes. Every third cell is asked, for a wave is wider than that. */
function stirs({ next, v }: Tile): number {
  let a = 0, b = 0; for (let i = 0; i < v.length; i += 3) { const h = Math.abs(next[i]), r = Math.abs(v[i]); if (h > a) a = h; if (r > b) b = r } return Math.max(a, b * 0.25)
}
