// Shapes the land: what a biome's hills look like, how the world ends, where rivers, lakes and paths run.
import { Kept } from '../core/kept'
import { fail, warn } from '../core/errors'
import { Rng, clamp, noise2, smooth } from '../core/math'
import { along, digPool, digValley, Shore } from './basin'
import type { Edge, Horizon, ShapeFn, Tools } from './shape'
import { SHAPES } from './shapes'
import type { Terrain } from './terrain'
import type { Box, Wide } from './wide'
import type { Cone } from './wide/relief'
import { GRAINY, gullies, LATTICE, Nature } from './wide/nature'
import { PAD, SIDE, WAY, worn, type Tile } from './wide/tile'
import { crossings, Plan, type Crossing, type River } from './wide/ways'

export { duneRidge, Tools, type Edge, type Horizon, type ShapeFn } from './shape'
export type XZ = { x: number; z: number }

export interface LandSpec {
  shape: ShapeFn; edge: Edge; horizon: Horizon; /** Metres of the far relief. */ far?: number
  /** Gullies on steep ground, 0..1. */ erode?: number
  /** Water height, or null for a dry world. */ level: number | null; /** The lakes are frozen: level with the shore, to walk on. */ ice?: boolean
  hills: number; seed: number
  river?: { width: number; depth: number }; lakes?: { r: number; depth: number; count: number }
  /** How many trails lead away from the middle, and how wide they are. */ trails?: number; trail?: number
  /** Points of paths given by the game. */ paths?: XZ[][]
  flat?: { x: number; z: number; r: number; y?: number }[]; /** Airstrips, from end to end. */ runways?: [XZ, XZ][]
  /** The game's own height, given x, z and the natural height. */ height?: (x: number, z: number, natural: number) => number
  /** Of a land of kilometres: how many rivers run down from its heights, or the lines of the game's own; is the shape one with a coast? */ rivers?: number | XZ[][]; ocean?: boolean; /** A volcano in it. */ cone?: Cone
  /** How much of the ground grass covers, 0..1, and how patchy it is. */ cover: number; patchy?: number; /** Metres above the water where it begins. */ dry?: number
}



/** Heights before anybody built or dug: to work them out takes a tenth of a second. */
const wild = new Kept<Float32Array>(2, 'heights'), names = new Map<ShapeFn, number>()
/** Whole lands, with their lakes and ways. */
const lands = new Kept<{ h: Float32Array; mask: Uint8Array; sea: Float32Array; dice: [number, number, number, number]; there: Pick<Land, 'river' | 'lakes' | 'trails' | 'sights' | 'strips'> }>(2, 'land')
export class Land {
  readonly tools: Tools; readonly rng: Rng
  river?: XZ[]; readonly lakes: { x: number; z: number; r: number; /** The line of the ice, in frozen worlds. */ shore?: Shore }[] = []; readonly trails: { pts: XZ[]; width: number; /** How high its middle lies at each of them: over a river as high as its bridge. */ ys: number[] }[] = []
  /** Good places for something worth finding, far apart, at the ends of the trails. */ readonly sights: (XZ & { /** The last place of the way there, before it. */ from?: XZ })[] = []
  /** @internal Of a land of kilometres: how much of a place woods hide, from which level on they are seen as a colour. */ woods?: { cover(x: number, z: number, y: number, slope: number): number; from: number }
  /** @internal Of a land of kilometres: its rough plan, and its rivers. */ plan?: Plan; readonly rivers: River[] = []; /** Where ways go over them. */ readonly bridges: Crossing[] = []; /** Airstrips: their ends, how wide and how high they are. */ readonly strips: { a: XZ; b: XZ; width: number; y: number }[] = []; /** What there was before anybody built or dug. */ readonly nature: Nature; readonly out: Nature['out']; readonly full: Nature['full']; /** What full() follows from. */ readonly key: string; /** @internal That says so on the next visit too: its shape is one of the engine's own. */ readonly known: boolean
  constructor(readonly t: Terrain | Wide, readonly o: LandSpec) {
    this.rng = new Rng(`land/${o.seed}`); this.nature = new Nature(o.shape, o, t.half, t.wide, this.rng); this.tools = this.nature.tools; this.out = this.nature.out; this.full = this.nature.full
    const own = Object.keys(SHAPES).find((k) => SHAPES[k as keyof typeof SHAPES] === o.shape); let shape = own ? undefined : names.get(o.shape); if (!own && shape === undefined) names.set(o.shape, shape = names.size); this.known = !!own; this.key = [own ?? shape, t.size, o.edge, o.horizon, o.far, o.level, o.hills, o.seed, !!o.cone, !!o.ocean].join()
  }
  /** Works out every height and mask, or takes them from the last time that the same land was wanted. */
  sculpt() {
    const { t, o } = this; if (t.wide) return this.vast(t); if (o.height || o.ice || !this.known) return this.shapes(t, this.known) /* a function of the game has a hand in it, or lakes with shores of their own */; let fresh = false
    const all = lands.get(`${this.key}|${JSON.stringify(o)}`, () => { fresh = true; this.shapes(t, false); const { river, lakes, trails, sights, strips } = this; return { h: t.h.slice(), mask: t.mask.slice(), sea: t.sea.slice(), dice: this.rng.state, there: structuredClone({ river, lakes, trails, sights, strips }) } }); if (fresh) return
    t.h.set(all.h); t.mask.set(all.mask); t.sea.set(all.sea); this.rng.state = all.dice; const { river, lakes, trails, sights, strips } = structuredClone(all.there) /* the game may add to them */; this.river = river; this.lakes.push(...lakes); this.trails.push(...trails); this.sights.push(...sights); this.strips.push(...strips)
  }
  /** later: its heights are worth keeping for the next visit, for all of it is not. */
  private shapes(t: Terrain, later: boolean) {
    const { o } = this, low = o.level, { N, xs, h, mask } = t
    h.set(wild.get(`${this.key}|${o.erode}`, () => { for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] = this.full(xs[i], xs[j]); if (o.erode) this.erode(o.erode); return h.slice() }, later))
    if (o.height) for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = clamp(xs[i], -t.half, t.half), z = clamp(xs[j], -t.half, t.half), v = o.height(x, z, h[k]); if (typeof v === 'number' && v === v) h[k] = v; else if (v !== undefined) this.nowhere(x, z, v) }
    if (low !== null) { if (o.river) this.carveRiver(o.river, low); if (o.lakes) this.carveLakes(o.lakes, low) }
    if (!o.height) this.level(0, 0, 9, 24, Math.max(this.mean(0, 0, 10), (low ?? -1e9) + 1.1))
    for (const f of o.flat ?? []) this.site(f, low)
    for (let i = 0; i < mask.length; i++) mask[i] = 0
    t.sea.fill(low === null || o.ice ? -1000 : low); for (const [a, b] of o.runways ?? []) this.runway(a, b)
    if (o.paths?.length) for (const p of o.paths) this.trail(p, o.trail ?? 3)
    else if (o.trails) this.wander(o.trails, o.trail ?? 2.6)
    this.cover()
  }
  /** A land of kilometres: nothing of it is worked out yet, but it is settled what will be there. */
  private vast(t: Wide) {
    const { o } = this, low = o.level, own = o.height; t.nature = (p, given) => { const n = own ? Nature.net(p.step).w ** 2 : SIDE * SIDE; if (given && !own) p.h.set(given.subarray(0, n)); else this.nature.piece(p.x, p.z, p.step, p.h, own && ((x, z, n) => this.shaped(x, z, n)), given); if (p.step < GRAINY) p.grain = given ? given.subarray(n) : Nature.grain(p.x, p.z, p.step, new Float64Array(2 * SIDE * SIDE)) }; if (own) this.steady(own)
    const at = own ? (x: number, z: number, cell: number) => this.shaped(x, z, this.full(x, z, cell)) : this.full
    t.plan = this.plan = new Plan(t.half, at, low); t.stamp(ALL, (p) => { p.sea.fill(low === null || o.ice ? -1000 : low); for (let k = 3; k < p.mask.length; k += 4) p.mask[k] = 255 /* grass may grow wherever nothing says no */ }, [])
    const shy = (x: number, z: number) => x * x + z * z < 4900 || (o.flat ?? []).some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 < (f.r + 40) ** 2) || (o.runways ?? []).some(([a, b]) => off(a, b, x, z) < 90)
    const drawn = Array.isArray(o.rivers) ? o.rivers.map((p, i) => { const r = this.plan!.lay(p), e = r[r.length - 1], long = p.reduce((n, q, k) => k ? n + Math.sqrt((q.x - p[k - 1].x) ** 2 + (q.z - p[k - 1].z) ** 2) : 0, 0); if (r.length * 3 < long * 0.8) warn(`g.world(): rivers[${i}] ends at [${e.x.toFixed(0)}, ${e.z.toFixed(0)}], for the land rises before it.`, 'Water runs down: lead it through lower ground, or shape a valley for it in height().'); return r }) : null
    for (const r of drawn ?? this.plan.rivers(o.rivers as number ?? 0, o.seed % 991, shy)) { this.rivers.push(r); const run = along(r); t.stamp(boxOf(r, 76), (p) => digValley(p, r, run, o.ice ? null : low), pieces(r, 40)) }
    if (o.ice && low !== null) t.stamp(ALL, ({ h }) => { for (let k = 0; k < h.length; k++) if (h[k] < low - 0.03) h[k] = low - 0.03 }, []) // lakes are frozen, level with their shores: one walks on them
    if (!own) this.level(0, 0, 9, 34, Math.max(this.mean(0, 0, 10), (low ?? -1e9) + 1.1))
    for (const f of o.flat ?? []) this.site(f, low); for (const [a, b] of o.runways ?? []) this.runway(a, b)
    if (o.paths?.length) for (const p of o.paths) this.trail(this.lead(p, o.trail ?? 3), o.trail ?? 3); this.roam(Math.round(clamp(t.half / 210, 5, 16)), o.trails && !o.paths?.length ? o.trail ?? 2.6 : 0)
    t.stamp(ALL, (p) => this.coverPiece(p as Tile), [])
  }
  /** A height() that says something else when it is asked again would make another land each time a piece of it comes back. */
  private steady(own: NonNullable<LandSpec['height']>) {
    for (let i = 0; i < 24; i++) { const x = ((i * 7919) % 97 / 97 - 0.5) * this.t.half * 1.9, z = ((i * 104729) % 89 / 89 - 0.5) * this.t.half * 1.9, a = own(x, z, 5), b = own(x, z, 5); if (a !== a && b !== b) this.nowhere(x, z, a); if (a !== b && (a === a || b === b)) fail(`g.world({ height }): height(${x.toFixed(0)}, ${z.toFixed(0)}) gives ${a} and then ${b}.`, 'A large land is worked out piece by piece while somebody walks through it, so the same place must always get the same height: no g.range(), Math.random() or numbers that change in it. Roll the dice before g.world() and use what came out.') }
  }
  /** A place without a height stays as nature made it, and somebody has to hear of it, once. */
  private nowhere(x: number, z: number, v: unknown) { if (this.told) return; this.told = true; warn(`g.world({ height }): height(${x.toFixed(0)}, ${z.toFixed(0)}) gives ${v}.`, 'It has to be a number of metres everywhere. A power of something below 0 and 0 / 0 have none: Math.max(0, 1 - d / r) ** 2.') } private told = false
  /** @internal How high the land was before rain, rivers and people shaped it: whatever grows goes by that, so that it is the same whenever it is asked. */
  wild(x: number, z: number): number { const y = this.full(x, z, LATTICE); return this.o.height ? this.shaped(x, z, y) : y }
  /** What the game's own height() says, and beyond the border, where nobody has asked it to, a land that goes on from there: water stays water. */
  private shaped(x: number, z: number, natural: number): number {
    const half = this.t.half, a = clamp(x, -half, half), b = clamp(z, -half, half), v = this.o.height!(a, b, natural), y = v === v ? v : natural, past = Math.max(Math.abs(x), Math.abs(z)) - half
    return past <= 0 || this.o.level !== null && y < this.o.level ? y : y + (natural - y) * smooth(0, 700, past)
  }
  /** Points that lie far apart are joined by a way that goes round what is steep and wet. Where nothing is in the way it is as straight as it was drawn. */
  lead(p: XZ[], width: number): XZ[] {
    const { plan } = this; if (!plan) return p; const out = [p[0]], ends: number[] = []; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2); if (l > plan.step * 4 && !this.easy(a, b, l, l > 420 ? 0.012 /* over level ground alone nobody lays so long a line */ : 0.16)) out.push(...plan.way(a, b, width < 3.6 ? 0.22 : 0.12, this.o.seed % 983 + i).slice(1)); else out.push(b); ends.push(out.length - 1) }
    // Where two such stretches meet nobody turns on the spot: the line goes through the place, but round the corner.
    for (const k of ends.slice(0, -1).reverse()) { const a = out[k - 1], q = out[k], b = out[k + 1], d = Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2) || 1, near = Math.min(Math.sqrt((q.x - a.x) ** 2 + (q.z - a.z) ** 2), Math.sqrt((q.x - b.x) ** 2 + (q.z - b.z) ** 2)), far = Math.min(near * 0.3, 6 + width * 2.5), ux = (b.x - a.x) / d * far, uz = (b.z - a.z) / d * far; if (near > 40) out.splice(k, 1, { x: q.x - ux, z: q.z - uz }, q, { x: q.x + ux, z: q.z + uz }) } return out
  }
  /** Can one go straight from one place to another, dry and nowhere steeper than that? What counts is the ground as it is now, levelled sites and all. */
  private easy(a: XZ, b: XZ, l: number, steep: number) { const t = this.t as Wide, n = Math.ceil(l / 16), low = this.o.level ?? -Infinity, at = (i: number) => t.rough(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, 3); let was = at(0); for (let i = 1; i <= n; i++) { const y = at(i); if (y < low + 0.7 || Math.abs(y - was) > l / n * steep) return false; was = y } return true }
  /** Places worth finding: hilltops, shores and high meadows in all directions, some near, some at the far end. A trail leads to most of them, from the nearest place where there is one already. */
  private roam(n: number, width: number) {
    const { half } = this.t, plan = this.plan!, rng = this.rng, a0 = rng.range(0, 6.283); for (let i = 0; i < n; i++) {
      let best: XZ | undefined, score = -1e9; for (let q = 0; q < 30; q++) {
        const a = a0 + (i + rng.range(-0.4, 0.4)) / n * 6.283, d = i % 2 ? half * rng.range(0.45, 0.82) : Math.min(half * 0.5, rng.range(260, 720)), x = Math.round(Math.sin(a) * d), z = Math.round(Math.cos(a) * d), y = plan.height(x, z), wet = this.o.level !== null && y < this.o.level + 1.5, around = (plan.height(x + 60, z) + plan.height(x - 60, z) + plan.height(x, z + 60) + plan.height(x, z - 60)) / 4
        const top = y - around, s = Math.min(top, 9) * 2 - Math.max(0, top - 13) * 8 /* a needle is nowhere to stand */ + Math.min(y, 150) * 0.1 - plan.slope(x, z) * 90 - (wet ? 400 : 0) - (this.out(x, z) > -60 ? 400 : 0) - (this.sights.some((o) => Math.hypot(o.x - x, o.z - z) < half * 0.16) ? 200 : 0) - (this.rivers.some((r) => r.some((p, k) => k % 8 === 0 && Math.hypot(p.x - x, p.z - z) < 40)) ? 200 : 0) + rng.range(0, 14); if (s > score) { score = s; best = { x, z } }
      } if (!best || score < -150) continue; const to: Land['sights'][number] = best; this.sights.push(to); if (!width || i % 3 === 2) continue
      let start: XZ = { x: 0, z: 0 }, least = Math.sqrt(to.x * to.x + to.z * to.z); for (const { pts } of this.trails) for (let q = 0; q < pts.length; q += 12) { const p = pts[q], d = Math.sqrt((p.x - to.x) ** 2 + (p.z - to.z) ** 2) + 40; if (d < least) { least = d; start = p } }
      this.trail(this.lead([start, to], width), width); const { pts } = this.trails[this.trails.length - 1]; to.from = pts[Math.max(0, pts.length - 14)]
    }
  }
  /** Levels a place for building. A pit or a mound that the game's own height() makes well inside it, steep and with level ground all round, stays. */
  private site(f: { x: number; z: number; r: number; y?: number }, low: number | null) {
    const { t, o } = this; let lo = 1e9, hi = -1e9, rim = 0, off = 0, steep = 0
    if (o.height && f.y === undefined) {
      for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283185, y = t.height(f.x + Math.cos(a) * f.r, f.z + Math.sin(a) * f.r); lo = Math.min(lo, y); hi = Math.max(hi, y); rim += y / 32 }
      const g = { x: 0, z: 0 }, look = (x: number, z: number, y: number) => { if ((x - f.x) ** 2 + (z - f.z) ** 2 > f.r * f.r) return; off = Math.max(off, Math.abs(y - rim)); t.gradient(x, z, g); steep = Math.max(steep, g.x * g.x + g.z * g.z) }
      if (!t.wide) t.each(f.x - f.r, f.z - f.r, f.x + f.r, f.z + f.r, (k, x, z) => look(x, z, t.h[k])); else for (let z = Math.ceil(f.z - f.r); z <= f.z + f.r; z++) for (let x = Math.ceil(f.x - f.r); x <= f.x + f.r; x++) look(x, z, t.height(x, z))
    }
    const own = off > 0.5 && steep > 0.2 && hi - lo < 1, y = f.y ?? Math.max(own ? rim : this.mean(f.x, f.z, f.r), (low ?? -1e9) + 0.6)
    this.level(f.x, f.z, f.r, f.r * 1.5 + 5, y, own ? 1 : 0)
  }
  /** Average height near a place. */
  mean(x: number, z: number, r: number) { const { t } = this; if (t.wide) return t.mean(x, z, r); let s = 0, n = 0; t.each(x - r, z - r, x + r, z + r, (k, a, b) => { if ((a - x) ** 2 + (b - z) ** 2 <= r * r) { s += t.h[k]; n++ } }); return n ? s / n : t.height(x, z) }
  /** Makes a round place level, easing into the land around it. keep spares what is much higher or lower. */
  level(x: number, z: number, r: number, reach: number, y: number, keep = 0) {
    const box: Box = [x - reach, z - reach, x + reach, z + reach], to = (a: number, b: number, h: number) => { const d = Math.sqrt((a - x) ** 2 + (b - z) ** 2); return d < reach ? h + (y - h) * (1 - smooth(r, reach, d)) * (1 - keep * smooth(0.15, 0.5, Math.abs(h - y))) : h }
    this.t.stamp(box, (t) => { const h = t.h; t.each(...box, (k, a, b) => { h[k] = to(a, b, h[k]) }) }); this.plan?.mould(box, to)
  }
  /** Lays an airstrip: level well beyond its ends and sides, with a trail as wide as it is. Gives its height. */
  runway(a: XZ, b: XZ, width = STRIP, height?: number): number {
    const { t } = this, l = Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2) || 1, ux = (b.x - a.x) / l * 20, uz = (b.z - a.z) / l * 20, A = { x: a.x - ux, z: a.z - uz }, B = { x: b.x + ux, z: b.z + uz }, half = width / 2 + 7; let sum = 0, lo = Infinity, hi = -Infinity
    for (let i = 0; i <= 24; i++) { const y = t.height(A.x + (B.x - A.x) * i / 24, A.z + (B.z - A.z) * i / 24); sum += y / 25; lo = Math.min(lo, y); hi = Math.max(hi, y) }
    const y = height ?? Math.max(sum, (this.o.level ?? -1e9) + 1), reach = half + clamp(Math.max(hi - y, y - lo) * 2.6, 14, 80), box = boxOf([A, B], reach), k = (d: number) => 1 - smooth(half, reach, d)
    t.stamp(box, (t) => t.along([A, B], reach, (i, d) => { t.h[i] += (y - t.h[i]) * k(d) })); this.plan?.mould(box, (x, z, h) => h + (y - h) * k(off(A, B, x, z))); this.trail([a, b], width); this.strips.push({ a, b, width, y }); return y
  }
  /** Cuts gullies that run down the slopes, finer and finer, the way rain does. */
  private erode(amount: number) {
    const { N, T, xs, h } = this.t as Terrain, src = h.slice(), s = this.tools.seed
    for (let j = 1; j < T; j++) for (let i = 1; i < T; i++) {
      const k = j * N + i, x = xs[i], z = xs[j], cell = xs[i + 1] - xs[i] > xs[j + 1] - xs[j] ? xs[i + 1] - xs[i] : xs[j + 1] - xs[j]
      const gx = (src[k + 1] - src[k - 1]) / (xs[i + 1] - xs[i - 1]), gz = (src[k + N] - src[k - N]) / (xs[j + 1] - xs[j - 1])
      h[k] += gullies(x, z, gx, gz, cell, s) * amount
    }
  }
  private carveRiver(r: { width: number; depth: number }, low: number) {
    // From one side to the other, past the middle at a distance, winding.
    const { half, reach } = this.t as Terrain, rng = this.rng, a = rng.range(0, 6.283), side = rng.chance(0.5) ? 1 : -1, off = half * rng.range(0.34, 0.46), c = Math.cos(a), s = Math.sin(a), pts: XZ[] = [], n = 64, L = reach * 1.15
    for (let i = 0; i <= n; i++) { const u = (i / n * 2 - 1) * L, wig = noise2(u / 55, 3.3, this.tools.seed) * 24 + noise2(u / 21, 9.1, this.tools.seed) * 6, v = side * off + wig; pts.push({ x: Math.round((c * u - s * v) * 64) / 64, z: Math.round((s * u + c * v) * 64) / 64 }) }
    this.river = pts; const t = this.t as Terrain, h = t.h, w = r.width / 2
    t.along(pts, w + 34, (k, d, run, x, z) => {
      const ww = w * (1 + 0.3 * noise2(run / 23, 1.7, 5)), e = d + noise2(x / 9, z / 9, 3) * 1.4
      if (e < ww) { const v = e / ww; h[k] = Math.min(h[k], low - 0.1 - r.depth * (1 - v * v)) }
      else h[k] = lerpTo(low - 0.1 + (e - ww) * 0.17, h[k], smooth(ww + 2, ww + 30, e)) // an even slope across the water's edge draws a smooth shoreline
    })
  }
  /** The river's valley beyond the grid, where only the far hills are. */
  valley(x: number, z: number, h: number): number {
    const p = this.river, r = this.o.river; if (!p || !r) return h; const low = this.o.level ?? 0, w = r.width / 2; let d = 1e9
    for (let i = 0; i + 1 < p.length; i++) { const ex = p[i + 1].x - p[i].x, ez = p[i + 1].z - p[i].z, t = clamp(((x - p[i].x) * ex + (z - p[i].z) * ez) / (ex * ex + ez * ez || 1)), a = p[i].x + ex * t - x, b = p[i].z + ez * t - z; d = Math.min(d, a * a + b * b) }
    d = Math.sqrt(d); return d < w ? Math.min(h, low - 0.1 - r.depth * (1 - d * d / w / w)) : lerpTo(low - 0.1 + (d - w) * 0.17, h, smooth(w + 2, w + 30, d))
  }
  private carveLakes(l: { r: number; depth: number; count: number }, low: number) {
    const t = this.t as Terrain, h = t.h, half = t.half, rng = this.rng
    for (let q = 0; q < l.count; q++) {
      let x = 0, z = 0; const r = l.r * rng.range(0.8, 1.25)
      for (let tries = 0; tries < 40; tries++) { const a = rng.range(0, 6.283), d = half * rng.range(0.4, 0.66); x = Math.round(Math.cos(a) * d); z = Math.round(Math.sin(a) * d); if (d > r + 20 && !this.lakes.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 14) && this.out(x, z) < -r - 4 && !(this.river ?? []).some((p) => Math.hypot(p.x - x, p.z - z) < r)) break }
      if (this.o.ice) { const shore = new Shore(x, z, r, null, this.o.seed + q); this.lakes.push({ x, z, r, shore }); digPool(t, shore, low, 0.03, 26); continue }
      this.lakes.push({ x, z, r }); const reach = r * 2.1 + 8
      t.each(x - reach, z - reach, x + reach, z + reach, (k, a, b) => {
        const dx = a - x, dz = b - z, d = Math.sqrt(dx * dx + dz * dz) / (r * (1 + 0.32 * noise2(a / r * 0.9, b / r * 0.9, 11 + q) + 0.08 * noise2(a / 7, b / 7, 12)))
        if (d < 1) h[k] = Math.min(h[k], low - 0.15 - l.depth * (1 - smooth(0.25, 1, d)))
        else h[k] = lerpTo(low - 0.1 + (d - 1) * r * 0.16, h[k], smooth(1.05, 2.1, d))
      })
    }
  }
  /** Trails from the middle to places worth finding. */
  private wander(count: number, width: number) {
    const { half } = this.t, rng = this.rng, a0 = rng.range(0, 6.283)
    for (let i = 0; i < count; i++) {
      let best: XZ = { x: 0, z: half * 0.6 }, score = -1e9
      for (let q = 0; q < 14; q++) { const a = a0 + (i + rng.range(-0.3, 0.3)) / count * 6.283, d = half * rng.range(0.5, 0.8), x = Math.round(Math.sin(a) * d), z = Math.round(Math.cos(a) * d), y = this.t.height(x, z), wet = this.o.level !== null && y < this.o.level + 0.6, s = y * 0.12 - (wet ? 100 : 0) - (this.out(x, z) > -9 ? 60 : 0) + rng.range(0, 1); if (s > score) { score = s; best = { x, z } } }
      if (score < -40) continue
      this.sights.push(best)
      const pts: XZ[] = [], n = Math.max(6, Math.round(Math.hypot(best.x, best.z) / 6)), l = Math.hypot(best.x, best.z), px = -best.z / l, pz = best.x / l
      for (let q = 0; q <= n; q++) { const u = q / n, w = (noise2(u * 2.6 + i * 7.7, 2.2, this.tools.seed) * 0.26 * l + noise2(u * 7 + i * 3.1, 6.6, this.tools.seed) * 0.05 * l) * Math.sin(Math.PI * u); pts.push({ x: snap64(best.x * u + px * w), z: snap64(best.z * u + pz * w) }) }
      this.trail(pts, width)
    }
  }
  /** Presses a path into the land: level across, gentle along, marked in the mask. */
  trail(raw: XZ[], width: number, mark = 1) {
    const pts = smoothLine(raw), t = this.t, low = this.o.level, ys: number[] = [], road = t.wide && width >= 3.6; let run = 0; const at: number[] = [0]
    for (let i = 0; i < pts.length; i++) { ys.push(t.wide ? t.rough(pts[i].x, pts[i].z) : t.height(pts[i].x, pts[i].z)); if (i) { run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); at.push(run) } }
    for (let p = 0; p < (road ? 90 : t.wide ? 16 : 6); p++) { const c = ys.slice(); for (let i = 1; i < ys.length - 1; i++) ys[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4 }
    const gaps = this.rivers.length ? crossings(pts, ys, at, this.rivers, width) : []; this.bridges.push(...gaps); this.trails.push({ pts, width, ys: ys.map((y) => y - 0.06) }); const reach = width * 0.5 + (road ? 16 : 6), near = road && gaps.length ? at.map((s) => Math.max(...gaps.map((o) => smooth(34, 8, Math.max(o.from - s, s - o.to))))) : undefined
    t.stamp(boxOf(pts, reach), (t) => {
      const { h, mask } = t, w = Math.max(width, t.step * 1.1) / 2, much = Math.min(1, width / t.step / 0.8) * mark /* from afar, where the points of the land lie wider apart than it is wide, it is a faint line */; let q = 0
      t.along(pts, Math.max(reach, t.lines ? width / 2 + WAY * t.step : w * 1.3), (k, d, s, x, z) => {
        for (const o of gaps) if (s > o.from + 0.4 && s < o.to - 0.4) return
        while (q > 0 && at[q] > s) q--; while (q < at.length - 2 && at[q + 1] < s) q++
        const f = clamp((s - at[q]) / Math.max(1e-6, at[q + 1] - at[q])), y = ys[q] + (ys[Math.min(q + 1, ys.length - 1)] - ys[q]) * f, bed = t.sea[k] > h[k] && (mask[k * 4 + 2] > 200 || low !== null && t.sea[k] < low + 0.03) // a road that comes to a river ends at the water, and goes on beyond it. Beside a steep brook the ground lies below the water a little way up, and is dry all the same
        if ((low === null || y > low + 0.15) && !(road && bed)) {
          // Its slopes are gentle, and steep beside a bridge, or they would cut away the banks of the stream it crosses. No bank sinks below its water.
          const was = h[k], off = Math.abs(was - y), n = near ? near[q] + (near[Math.min(q + 1, near.length - 1)] - near[q]) * f : 0, v = was + (y - 0.06 - was) * (1 - smooth(w * 0.8, w + (road ? clamp(off * (2.2 - n * 1.3), 3 - n * 1.5, 15) : 5), d)); h[k] = road && d > w + 0.6 && t.sea[k] > (low ?? -1000) + 0.03 ? Math.max(v, Math.min(was, t.sea[k] + 0.15)) : v
        }
        // How far its edge is, or in a small land how much of it is there.
        const m = t.lines ? clamp(0.5 + (Math.max(width, t.step * 0.6) * 0.5 - d) / (2 * WAY * t.step)) * mark : (1 - smooth(w * 0.45, w * 1.25, d + noise2(x / 3.1, z / 3.1, 4) * 0.5)) * much; if (m > mask[k * 4 + 1] / 255 && !(road && bed)) mask[k * 4 + 1] = Math.round(m * 255)
      })
    }, t.wide ? pieces(pts, 20) : undefined)
  }
  /** Fills the masks that follow from the shape: which ground, how wet, how much grass. */
  cover() {
    const t = this.t as Terrain, { N, xs, h, mask } = t
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const x = xs[i], z = xs[j], y = h[k], a = i < N - 1 ? i : i - 1, b = j < N - 1 ? j : j - 1, sx = (h[b * N + a + 1] - h[b * N + a]) / (xs[a + 1] - xs[a]), sz = (h[(b + 1) * N + a] - h[b * N + a]) / (xs[b + 1] - xs[b]), slope = Math.sqrt(sx * sx + sz * sz)
      this.grain(mask, k, y, slope, noise2(x / 26, z / 26, 21) * 0.6 + noise2(x / 9, z / 9, 22) * 0.4, noise2(x / 17, z / 17, 23) * 0.6 + noise2(x / 6, z / 6, 24) * 0.4, t.step)
    }
  }
  /** The same for a piece of a large land. */
  private coverPiece(t: Tile) {
    const { h, mask, step, grain: G } = t; for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) { const q = (j < SIDE - 1 ? k : k - SIDE) - (i < SIDE - 1 ? 0 : 1), sx = (h[q + 1] - h[q]) / step, sz = (h[q + SIDE] - h[q]) / step; this.grain(mask, k, h[k], Math.sqrt(sx * sx + sz * sz), G ? G[k * 2] : 0.067, G ? G[k * 2 + 1] : -0.015 /* as much of the second ground and of grass as the finer ones have on the average, or a pilot would see a square of another colour below him */, step) }
    t.grain = undefined; const { woods } = this; if (!woods || t.level < woods.from) return
    // Woods seen from afar: worked out for every second point, and drawn evenly between those.
    const M = (SIDE + 1) / 2, c = CROWNS; for (let j = 0, q = 0; j < M; j++) for (let i = 0; i < M; i++, q++) { const k = j * 2 * SIDE + i * 2, a = i * 2 < SIDE - 1 ? k : k - 1, b = j * 2 < SIDE - 1 ? k : k - SIDE, sx = (h[a + 1] - h[a]) / step, sz = (h[b + SIDE] - h[b]) / step; c[q] = woods.cover(t.x + (i * 2 - PAD) * step, t.z + (j * 2 - PAD) * step, h[k], Math.sqrt(sx * sx + sz * sz)) }
    for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) { const q = (j >> 1) * M + (i >> 1), a = i & 1, b = (j & 1) * M; mask[k * 4] = Math.round((c[q] + c[q + a] + c[q + b] + c[q + a + b]) / 4 * 255) }
  }
  /** v and g: how patchy the ground and the grass are there. */
  private grain(mask: Uint8Array, k: number, y: number, slope: number, v: number, g: number, step: number) {
    const { o } = this, low = o.level ?? -1e9, patch = o.patchy ?? 0.35
    mask[k * 4] = Math.round(clamp(0.5 + v * 0.9 - 0.08) * 255)
    const wet = o.ice ? 0 : 1 - smooth(0.25, 1.5, y - low); mask[k * 4 + 2] = Math.max(this.t.wide ? mask[k * 4 + 2] : 0, Math.round(clamp(wet * 0.9) * 255 * (low > -1e8 ? 1 : 0)))
    const path = this.t.lines ? worn(mask[k * 4 + 1] / 255, step) : mask[k * 4 + 1] / 255
    mask[k * 4 + 3] = Math.round((this.t.wide ? mask[k * 4 + 3] : 255) * o.cover * clamp(1 + (g - 0.15) * 2.4 * patch * 2, clamp(0.44 - patch * 0.36), 1) * (1 - smooth(0.55, 0.85, slope)) * (1 - smooth(0.45, 0.75, path)) * smooth((o.dry ?? 0.6) * 0.3, o.dry ?? 0.6, y - low + g * 0.3))
  }
}
const CROWNS = new Float64Array(((SIDE + 1) / 2) ** 2)
/** All of it. */ const ALL: Box = [-1e7, -1e7, 1e7, 1e7]
/** A box round a line, so many metres outside; and boxes round pieces of it. */
const boxOf = (p: XZ[], wide: number): Box => { const b: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of p) { b[0] = Math.min(b[0], q.x - wide); b[1] = Math.min(b[1], q.z - wide); b[2] = Math.max(b[2], q.x + wide); b[3] = Math.max(b[3], q.z + wide) } return b }
const pieces = (p: XZ[], wide: number): Box[] => Array.from({ length: Math.ceil(p.length / 24) }, (_, i) => boxOf(p.slice(i * 24, i * 24 + 25), wide))
const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t
/** Metres from a place to the line between two others. */
const off = (a: XZ, b: XZ, x: number, z: number) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)); return Math.sqrt((a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2) }
/** Metres across an airstrip. */ export const STRIP = 18
const snap64 = (v: number) => Math.round(v * 64) / 64
/** Rounds the corners of a line of points and spaces them about 1.5 m apart. Where some of them lie much further apart than others it goes by the distance between them, or it would shoot past the near ones and come back in a loop. */
export function smoothLine(p: XZ[], gap = 1.5): XZ[] {
  if (p.length < 3) return p.length === 2 ? resample(p, gap) : p
  let least = Infinity, most = 0; for (let i = 1; i < p.length; i++) { const d = Math.sqrt((p[i].x - p[i - 1].x) ** 2 + (p[i].z - p[i - 1].z) ** 2); least = Math.min(least, d); most = Math.max(most, d) } if (most > least * 2.2) return unevenLine(p, gap)
  const out: XZ[] = []
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / gap))
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, f = (w: number, x: number, y: number, z: number) => snap64(0.5 * (2 * x + (y - w) * t + (2 * w - 5 * x + 4 * y - z) * t2 + (3 * x - w - 3 * y + z) * t3)); out.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) }) }
  }
  out.push(p[p.length - 1]); return out
}
/** The same through points of which each is reached after the root of its distance from the last one: such a curve neither loops nor swings out, however they stand. */
function unevenLine(p: XZ[], gap: number): XZ[] {
  const out: XZ[] = [], root = (a: XZ, b: XZ) => Math.max(1e-3, Math.sqrt(Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2))), beyond = (a: XZ, b: XZ): XZ => ({ x: 2 * a.x - b.x, z: 2 * a.z - b.z })
  for (let i = 0; i + 1 < p.length; i++) {
    const b = p[i], c = p[i + 1], a = p[i - 1] ?? beyond(b, c), d = p[i + 2] ?? beyond(c, b), A = root(a, b), B = root(b, c), C = root(c, d), n = Math.max(1, Math.round(Math.sqrt((c.x - b.x) ** 2 + (c.z - b.z) ** 2) / gap))
    // How fast the curve goes through b and through c, for a stretch that is over in 1.
    const pace = (w: number, x: number, y: number, z: number): [number, number] => [B * ((x - w) / A - (y - w) / (A + B) + (y - x) / B), B * ((y - x) / B - (z - x) / (B + C) + (z - y) / C)], X = pace(a.x, b.x, c.x, d.x), Z = pace(a.z, b.z, c.z, d.z)
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, at = (x: number, y: number, [u, v]: [number, number]) => snap64((2 * t3 - 3 * t2 + 1) * x + (t3 - 2 * t2 + t) * u + (3 * t2 - 2 * t3) * y + (t3 - t2) * v); out.push({ x: at(b.x, c.x, X), z: at(b.z, c.z, Z) }) }
  }
  out.push(p[p.length - 1]); return out
}
const resample = (p: XZ[], gap: number) => { const [a, b] = p, n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / gap)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n })) }

