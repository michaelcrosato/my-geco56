// Water under frost: where a veil that freezes lies on a lake or a stream it carries, and where that goes whoever stood there falls in. One solid sheet for each square of the veil, with its corners at the very places whose numbers the veil
// knows: so what is seen as ice is solid, and nothing else. Over kilometres only the lakes around those who play have sheets; how high ice lies is known everywhere.
import type { Game } from '../../game'
import type { Veil } from '../veil'
import type { Water } from '../water'
import { SIDE, type Cells } from './cells'

/** From so much frost on water carries, and it carries until there is less than that: at an edge that a fire holds, both change with every step. */ const FIRM = 0.6, THAWS = 0.42, /** Metres below the water to which its sheet goes down where there is none. */ PIT = 60
/** So many squares are looked at in a step, and so many made anew. */ const LOOKS = 64, FEW = 3, /** Metres around those who play within which a wide land has sheets: farther away everybody rests. */ NEAR = 430
/** body: none where a square has frost, but no water. */ interface Sheet { body?: any; /** For each corner the height of the ice, NaN where there is none. */ y: Float32Array; /** What its square and those behind it were like when it was made. */ was: number }
export class Ice {
  private readonly sheets = new Map<number, Sheet>(); /** The veil that it belongs to. */ of?: Veil; private next = 0; private pools: Water[] = []; private asked = -1; /** Another number for other water. */ private sum = 0
  constructor(readonly g: Game) {}
  /** The height of the ice at a place, if there is any: the same triangles that people stand on. */
  at(x: number, z: number): number | undefined {
    const c = this.of?._cells; if (!c || !this.pools.length) return undefined; const u = (x - c.x0) / c.cell - 0.5, v = (z - c.z0) / c.cell - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0) return undefined; const s = this.sheets.get((j >> 5) * c.n + (i >> 5))
    if (!s) { if (!this.wide || c.at(x, z) < FIRM) return undefined; const h = this.top(x, z); return h > this.bed(x, z) ? h : undefined }
    const a = u - i, b = v - j, k = (j & 31) * WIDE + (i & 31), p = s.y[k + 1], q = s.y[k + WIDE], r = a + b < 1 ? s.y[k] : s.y[k + WIDE + 1]; return p === p && q === q && r === r ? a + b < 1 ? r + a * (p - r) + b * (q - r) : r + (1 - a) * (q - r) + (1 - b) * (p - r) : undefined
  }
  private get wide() { return !!this.g.land?.soil.wide }
  /** How high the water stands at a place, if it is some that can freeze. */
  private top(x: number, z: number, of: readonly Water[] = this.pools): number { let y = -Infinity; for (const w of of) { const b = w.bounds; if (x < b[0] - 1 || x > b[2] + 1 || z < b[1] - 1 || z > b[3] + 1) continue; const h = w.shore ? w.shore.edge(x, z) < 2 ? w.level : -Infinity : w.still(x, z); if (h > y) y = h } return y }
  /** How high the ground lies, roughly over kilometres: there an exact answer makes a piece of land. */
  private bed(x: number, z: number): number { const { land } = this.g, soil = land?.soil; return soil?.wide ? soil.rough(x, z, 2) : this.g.terrainHeight?.(x, z) ?? -1e5 }
  /** Once in every step: some squares after the others, whether frost has come or gone there. Before anybody sees the scene all of them. */
  tick(veils: readonly Veil[]) {
    const { g } = this, v = this.of?.alive ? this.of : veils.find((v) => v._o.freezes); if (v !== this.of) { this.clear(); this.of = v } if (!v) return; const { tick } = g.clock, { all } = g.water
    const c = v._cells, { n } = c; if (all.length !== this.asked || tick % 60 === 0) {
      // Water that has come, gone or risen: all sheets are looked at anew.
      this.asked = all.length; let sum = 0; this.pools = all.filter((w) => w.alive && w.kind !== 'lava' && w.kind !== 'ice' && v._spans(w.level)); for (const w of this.pools) sum = sum * 1.7 + w.level + 9; if (sum !== this.sum) { this.sum = sum; for (const [k, s] of this.sheets) if (this.pools.length) s.was = NaN; else this.drop(k, s, c) }
    }
    if (!this.pools.length) return; const first = tick < 3; let left = first ? Infinity : FEW
    if (!this.wide) { for (let i = first ? n * n : LOOKS; i > 0 && left > 0; i--) { this.next = (this.next + 1) % (n * n); if (this.lay(this.next, c)) left-- } return }
    // Squares around everybody who plays, one ring of rows after the other.
    const here = g.players.flatMap((p) => p.entity ? [p.entity.place] : []), m = Math.ceil(NEAR / c.side), row = m * 2 + 1, sum = here.length * row * row; if (!sum) return
    for (let i = first ? sum : LOOKS; i > 0 && left > 0; i--) { const q = this.next = (this.next + 1) % sum, p = here[Math.floor(q / (row * row))], a = Math.floor((p.x - c.x0) / c.side) + q % row - m, b = Math.floor((p.z - c.z0) / c.side) + Math.floor(q / row) % row - m; if (a >= 0 && b >= 0 && a < n && b < n && this.lay(b * n + a, c)) left-- }
    if (tick % 120 === 0) for (const [k, s] of this.sheets) { const x = c.x0 + (k % n + 0.5) * c.side, z = c.z0 + (Math.floor(k / n) + 0.5) * c.side; if (here.every((p) => Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) > NEAR + c.side * 2)) this.drop(k, s, c) }
  }
  /** Makes the sheet of one square anew, if that is another one now. False if there was nothing to do. */
  private lay(k: number, c: Cells): boolean {
    const { g, sheets } = this, { n, cell, side } = c, old = sheets.get(k); if (!old && !c.tiles[k] && c.even[k] < FIRM) return false; const now = like(like(like(like(0, c, k), c, k + 1), c, k + n), c, k + n + 1); if (old?.was === now) return false; if (old) old.was = now
    const X = c.x0 + (k % n) * side, Z = c.z0 + Math.floor(k / n) * side, here = this.pools.filter((w) => { const b = w.bounds; return b[0] < X + side + 1 && b[2] > X - 1 && b[1] < Z + side + 1 && b[3] > Z - 1 }); if (!here.length) { if (old?.body) this.drop(k, old, c); sheets.set(k, { y: NONE, was: now }); return !!old?.body }
    const y = new Float32Array(WIDE * WIDE).fill(NaN), u = k % n * SIDE, v = Math.floor(k / n) * SIDE; let any = false, wet = false, same = !!old
    for (let j = 0, o = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++, o++) { if (c.get(u + i, v + j) >= (old && old.y[o] === old.y[o] ? THAWS : FIRM)) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell, h = this.top(x, z, here); if (h > -1e5) { y[o] = h; any = true; if (!wet && (i + j) % 4 === 0) wet = this.bed(x, z) < h } } same &&= y[o] === old!.y[o] || y[o] !== y[o] && old!.y[o] !== old!.y[o] }
    if (same) return false; if (!any || !wet) { if (old?.body) this.drop(k, old, c); sheets.set(k, { y: NONE, was: now }); return true }
    let low = Infinity; for (const h of y) if (h < low) low = h; const R = g.physics.R, H = new Float32Array(WIDE * WIDE); for (let j = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++) { const h = y[j * WIDE + i]; H[j + i * WIDE] = h === h ? h : low - PIT }
    // Moved aside by less than a tenth of a millimetre: see Terrain.collide().
    if (old?.body) g.physics.leave(old.body, true); const mid = side / 2 + cell / 2, body = g.physics.addWorld(R.ColliderDesc.heightfield(SIDE, SIDE, H, { x: side, y: 1, z: side }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(X + mid + 0.000087, 0, Z + mid + 0.000059)); g.physics.sheets.add(body.handle); sheets.set(k, { body, y, was: now }); this.told(X, Z, side); return true
  }
  private drop(k: number, s: Sheet, c: Cells) { this.sheets.delete(k); if (!s.body) return; this.g.physics.leave(s.body, true); this.g.physics.dirty = true; this.told(c.x0 + (k % c.n) * c.side, c.z0 + Math.floor(k / c.n) * c.side, c.side) }
  /** Whoever plans ways hears of it. */
  private told(x: number, z: number, side: number) { this.g.nav?.dirty([x + side / 2, 0, z + side / 2], side * 0.75) }
  clear() { for (const s of this.sheets.values()) if (s.body) this.g.physics.leave(s.body, true); this.sheets.clear(); this.of = undefined; this.next = this.sum = 0; this.pools = []; this.asked = -1 }
}
const WIDE = SIDE + 1, NONE = new Float32Array(WIDE * WIDE).fill(NaN)
/** One number out of those before and what a square is like now. */ const like = (h: number, c: Cells, k: number) => Math.imul(h ^ (c.tiles[k] ? c.tiles[k]!.turn + 1 : -Math.round(c.even[k] * 4096) - 1), 16777619)
