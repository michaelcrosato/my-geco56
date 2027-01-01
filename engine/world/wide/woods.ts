// What grows on a land of kilometres. Every square of 128 metres has plants of its own, which follow from the seed and from the land as it was made, never from who comes by or when: so a wood is the same on every
// machine, whichever of its trees anybody has seen. Trees are drawn as far as they can be told apart, small things only near by, and trunks and rocks are solid where somebody moves. What a game clears stays clear.
import { Matrix4, Quaternion, Vector3 } from 'three'
import { Rng, clamp, noise2, smooth } from '../../core/math'
import type { CrowdItem } from '../crowd'
import { ENDS } from '../far'
import type { Land } from '../land'
import type { PlantRule, Plants, Taken } from '../plants'
import type { Species } from '../species'
import type { Wide } from '../wide'
import { DRAWN } from './relief'
import { CELLS, PAD, SIDE as ROW } from './tile'

/** Metres of a square, of the cells in which its trunks become solid, and of those by which neighbours are found. */
const SIDE = 128, CELL = 32, NEAR = 8
/** So many squares are kept in mind; so far beside whoever moves trunks are solid; so high above the ground nobody meets them; so many steps later they are not any more. */
const MOST = 700, REACH = 12, HIGH = 36, REST = 300
/** So many metres beyond the border it still grows: whoever flies gets as far (world/rim.ts). */ const BEYOND = 1600
/** For each quality: metres up to which trees are drawn, and small things. */
const VIEW: Record<string, [number, number]> = { low: [520, 180], medium: [900, 260], high: [1250, 340], ultra: [1500, 380] }
/** What grows no higher than this above the water belongs to the shore. */ const LOW = 20
/** Up in the mountains other trees grow, and then none. */
const ALPINE = ['pine', 'pine_tall', 'pine', 'pine_small'], HARDY = new Set(['meadow', 'forest', 'autumn', 'cherry', 'farmland'])
/** One plant as it grew: no thing of the scene, only what somebody needs to know to draw it or to run against it. */
interface Wild extends Taken { name: string; sp: Species; v: number; scale: number; w: number; yaw: number; tint: [number, number, number]; float?: boolean; /** How high it stands in the picture: from afar on coarser land than it does for the rules (foot). */ y: number }
interface Square { i: number; j: number; /** Trees, and all the rest once somebody wanted it. */ trees: Wild[]; small?: Wild[]; /** From which level of the land they have their height while they are drawn; -1: they are not. */ level: number; fine: boolean; used: number }

export class Woods {
  private squares = new Map<number, Square>(); private solids = new Map<number, { all: Wild[]; used: number }>(); private shown = new Set<Square>(); private tick = 0; private readonly n: number; /** So many times as high as in a small land its hills are: relief.ts. */ private readonly tall: number
  private readonly big: [PlantRule, number][] = []; private readonly low: [PlantRule, number][] = []; private lines = new Map<number, [number, number, number, number, number][]>(); private bare = new Map<number, [number, number, number][]>(); private cuts: ((t: Taken) => boolean)[] = []
  private key = ''; private queue: [[number, number], number, boolean][] = []; /** Level of the land from which on it shows woods as a colour. */ from = 3; /** Over so long a way trees go down into that colour, which comes up under them meanwhile. */ readonly far = ENDS
  constructor(readonly plants: Plants, readonly land: Land, readonly t: Wide, rules: PlantRule[], readonly seed: number, private biome: string) {
    this.n = t.reach * 2 / SIDE; this.tall = Math.round((t.half / DRAWN) ** 0.75 * 16) / 16; plants.crowd.horizon = this.far; this.fit()
    rules.forEach((r, n) => { if (r.per <= 0) return; const tree = !r.by && !r.float && [r.what].flat().every((w) => { const sp = plants.look(w); return !!sp && !sp.skin && !!sp.solid && !sp.hull && (sp.room ?? 0) > 0.75 }); (tree ? this.big : this.low).push([r, n]) })
    for (const { pts, width } of land.trails) this.line(pts, () => width / 2); for (const r of land.rivers) this.line(r, (k) => r[k].w / 2 + 0.6); for (const s of plants.taken) if (s.site) this.bald(s.x, s.z, s.r)
  }
  /** Has trees end where the quality of now wants it. It may be another one in the middle of play: see wooded() in world.ts. */
  fit() { const [view] = VIEW[this.plants.g.render.quality.name]; this.far.value.x = view * 0.62; this.far.value.y = view; this.from = Math.max(3, Math.floor(Math.log2(view * 0.82 / (this.t.sheets.sides * CELLS)) + 1)) }
  private line(p: { x: number; z: number }[], half: (k: number) => number) { for (let k = 0; k + 1 < p.length; k++) { const a = p[k], b = p[k + 1], h = half(k), far = h + 6; for (let i = Math.floor((Math.min(a.x, b.x) - far) / CELL); i <= Math.floor((Math.max(a.x, b.x) + far) / CELL); i++) for (let j = Math.floor((Math.min(a.z, b.z) - far) / CELL); j <= Math.floor((Math.max(a.z, b.z) + far) / CELL); j++) put(this.lines, cell(i, j), [a.x, a.z, b.x, b.z, h]) } }
  /** Where woods are a colour of the ground a clearing has to be seen as well, or a pilot who comes in would look at an airstrip full of trees. */
  private bald(x: number, z: number, r: number) { if (r < 8) return; this.t.stamp([x - r, z - r, x + r, z + r], (p) => { if (p.step >= 1 << this.from) p.each(x - r, z - r, x + r, z + r, (k, a, b) => { if ((a - x) ** 2 + (b - z) ** 2 < r * r) p.mask[k * 4] = 0 }) }, []) }
  /** A new way: whatever has grown on it goes. */
  way(p: { x: number; z: number }[], half: number) { this.line(p, () => half); let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of p) { a = Math.min(a, q.x); b = Math.min(b, q.z); c = Math.max(c, q.x); d = Math.max(d, q.z) } this.reap([a - half - 6, b - half - 6, c + half + 6, d + half + 6], (w) => !w.float && this.beside(w.x, w.z) < (w.rock ? w.r * 0.8 : 1.2)) }
  /** Metres to the edge of the nearest path or river, if it is close. */
  beside(x: number, z: number) { let d = Infinity; for (const [ax, az, bx, bz, h] of this.lines.get(cell(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)), px = ax + ex * t - x, pz = az + ez * t - z; d = Math.min(d, Math.sqrt(px * px + pz * pz) - h) } return d }
  /** How many more or fewer trees than usual stand in a stretch of the land, 0..1: over kilometres there are deep woods, and open country between them. */
  private deep(x: number, z: number) { return smooth(-0.2, 0.26, noise2(x / 930 + 7.1, z / 930 - 3.7, 71) * 0.72 + noise2(x / 330, z / 330, 72) * 0.28) }
  /** What part of the ground crowns hide there, 0..1: what a wood looks like from kilometres away. */
  cover = (x: number, z: number, y: number, slope: number): number => {
    const { land: { o } } = this, low = o.level ?? -1e9, dry = low < -1e8, high = this.line_(y); if (!high) return 0; const deep = this.deep(x, z); let sum = 0; for (const [r] of this.big) { if (r.only === 'edge' && this.rim(x, z) < -7) continue; const sl = r.slope ?? [0, 0.55], up = r.up ?? [0.5, 1000]; if (slope > sl[1] * 1.15 || !dry && y - low < up[0]) continue; const what = this.plants.look(Array.isArray(r.what) ? r.what[0] : r.what)!, room = (what.room ?? 1) * 1.45; sum += this.likes(r, x, z) * this.climbs(r, x, z, y) * (0.22 + (this.peak(r) - 0.22) * deep) * r.per * 3.1416 * room * room / 1e4 } return (1 - Math.exp(-sum)) * high
  }
  /** Metres beyond the border, as woods see it that begin there: in bays and tongues, for from the air a straight line would be all that one sees. */
  private rim(x: number, z: number) { return this.land.out(x, z) + noise2(x / 260, z / 260, 74) * 150 + noise2(x / 74, z / 74, 75) * 40 }
  /** Up to the tree line. */ private line_(y: number) { return HARDY.has(this.biome) || this.biome === 'pinewood' ? 1 - smooth(170, 250, y) : 1 }
  /** The share of a kind that still grows at a height. What a biome says of that was said of the hills of a small land. Those of a large one are higher, and up there a wood thins out, in tongues: ending on a line it would show the height as a map does. */
  private climbs(r: PlantRule, x: number, z: number, y: number) { const up = r.up?.[1] ?? 1000, low = this.land.o.level ?? 0, k = (y - low) / (up < LOW ? up : up * this.tall); return up < LOW ? +(k <= 1) : k < 0.45 ? 1 : 1 - smooth(0.7, 1.15, k + noise2(x / 240, z / 240, 76) * 0.25) }
  private peak(r: PlantRule) { return r.per > 100 ? 1.5 : 2.6 }
  private much(r: PlantRule, x: number, z: number) { const most = this.peak(r); return 0.22 + (most - 0.22) * this.deep(x, z) }
  private likes(r: PlantRule, x: number, z: number) { if (!r.clump) return 1; const set = r.set ?? 3, v = noise2(x / r.clump[0] + set * 7.7, z / r.clump[0] - set * 3.1, set) * 0.75 + noise2(x / r.clump[0] * 2.7, z / r.clump[0] * 2.7, set + 1) * 0.25; return smooth(r.clump[1] * 1.5 - 0.7, r.clump[1] * 1.5 - 0.4, v) }

  // ---- growing ----
  private square(i: number, j: number, all: boolean): Square { const k = cell(i, j); let s = this.squares.get(k); if (!s) { s = { i, j, trees: this.grow(i, j, this.big), level: -1, fine: false, used: 0 }; this.squares.set(k, s); if (this.squares.size > MOST) this.sweep() } if (all && !s.small) s.small = this.grow(i, j, this.low, s.trees); s.used = ++this.tick; return s }
  private sweep() { const old = [...this.squares.entries()].filter(([, s]) => s.level < 0).sort((a, b) => a[1].used - b[1].used); for (const [k] of old.slice(0, MOST >> 2)) this.squares.delete(k) }
  /** Everything of some rules in a square, in order: later ones find room between earlier ones. */
  private grow(i: number, j: number, rules: [PlantRule, number][], there: Wild[] = []): Wild[] {
    const { land, plants, t: { reach, half } } = this, plan = land.plan!, x0 = i * SIDE - reach, z0 = j * SIDE - reach, low = land.o.level ?? -1e9, dry = low < -1e8, out: Wild[] = [], grid = new Map<number, Wild[]>(), hardy = HARDY.has(this.biome), at = (v: number) => Math.floor(v / NEAR); if (Math.max(Math.abs(x0 + SIDE / 2), Math.abs(z0 + SIDE / 2)) > half + BEYOND) return out
    const free = (x: number, z: number, r: number) => { for (let a = at(x - r - 7); a <= at(x + r + 7); a++) for (let b = at(z - r - 7); b <= at(z + r + 7); b++) for (const q of grid.get(cell(a, b)) ?? []) { const d = r + q.r, dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz < d * d) return false } return true }; for (const w of there) put(grid, cell(at(w.x), at(w.z)), w)
    for (const [r, n] of rules) {
      const rng = new Rng(`wild/${this.seed}/${i}/${j}/${n}`), names = [r.what].flat(), sl = r.slope ?? [0, 0.55], up = r.up ?? [0.5, 1000], sc = r.scale ?? [0.8, 1.25], beyond = r.beyond ?? 0, tree = rules === this.big, most = tree ? this.peak(r) : 1, tries = Math.floor(r.per * SIDE * SIDE / 1e4 * most * (r.by ? 1.6 : 1) + rng.next()), hosts = r.by ? [...there, ...out].filter((x) => r.by === 'tree' ? x.tree : x.rock) : null, /** Rocks lie where they fell: none sticks to a wall, however narrow that is. */ heavy = this.plants.look(names[0])?.skin === 'stone' && !names.some((n) => /cliff|spire/.test(n)) /* those are part of it */; if (hosts && !hosts.length) continue
      for (let q = 0; q < tries; q++) {
        const luck = rng.next() * most, a = rng.next(), b = rng.next(), size = sc[0] + (sc[1] - sc[0]) * rng.next() * Math.sqrt(rng.next()), pick = rng.next(), turn = rng.next(), wide = rng.next(), c1 = rng.next() - 0.5, c2 = rng.next() - 0.5, which = rng.next(), high = rng.next(); let x: number, z: number
        if (hosts) { const h = hosts[Math.floor(a * hosts.length)], d = h.r * 0.6 + 0.25 + wide * (r.reach ?? 2.2), w = b * 2 - 1, v = Math.sqrt(1 - w * w) * (turn < 0.5 ? -1 : 1); x = h.x + v * d; z = h.z + w * d; if (x < x0 || z < z0 || x >= x0 + SIDE || z >= z0 + SIDE) continue } else { x = x0 + a * SIDE; z = z0 + b * SIDE } x = Math.round(x * 256) / 256; z = Math.round(z * 256) / 256
        let w = this.likes(r, x, z); if (tree) w *= this.much(r, x, z); if (luck > w) continue; const border = land.out(x, z); if (r.only === 'edge' ? this.rim(x, z) < -7 : r.only === 'inside' && this.rim(x, z) > -3) continue; if (border > 0 && luck > w * beyond) continue
        const keep = r.clear ?? 7; if (x * x + z * z < keep * keep) continue
        // The rough plan of the land mostly knows enough: only where it is a near thing the place itself is worked out.
        const about = plan.height(x, z), tilt = plan.slope(x, z); let y = about; if (dry || about - low > up[0] + 9) { if (tilt > sl[1] * 1.7 + 0.2) continue } if (heavy || !(tilt < sl[1] * 0.45 && sl[0] <= 0 && (dry || about - low > up[0] + 9 && (up[1] >= LOW || about - low < up[1] - 9)))) { y = land.wild(x, z); if (!dry && y - low < up[0]) continue; const a = land.wild(x + 3, z) - y, b = land.wild(x, z + 3) - y, s = Math.sqrt(a * a + b * b) / 3; if (s < sl[0] || s > (heavy ? Math.min(sl[1], 1) : sl[1])) continue }
        if (high > this.climbs(r, x, z, y)) continue; let name = names[Math.floor(pick * names.length)]; if (tree) { if (high > this.line_(y)) continue; if (hardy && high < smooth(55, 120, y)) name = ALPINE[Math.floor(pick * ALPINE.length)] } const sp = plants.look(name)!, room = (sp.room ?? 0.4) * size
        if (this.beside(x, z) < Math.max(r.path ?? 1.2, sp.skin === 'stone' ? room * 0.8 : 0) * (r.float ? 0 : 1) || !free(x, z, room * 0.9)) continue; const k = sp.vary ?? 0, scale = Math.round(size * 256) / 256
        const o: Wild = { x, z, r: room, y: 0, name, sp, v: plants.plain ? 0 : Math.floor(which * (sp.variants ?? 1)), scale, w: scale * (1 + (wide - 0.5) * 0.12), yaw: Math.round(turn * 6283) / 1000, tint: [1 + (c1 * 2 + c2 * 0.8) * k, 1 + c1 * 1.6 * k, 1 + (c1 - c2 * 1.2) * k], tree: !!sp.solid && !sp.hull && sp.skin === undefined, rock: sp.skin === 'stone', wild: true, float: r.float, afloat: r.float }
        out.push(o); put(grid, cell(at(x), at(z)), o)
      }
    }
    // What stands on a site, or where somebody has cleared the ground since, is not there. All of them have grown before that: so what is left is the same, whenever this square was first seen.
    return out.filter((w) => !this.cleared(w))
  }
  private cleared(w: Wild) { for (const [x, z, r] of this.bare.get(cell(Math.floor(w.x / CELL), Math.floor(w.z / CELL))) ?? []) if ((w.x - x) ** 2 + (w.z - z) ** 2 < (r + w.r * 0.6) ** 2) return true; return this.cuts.some((f) => f(w)) || !this.plants.apart(w.x, w.z, w.r) }

  // ---- what the game does ----
  /** Nothing wild stands in a circle from now on. */
  clear(x: number, z: number, r: number) { this.bald(x, z, r); const far = r + 5; for (let i = Math.floor((x - far) / CELL); i <= Math.floor((x + far) / CELL); i++) for (let j = Math.floor((z - far) / CELL); j <= Math.floor((z + far) / CELL); j++) put(this.bare, cell(i, j), [x, z, r]); this.reap([x - far, z - far, x + far, z + far], (w) => (w.x - x) ** 2 + (w.z - z) ** 2 < (r + w.r * 0.6) ** 2) }
  /** Nor whatever a test picks: it must say the same of the same plant for good. */
  cut(test: (t: Taken) => boolean) { this.cuts.push(test); this.reap(null, test) }
  private reap(box: [number, number, number, number] | null, test: (w: Wild) => boolean) { for (const s of this.squares.values()) { const x = s.i * SIDE - this.t.reach, z = s.j * SIDE - this.t.reach; if (box && (box[0] > x + SIDE || box[2] < x || box[1] > z + SIDE || box[3] < z)) continue; for (const k of ['trees', 'small'] as const) { const l = s[k]; if (l?.some(test)) s[k] = l.filter((w) => { if (!test(w)) return true; w.gone = true; this.hide(w); if (w.body) { this.plants.g.physics.leave(w.body); w.body = undefined } return false }) } } }
  /** Does nothing wild stand in a circle? small: small plants count as well. */
  free(x: number, z: number, r: number, small: boolean): boolean { const { reach } = this.t, a = (v: number) => clamp(Math.floor((v + reach) / SIDE), 0, this.n - 1); for (let j = a(z - r - 7); j <= a(z + r + 7); j++) for (let i = a(x - r - 7); i <= a(x + r + 7); i++) { const s = this.square(i, j, true); for (const l of [s.trees, s.small!]) for (const w of l) if ((small || w.tree || w.r >= 1.3) && (w.x - x) ** 2 + (w.z - z) ** 2 < (r + w.r) ** 2) return false } return true }
  /** Brings what is drawn or solid in a circle back onto the ground after that has changed. */
  settle(x: number, z: number, r: number) { for (const s of this.shown) { const X = s.i * SIDE - this.t.reach, Z = s.j * SIDE - this.t.reach; if (x + r < X || x - r > X + SIDE || z + r < Z || z - r > Z + SIDE) continue; for (const l of [s.trees, s.fine ? s.small ?? [] : []]) for (const w of l) if (w.item && (w.x - x) ** 2 + (w.z - z) ** 2 < r * r) this.lift(w, 0) } for (const [k, c] of this.solids) if (c.all.some((w) => (w.x - x) ** 2 + (w.z - z) ** 2 < r * r)) this.soften(k, c.all) }

  private crowns = new Map<string, { base: number; y: number; h: number; r: number }>()
  /** The crown of a tree, drawn or not: where it begins, its middle, half its height and its width, at scale 1. */
  crown(w: Taken) { const { name, v, sp, tree } = w as Wild; if (!tree || !sp) return; const key = `${name}/${v}`; let c = this.crowns.get(key); if (!c) { const { geo } = this.plants.kind(sp, v, name).lods.at(-1)![0]; geo.computeBoundingBox(); const { min, max } = geo.boundingBox!; this.crowns.set(key, c = { base: max.y * 0.3, y: max.y * 0.62, h: max.y * 0.38, r: (max.x - min.x + max.z - min.z) / 4 }) } return { c, s: (w as Wild).scale } }

  // ---- solid ----
  /** @internal Trunks and rocks around whoever moves here. */
  hold(x: number, y: number, z: number, vx: number, vz: number) {
    if (y > this.t.height(x, z) + HIGH) return; const { reach } = this.t, now = this.plants.g.clock.tick, a = (v: number) => Math.floor((v + reach) / CELL); for (let j = a(z - REACH + Math.min(0, vz * 0.25)); j <= a(z + REACH + Math.max(0, vz * 0.25)); j++) for (let i = a(x - REACH + Math.min(0, vx * 0.25)); i <= a(x + REACH + Math.max(0, vx * 0.25)); i++) {
      if (i < 0 || j < 0 || i >= this.n * 4 || j >= this.n * 4) continue; const k = cell(i, j), had = this.solids.get(k); if (had) { had.used = now; continue }
      const s = this.square(i >> 2, j >> 2, true), X = i * CELL - reach, Z = j * CELL - reach, all = [...s.trees, ...s.small!].filter((w) => w.x >= X && w.x < X + CELL && w.z >= Z && w.z < Z + CELL && (w.sp.solid || w.sp.hull)); for (const w of all) { w.foot = this.pose(w, 0); w.body = this.plants.firm(w.sp, w.name, w.v, w.scale, w.w, w.foot); w.stem = w.pole = undefined /* the land may be another by now */ } this.solids.set(k, { all, used: now })
    }
  }
  /** @internal The first tree here that is solid, has a trunk to climb, and suits. */
  near(x: number, z: number, ok: (w: Taken) => boolean): Taken | undefined {
    const a = (v: number) => Math.floor((v + this.t.reach) / CELL); for (let j = a(z - 4); j <= a(z + 4); j++) for (let i = a(x - 4); i <= a(x + 4); i++) for (const w of this.solids.get(cell(i, j))?.all ?? []) if (w.sp.stem && Math.abs(w.x - x) < 4 && Math.abs(w.z - z) < 4) { w.stem ??= { of: w.sp.stem(w.v), yaw: w.yaw, wide: w.w, high: w.scale, y: w.foot! }; if (ok(w)) return w }
  }
  /** @internal All that is solid within a rectangle, for whoever looks for a way through. */
  trunks(x0: number, z0: number, x1: number, z1: number, fn: (x: number, y: number, z: number, r: number, h: number) => void) {
    const { reach } = this.t, a = (v: number) => clamp(Math.floor((v + reach) / SIDE), 0, this.n - 1); for (let j = a(z0 - 4); j <= a(z1 + 4); j++) for (let i = a(x0 - 4); i <= a(x1 + 4); i++) { const s = this.square(i, j, true); for (const l of [s.trees, s.small!]) for (const w of l) {
      if (!w.sp.solid && !w.sp.hull || w.x < x0 - 4 || w.x > x1 + 4 || w.z < z0 - 4 || w.z > z1 + 4) continue; const [r, h] = this.plants.girth(w.sp, w.name, w.v), q = r * w.w; if (w.x + q >= x0 && w.x - q <= x1 && w.z + q >= z0 && w.z - q <= z1) fn(w.x, this.t.height(w.x, w.z) - (w.sp.hull ? (w.sp.sink ?? 0) * w.scale : 0.2), w.z, q, h * w.scale)
    } }
  }
  /** @internal */ rest() { const now = this.plants.g.clock.tick; if (now % 60) return; for (const [k, c] of this.solids) if (now - c.used > REST) this.soften(k, c.all) }
  private soften(k: number, all: Wild[]) { for (const w of all) if (w.body) { this.plants.g.physics.leave(w.body); w.body = undefined } this.solids.delete(k) }

  // ---- drawn ----
  /** Where it stands and how it is turned, into _m, _p and _q. Gives the height. level: how fine the land is that it stands on: far off nobody works out more than is seen. */
  private pose(w: Wild, level: number): number {
    const { sp } = w, y = w.float ? (this.land.o.level ?? 0) + 0.035 : level ? this.coarse(w.x, w.z, level) : this.t.height(w.x, w.z); _q.setFromAxisAngle(UP, w.yaw); if (sp.tilt && !level) { const g = this.t.gradient(w.x, w.z); _n.set(-g.x, 1, -g.z).normalize().lerp(UP, 1 - sp.tilt).normalize(); _q.premultiply(_r.setFromUnitVectors(UP, _n)) }
    _m.compose(_p.set(w.x, y - (sp.sink ?? 0) * w.scale, w.z), _q, _s.set(w.w, w.scale, w.w)); this.plants.lay(_p, _q); return w.y = y
  }
  private coarse(x: number, z: number, level: number): number { const { reach } = this.t, s = CELLS << level, i = Math.floor((x + reach) / s), j = Math.floor((z + reach) / s), t = this.t.piece(level, i, j), u = (x - t.x) / t.step, v = (z - t.z) / t.step, a = Math.floor(u), b = Math.floor(v), k = (b + PAD) * ROW + a + PAD, h = t.h, p = u - a, q = v - b; return p + q < 1 ? h[k] + p * (h[k + 1] - h[k]) + q * (h[k + ROW] - h[k]) : h[k + ROW + 1] + (1 - p) * (h[k + ROW] - h[k + ROW + 1]) + (1 - q) * (h[k + 1] - h[k + ROW + 1]) }
  private show(w: Wild, level: number) { this.pose(w, level); const { crowd } = this.plants; w.item = crowd.add(`${w.name}/${w.v}`, () => this.plants.kind(w.sp, w.v, w.name), _m, w.tint) }
  private hide(w: Wild) { if (w.item) { this.plants.crowd.remove(w.item as CrowdItem); w.item = undefined } }
  private lift(w: Wild, level: number) { const was = w.y; this.pose(w, level); if (Math.abs(w.y - was) > 0.004) w.item!.group.stand.set(w.item!.index, _m) }
  /** Squares that are still to be drawn, and the most there have been. */ get left() { return this.queue.length } most = 0
  /** @internal Draws what the eyes can see: the nearest first, for so many milliseconds. */
  frame(eyes: { x: number; y: number; z: number }[], ms: number) {
    const { reach } = this.t, [view, near] = VIEW[this.plants.g.render.quality.name], key = view + eyes.map((e) => `${Math.round(e.x / 24)},${Math.round(e.y / 40)},${Math.round(e.z / 24)}`).join(); if (key !== this.key) {
      this.key = key; const far = (i: number, j: number) => { const x = i * SIDE - reach, z = j * SIDE - reach; let d = Infinity; for (const e of eyes) { const dx = Math.max(x - e.x, e.x - x - SIDE, 0), dz = Math.max(z - e.z, e.z - z - SIDE, 0), dy = Math.max(0, e.y - 420); d = Math.min(d, Math.sqrt(dx * dx + dy * dy + dz * dz)) } return d }
      for (const s of this.shown) { const d = far(s.i, s.j); if (d > view + 60) { for (const w of s.trees) this.hide(w); for (const w of s.small ?? []) this.hide(w); s.level = -1; s.fine = false; this.shown.delete(s) } else if (s.fine && d > near + 40) { for (const w of s.small!) this.hide(w); s.fine = false } }
      const todo = this.queue; todo.length = 0; const done = new Set<number>(); for (const e of eyes) for (let j = Math.max(0, Math.floor((e.z - view + reach) / SIDE)); j <= Math.min(this.n - 1, Math.floor((e.z + view + reach) / SIDE)); j++) for (let i = Math.max(0, Math.floor((e.x - view + reach) / SIDE)); i <= Math.min(this.n - 1, Math.floor((e.x + view + reach) / SIDE)); i++) {
        const k = cell(i, j); if (done.has(k)) continue; done.add(k); const d = far(i, j); if (d > view) continue; const s = this.squares.get(k), level = d < 110 ? 0 : d < 430 ? 2 : 3, fine = d < near; if (!s || s.level < 0 || s.level > level || fine && !s.fine) todo.push([[i, j], d, fine])
      } todo.sort((a, b) => b[1] - a[1]); this.most = Math.max(this.most, todo.length)
    }
    const until = performance.now() + ms, wait: typeof this.queue = []; while (this.queue.length && performance.now() < until) {
      const next = this.queue[this.queue.length - 1], [at, d, fine] = next, [i, j] = at, level = d < 110 ? 0 : d < 430 ? 2 : 3; if (ms < Infinity && !this.there(i, j, level)) { this.queue.pop(); wait.push(next); continue } this.queue.pop(); const s = this.square(i, j, fine); if (s.level < 0) { for (const w of s.trees) this.show(w, level); s.level = level; this.shown.add(s) } else if (level < s.level) { for (const w of s.trees) if (w.item) this.lift(w, level); if (s.fine) for (const w of s.small!) if (w.item) this.lift(w, level); s.level = level } if (fine && !s.fine) { for (const w of s.small!) this.show(w, level); s.fine = true }
    } if (wait.length) this.queue.push(...wait.reverse())
  }
  /** Is the land there on which a square stands? If not a thread is asked for it. */
  private there(i: number, j: number, level: number): boolean { if (!level) { let all = true; for (let c = 0; c < 4; c++) all = this.t.ask(0, i * 2 + (c & 1), j * 2 + (c >> 1)) && all; return all } const k = level - 1; return this.t.ask(level, i >> k, j >> k) }
}
const cell = (i: number, j: number) => (i + 8192) * 16384 + j + 8192
const put = <T>(m: Map<number, T[]>, k: number, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }
const _m = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _p = new Vector3(), _s = new Vector3(), _n = new Vector3(), UP = new Vector3(0, 1, 0)
