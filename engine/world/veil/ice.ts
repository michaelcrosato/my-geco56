// Water under frost: where a veil that freezes lies on a lake or a stream it carries, and where that goes whoever stood there falls in. One solid sheet for each square of the veil, with its corners at the very places whose numbers the veil
// knows: so what is seen as ice is solid, and nothing else.
import type { Game } from '../../game'
import type { Veil } from '../veil'
import { SIDE } from './cells'

/** From so much frost on water carries, and it carries until there is less than that: at an edge that a fire holds, both change with every step. */ const FIRM = 0.6, THAWS = 0.42, /** Metres below the water to which its sheet goes down where there is none. */ PIT = 60, /** So many squares are looked at in a step. */ FEW = 4
interface Sheet { body?: any; /** For each corner the height of the ice, NaN where there is none. */ y: Float32Array }
export class Ice {
  private readonly sheets = new Map<number, Sheet>(); /** The veil that it belongs to. */ of?: Veil
  constructor(readonly g: Game) {}
  /** The height of the ice at a place, if there is any: the same triangles that people stand on. */
  at(x: number, z: number): number | undefined {
    if (!this.sheets.size) return undefined; const c = this.of!._cells, u = (x - c.x0) / c.cell - 0.5, v = (z - c.z0) / c.cell - 0.5, i = Math.floor(u), j = Math.floor(v), s = this.sheets.get((j >> 5) * c.n + (i >> 5)); if (!s || i < 0 || j < 0) return undefined
    const a = u - i, b = v - j, k = (j & 31) * WIDE + (i & 31), p = s.y[k + 1], q = s.y[k + WIDE], r = a + b < 1 ? s.y[k] : s.y[k + WIDE + 1]; return p === p && q === q && r === r ? a + b < 1 ? r + a * (p - r) + b * (q - r) : r + (1 - a) * (q - r) + (1 - b) * (p - r) : undefined
  }
  /** Once in every step: squares in which frost has come or gone. all: before anybody sees the scene. */
  tick(veils: readonly Veil[]) {
    const v = this.of?.alive ? this.of : veils.find((v) => v._o.freezes); if (v !== this.of) { this.clear(); this.of = v; if (v) v._cells.watch = new Set(Array.from({ length: v._cells.n ** 2 }, (_, k) => k)) } if (!v) return
    const { g } = this, c = v._cells, news = c.watch!; if (!news.size) return; const pools = g.water.all.filter((w) => w.alive && w.kind !== 'lava' && w.kind !== 'ice'); if (!pools.length) return; let left = g.clock.tick < 3 ? Infinity : FEW
    for (const k of news) { news.delete(k); if (this.lay(k, pools) && !--left) return }
  }
  /** Makes the sheet of one square anew. False if there was nothing to do in it. */
  private lay(k: number, pools: Game['water']['all']): boolean {
    const { g, sheets } = this, c = this.of!._cells, { n, cell, side } = c, X = c.x0 + (k % n) * side, Z = c.z0 + Math.floor(k / n) * side, was = sheets.get(k), t = c.tiles[k], here = pools.filter((w) => { const b = w.bounds; return b[0] < X + side + 1 && b[2] > X - 1 && b[1] < Z + side + 1 && b[3] > Z - 1 })
    if (!here.length || !t && c.even[k] < FIRM && !was) return false; const y = new Float32Array(WIDE * WIDE).fill(NaN), u = k % n * SIDE, v = Math.floor(k / n) * SIDE; let any = false, wet = false
    for (let j = 0, o = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++, o++) if (c.get(u + i, v + j) >= (was && was.y[o] === was.y[o] ? THAWS : FIRM)) { const x = X + (i + 0.5) * cell, z = Z + (j + 0.5) * cell; for (const w of here) { const h = w.line ? w.still(x, z) : w.shore ? w.shore.edge(x, z) < 2 ? w.level : -Infinity : w.still(x, z); if (h > -1e5 && !(h <= y[o])) { y[o] = h; any = true; wet ||= (g.terrainHeight?.(x, z) ?? -1e9) < h } } }
    if (!any || !wet) { if (!was) return true; this.drop(k, was); return true } if (was && was.y.every((h, i) => h === y[i] || h !== h && y[i] !== y[i])) return true
    let low = Infinity; for (const h of y) if (h < low) low = h; const R = g.physics.R, H = new Float32Array(WIDE * WIDE); for (let j = 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++) { const h = y[j * WIDE + i]; H[j + i * WIDE] = h === h ? h : low - PIT }
    // Moved aside by less than a tenth of a millimetre: see Terrain.collide().
    if (was?.body) g.physics.leave(was.body, true); const mid = side / 2 + cell / 2, body = g.physics.addWorld(R.ColliderDesc.heightfield(SIDE, SIDE, H, { x: side, y: 1, z: side }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(X + mid + 0.000087, 0, Z + mid + 0.000059)); g.physics.sheets.add(body.handle); sheets.set(k, { body, y }); this.told(X, Z, side); return true
  }
  private drop(k: number, s: Sheet) { this.g.physics.leave(s.body, true); this.g.physics.dirty = true; this.sheets.delete(k); const c = this.of!._cells; this.told(c.x0 + (k % c.n) * c.side, c.z0 + Math.floor(k / c.n) * c.side, c.side) }
  /** Whoever plans ways hears of it. */
  private told(x: number, z: number, side: number) { (this.g as any).nav?.dirty([x + side / 2, 0, z + side / 2], side * 0.75) }
  clear() { for (const s of this.sheets.values()) this.g.physics.leave(s.body, true); this.sheets.clear() }
}
const WIDE = SIDE + 1
