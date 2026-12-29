// What stands beside a way: woods, streets, roofs, ruins, the banks of a river, hoops among the stars. It is set down stretch by stretch far ahead, a few things
// with each picture, and taken away again behind. Looks only: nobody can run into it, so no machine has to agree on it.
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { noise2, Rng } from '../../core/math'
import { partsOf, type Part, type Slot } from '../../render/batch'
import type { Maker, Sculpture } from '../../render/sculpt'
import { BIOMES } from '../../world/biomes'
import { Plants, type Taken } from '../../world/plants'
import { SPECIES } from '../../world/species'
import { towers } from '../../world/track/scenery'
import type { Box } from './fit'
import { SHAPES, type Palette } from './models'
import { EDGES, grave, LONE, type Edge } from './places'
import { CHUNK, landHeight, type Hole, type Lay } from './strip'
import type { RunnerModel } from './stretch'
import type { RunnerStyleOptions } from './styles'
import type { Way } from './way'

const _m = new Matrix4(), _n = new Matrix4(), _q = new Quaternion(), _t = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), WALLS = ['#d8c4a0', '#c2694a', '#8fa8bd', '#eadfca', '#a5563f', '#9cc0c4', '#e0a868', '#7f93ad', '#d98d6a', '#f0d9a8']
/** Turned as the way goes there, and tilted as it rises. */
export function along(way: Way, s: number, x: number, y: number, turn: number, scale: number, out = _m, tilts = true): Matrix4 { way.place(s, x, y, _p); _q.setFromAxisAngle(UP, way.yaw(s) + turn); if (tilts) _q.multiply(_t.setFromAxisAngle(SIDE, -Math.atan(way.rise(s)))); return out.compose(_p, _q, _s.set(scale, scale, scale)) }

/** Metres that the pavement of a street lies higher. */ export const PAVED = 0.13
/** Houses as boxes with rows of windows, a fixed number of them, used again and again. */
class Houses {
  readonly mesh: InstancedMesh; private free: number[]
  constructor(g: Game, n: number, neon?: [string, string]) { this.mesh = towers(Array.from({ length: n }, () => ({ x: 0, y: -500, z: 0, yaw: 0, w: 0.01, h: 0.01, d: 0.01, color: '#fff' })), neon); this.mesh.frustumCulled = false; g.scene.add(this.mesh); this.free = Array.from({ length: n }, (_, i) => n - 1 - i) }
  put(x: number, y: number, z: number, yaw: number, w: number, h: number, d: number, color: string): (() => void) | undefined {
    const i = this.free.pop(); if (i === undefined) return; this.set(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(w, h, d))); this.mesh.setColorAt(i, _c.set(color)); this.mesh.instanceColor!.needsUpdate = true; return () => { this.set(i, _m.compose(_p.set(0, -500, 0), _q.identity(), _s.set(0.01, 0.01, 0.01))); this.free.push(i) }
  }
  private set(i: number, m: Matrix4) { this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as { dispose(): void }).dispose(); this.mesh.dispose() }
}
const _c = new Color()
type Job = () => (() => void) | undefined | void

export class Beside {
  private jobs: Job[] = []; private made: { n: number; drops: (() => void)[] }[] = []; private next = 0; private readonly rng: Rng; private plants?: Plants; private readonly houses?: Houses; private readonly models = new Map<string, Sculpture>(); private readonly seed: number
  constructor(readonly g: Game, readonly way: Way, readonly style: RunnerStyleOptions, readonly o: { half: number; seed: number; lay: Lay; pal: Palette; corners: boolean; /** Where there is no ground, and where a wall stands on one side. */ holes: readonly Hole[]; walls: readonly (Hole & { d: number })[]; /** Somebody looks on from the right: nothing on that side is higher than a knee. */ open?: boolean; /** Size of a model of the game's own, and what it is drawn with. */ box(m: RunnerModel): Box | undefined; drawn(m: RunnerModel): { id: string; parts: () => Part[] } }) {
    this.rng = new Rng(`beside/${o.seed}`); this.seed = o.seed; this.next = -1; const kind = style.beside; if (kind && style.land || kind === 'street' || style.stands?.some((x) => typeof x === 'string' && x in SPECIES)) this.garden(); if (kind === 'street' || kind === 'roofs') { this.houses = new Houses(g, kind === 'roofs' ? 260 : 170); if (kind === 'street') this.houses.mesh.castShadow = false /* or the way would lie in the dark half of the time */ }
  }
  private garden() { const b = BIOMES[this.style.land ?? 'meadow']; return this.plants ??= new Plants(this.g, { height: () => 0, gradient: () => ({ x: 0, z: 0 }) }, null, { crystals: b.crystals, mossy: b.mossy, glow: b.glow }) }
  /** A plant or a stone of g.scatter as something that can stand on the way: what it is drawn with. */
  species(name: string, v: number): Part[] { const P = this.garden(), sp = SPECIES[name], n = v % (sp.variants ?? 1); return [{ lods: [0, 1, 2].map((l) => P.shape(sp, n, l)), material: sp.skin === 'stone' ? P.stone : sp.skin === 'crystal' ? P.crystal : P.flora, local: new Matrix4(), shadow: true }] }
  /** The sides on which something may stand high: left and right, or only the far one. */ private get sides() { return this.o.open ? [-1] : [-1, 1] }
  /** Is there no ground so far along, or within so many metres of it? */
  private gapes(s: number, by = 0) { for (const h of this.o.holes) if (s > h.s0 - by && s < h.s1 + by) return true; return false }
  /** Does a wall stand there on that side, so that nothing else does? */
  private walled(s: number, x: number) { for (const h of this.o.walls) if (h.d * x > 0 && s > h.s0 - 2.5 && s < h.s1 + 2.5) return true; return false }
  /** Stretches of firm ground between two places, none longer than so much. */
  private *firm(from: number, to: number, long: number): Generator<[number, number]> { let s = from; while (s < to - 0.05) { const h = this.o.holes.find((q) => q.s1 > s + 0.01 && q.s0 < to); if (h && h.s0 <= s + 0.01) { s = h.s1; continue } const e = Math.min(to, h ? h.s0 : to), n = Math.ceil((e - s) / long), k = (e - s) / n; for (let i = 0; i < n; i++) yield [s + i * k, s + (i + 1) * k]; s = e } }
  /** Sets down some of what belongs beside the next stretches; ready: so far the way is known; back: so far everything may go. */
  frame(ready: number, back: number, dt = 0, most = 10) {
    while (this.made.length && (this.made[0].n + 2) * CHUNK < back) for (const f of this.made.shift()!.drops) f()
    if (!this.jobs.length && (this.next + 1) * CHUNK < ready - (this.o.corners ? 40 : 0)) this.plan(this.next++)
    for (let i = 0; i < most && this.jobs.length; i++) { const d = this.jobs.shift()!(); if (d) this.made[this.made.length - 1].drops.push(d) } this.plants?.crowd.frame(this.g.render.rigs.map((r) => r.three))
  }
  /** Everything there is to do for the first picture, and the shapes of all that will grow here. */ all(ready: number) {
    if (this.plants) for (const name of new Set(this.style.beside === 'street' ? TREES : this.style.beside === 'ruins' ? ['jungle_tree', 'palm', 'banana'] : BIOMES[this.style.land ?? 'meadow'].plants.flatMap((r) => r.float ? [] : r.what))) { const sp = SPECIES[name]; if (sp) for (let v = 0; v < (this.g.render.quality.name === 'low' ? 1 : sp.variants ?? 1); v++) for (const l of [0, 1, 2]) this.plants.shape(sp, v, l) } while ((this.next + 1) * CHUNK < ready - (this.o.corners ? 40 : 0) || this.jobs.length) this.frame(ready, -100, 0, 500) }
  private plan(n: number) { this.made.push({ n, drops: [] }); const s = n * CHUNK; this.taken.length = 0; if (this.style.stands?.length) this.stands(s, this.style.stands); switch (this.style.beside) { case false: case undefined: break; case 'street': this.street(s); break; case 'roofs': this.roofs(s); break; case 'ruins': this.ruins(s); break; case 'stars': this.stars(s); break; default: this.land(s) } }
  /** Is a place far enough from every other stretch of the way? Where it turns corners it comes near itself. */
  private clear(s: number, x: number, r: number) { if (!this.o.corners) return true; const p = this.way.place(s, x, 0, _a); for (let q = s - 48; q <= s + 60; q += 1.5) { this.way.place(q, 0, 0, _b); if ((_b.x - p.x) ** 2 + (_b.z - p.z) ** 2 < (r + this.o.half + 1) ** 2) return false } return true }

  // ---- one thing ----
  /** A model of ours, drawn the first time it is wanted. */
  private model(name: string, make: (m: Maker) => void, s: number, x: number, y: number, turn = 0, scale = 1, far = 220, tilts = false): () => void { return this.copy(name, make, along(this.way, s, x, y, turn, scale, _m, tilts), far) }
  private copy(name: string, make: (m: Maker) => void, at: Matrix4, far: number): () => void { let q = this.models.get(name); if (!q) this.models.set(name, q = this.g.model(make, { seed: this.models.size + 1 })); const b = this.g.batches, slot: Slot = b.add(`beside:${name}`, () => partsOf(q!.copy()), at, far); return () => b.remove(slot) }
  private grow(name: string, s: number, x: number, y: number, scale: number): (() => void) | undefined { const P = this.plants!, sp = SPECIES[name]; if (!sp) return; this.way.place(s, x, y, _p); const t: Taken = P.put(name, _p.x, _p.z, this.rng, { scale, y: _p.y, solid: false }); return () => P.remove(t) }
  private ground(s: number, x: number) { this.way.place(s, x, 0, _p); return landHeight(this.o.lay, this.o.half, this.seed, x, _p) }

  /** Where something large stands in the stretch that is being laid, so that no tree grows through it. */ private readonly taken: { s: number; x: number; r: number }[] = []; private nth = 0
  private stood(s: number, x: number, by = 0.6) { for (const q of this.taken) if (Math.abs(q.s - s) < q.r + by && Math.abs(q.x - x) < q.r + by) return true; return false }
  /** Models of the game's own, by turns, here and there on both sides, their front towards whoever comes. */
  private stands(s0: number, list: readonly RunnerModel[]) {
    const { rng, o, style } = this, kind = style.beside, wild = kind === 'land' || kind === 'river', high = kind === 'roofs' || kind === 'ruins', near = o.half + (kind === 'river' ? 2.4 : kind === 'street' ? 0.6 : 0.9)
    for (const d of this.sides) { let s = s0 + rng.range(1, 5); while (s < s0 + CHUNK) {
      const what = list[this.nth++ % list.length], grows = typeof what === 'string' && what in SPECIES, b = grows ? undefined : o.box(what), w = b?.w ?? (SPECIES[what as string]?.room ?? 0.5) * 2, long = b?.d ?? w, at = s + long / 2, x = d * (near + w / 2 + (wild ? 7 * rng.next() ** 2 : kind === 'stars' ? rng.range(4, 24) : 0)); s += Math.max(long * 1.5 + 2, 5) * rng.range(0.8, 1.5)
      if (this.gapes(at, long / 2 + 0.3) || Math.abs(x) < o.half + 7 && this.walled(at, x) || !this.clear(at, x, w / 2) || o.open && x > 0) continue; this.taken.push({ s: at, x, r: Math.max(w, long) / 2 }); const turn = rng.range(-0.3, 0.3) - d * 0.35, up = kind === 'stars' ? 2.6 + rng.range(-1, 1) * 9 : kind === 'street' ? PAVED : 0
      // High up there is nothing to stand on beside the way: it gets a pillar of its own.
      if (high) this.jobs.push(() => this.copy('pillar', (m) => { m.paint(o.pal.stone2, 'stone'); m.box(1, 0.3, 1, 0.03).at(0, -0.15, 0); m.paint(o.pal.stone, 'stone'); m.box(0.86, 14, 0.86, 0.03).at(0, -7.2, 0) }, along(this.way, at, x, 0, 0, 1, _m, false).scale(_s.set(w + 0.3, 1, long + 0.3)), 240))
      this.jobs.push(() => { const y = wild ? this.ground(at, x) - 0.03 : up; if (grows) return this.grow(what as string, at, x, y, 1); const { id, parts } = o.drawn(what), slot = this.g.batches.add(id, parts, along(this.way, at, x, y, Math.PI + turn, 1, _m, kind === 'stars').multiply(_n.makeTranslation(-(b?.x ?? 0), 0, -(b?.z ?? 0))), 200); return () => this.g.batches.remove(slot) })
    } }
  }

  // ---- places ----
  /** Whatever grows in this landscape, by the rules by which it grows there: small things near the way, trees a little off it, woods behind. */
  private land(s0: number) {
    const { rng, o } = this, b = BIOMES[this.style.land ?? 'meadow'], near = o.half + 0.7, river = this.style.beside === 'river'
    for (const r of b.plants) {
      if (r.float || (r.up && r.up[0] < 0 && !river)) continue; const list = Array.isArray(r.what) ? r.what : [r.what], sp = SPECIES[list[0]], tree = (sp?.high ?? 1) > 2.6 && !sp?.skin, edge = r.only === 'edge', from = edge ? 30 : tree ? near + 3 : near + (river ? 1.5 : 0.3), to = edge ? 76 : tree ? 46 : 24, n = Math.min(edge ? 20 : 34, r.per * CHUNK * 2 * (to - from) / 1e4 * (edge ? 0.7 : tree ? 0.62 : 0.8)), count = Math.floor(n) + +rng.chance(n % 1)
      for (let i = 0; i < count; i++) {
        const s = s0 + rng.next() * CHUNK, x = (rng.chance(0.5) ? 1 : -1) * (from + (to - from) * Math.pow(rng.next(), edge ? 0.8 : 1.35)); if (Math.abs(x) < 48 && this.gapes(s, 1.2) || Math.abs(x) < o.half + 7 && this.walled(s, x)) continue; if (this.stood(s, x) || this.style.falls && Math.abs(x - this.liftAt) < (tree ? 4.6 : 0.9)) continue; const name = rng.pick(list), scale = r.scale ? rng.range(...r.scale) : rng.range(0.85, 1.2); if (o.open && x > 0 && (x > 15 || (SPECIES[name]?.high ?? 1) * scale > 0.6)) continue; this.way.place(s, x, 0, _p); if (r.clump && noise2(_p.x / r.clump[0] * 2.2, _p.z / r.clump[0] * 2.2, (r.set ?? 0) + 3) * 0.5 + 0.5 < r.clump[1] * 0.9) continue
        // A crown does not reach over the way.
        const room = tree ? (SPECIES[name]?.room ?? 1) * scale * 1.5 + 1 : 0, at = Math.sign(x) * Math.max(Math.abs(x), o.half + room); this.jobs.push(() => { const y = this.ground(s, at); if (y < -2.5 && !river) return; return this.grow(name, s, at, y, scale) })
      }
    }
    if (!river) { this.edge(s0, this.style.edge ?? 'wood'); if (this.style.graves) this.graves(s0); if (this.style.falls) this.lift(s0) }
  }
  /** A fence, a wall, a row of lights: somebody has been here before. Poles and lights line the whole way, the others come and go. */
  private edge(s0: number, kind: Edge) {
    const { rng, o } = this, lone = LONE[kind], put = (s: number, x: number) => { if (!this.gapes(s + (lone ? 0 : 1.2), lone ? 0.3 : 1.6) && !this.walled(s + 1.2, x)) this.jobs.push(() => this.model(`edge/${kind}`, (m) => EDGES[kind](m, o.pal), s, x, this.ground(s, x), 0, 1, lone ? 150 : 90, true)) }
    if (lone) { for (let i = Math.ceil(s0 / lone); i * lone < s0 + CHUNK; i++) for (const d of o.open && kind !== 'lights' ? [-1] : [-1, 1]) put(i * lone, d * (o.half + 0.5)); return } const long = kind === 'iron' || kind === 'wall'; if (!rng.chance(long ? 0.8 : 0.55)) return
    const x = (o.open ? -1 : rng.pick([-1, 1])) * (o.half + 1.1), s = s0 + rng.range(2, long ? 6 : 20), n = long ? rng.int(6, 10) : rng.int(3, 6); for (let i = 0; i < n; i++) put(s + i * 2.4, x)
  }
  /** A chair lift that goes up where one comes down: a mast every 44 m, and between them two cables with seats. */
  private lift(s0: number) {
    const { o } = this, x = this.liftAt, high = 9.2; for (let i = Math.ceil(s0 / MAST); i * MAST < s0 + CHUNK; i++) {
      const s = i * MAST, top = (q: number, out: Vector3) => { this.way.place(q, x, 0, out); out.y += landHeight(o.lay, o.half, this.seed, x, out) + high; return out }; this.jobs.push(() => this.model('mast', (m) => mast(m, high, o.pal), s, x, this.ground(s, x), 0, 1, 260)); if (i < 1) continue
      this.jobs.push(() => { const a = top(s - MAST, _a), b = top(s, _b), long = a.distanceTo(b); _q.setFromUnitVectors(FRONT, _p.copy(b).sub(a).normalize()); return this.copy('cable', (m) => { m.paint('#30343a', 'metal'); m.both(() => m.tube(Array.from({ length: 13 }, (_, k) => [1.5, -hang(k / 12), k / 12] as [number, number, number]), 0.025, 4)) }, _m.compose(a, _q, _s.set(1, 1, long)), 220) })
      for (const [d, t] of [[-1, 0.2], [1, 0.42], [-1, 0.64], [1, 0.86]] as const) this.jobs.push(() => { const a = top(s - MAST, _a), b = top(s, _b), yaw = Math.atan2(b.x - a.x, b.z - a.z); _p.copy(a).lerp(b, t); _p.x += Math.cos(yaw) * 1.5 * d; _p.z -= Math.sin(yaw) * 1.5 * d; _p.y -= hang(t); return this.copy('seat', (m) => seat(m, o.pal), _m.compose(_p, _q.setFromAxisAngle(UP, yaw + (d < 0 ? Math.PI : 0)), _s.set(1, 1, 1)), 160) })
    }
  }
  private get liftAt() { return (this.o.open ? -1 : 1) * (this.o.half + 9) }
  /** Rows of graves on both sides, the names towards whoever comes, and here and there a house for a whole family. */
  private graves(s0: number) {
    const { rng, o } = this, at = (s: number, x: number, name: string, make: (m: Maker) => void, turn = 0) => { if (!this.gapes(s, 1.5) && !this.walled(s, x)) this.jobs.push(() => this.model(name, make, s, x, this.ground(s, x) - 0.05, turn, 1, 130)) }
    for (const d of this.sides) {
      if (rng.chance(0.5)) { const s = s0 + rng.range(4, 24), x = d * (o.half + rng.range(7, 11)); this.taken.push({ s: s + 1.6, x, r: 2.6 }); at(s, x, 'crypt', (m) => SHAPES.crypt(m, { w: 2.5, h: 3, l: 3.4, y: 0, n: 1, pal: o.pal, rng: m.rng }), d * 0.25) }
      if (rng.chance(0.45)) { const s = s0 + rng.range(2, 28), x = d * (o.half + rng.range(3, 6)), k = rng.int(0, 1); if (!this.stood(s, x)) { this.taken.push({ s, x, r: 0.9 }); at(s, x, `tomb${k}`, (m) => { if (k) m.rng.next(); SHAPES.tomb(m, { w: 1.9, h: 2.7, l: 1, y: 0, n: 1, pal: o.pal, rng: m.rng }) }) } }
      for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) { const s = s0 + (i + 0.5 + rng.range(-0.12, 0.12)) * CHUNK / 14, x = d * (o.half + 2.1 + row * 2.5 + rng.range(-0.15, 0.15)), k = rng.int(0, 4); if (rng.chance(0.34) || this.stood(s, x, 0.4)) continue; at(s, x, `grave${k}`, grave(k, o.pal)) }
    }
  }
  private street(s0: number) {
    const { rng, o } = this, H = this.houses!, front = o.half + 3.6
    for (const d of this.sides) {
      // Fronts without a gap between them, and towers behind.
      let s = s0; while (s < s0 + CHUNK - 0.1) { const left = s0 + CHUNK - s, w = left < 17 ? left : rng.range(8.5, 14), h = rng.range(8, 19) * (rng.chance(0.14) ? 1.5 : 1), at = s + w / 2, c = rng.pick(WALLS), depth = rng.range(9, 13), kind = rng.int(0, 5); s += w; if (!this.clear(at, d * (front + depth / 2), depth * 0.6)) continue
        this.jobs.push(() => { const p = this.way.place(at, d * (front + depth / 2), 0, _a); return H.put(p.x, p.y - 1.2, p.z, this.way.yaw(at) + d * Math.PI / 2, w + 0.05, h + 1.2, depth, c) })
        if (w > 6) this.jobs.push(() => this.model(`front${kind}`, (m) => shopfront(m, kind, o.pal), at, d * (front - 0.02), PAVED, d * Math.PI / 2, 1, 130)) }
      for (let i = 0; i < 2; i++) { const at = s0 + rng.range(0, CHUNK), x = d * (front + rng.range(22, 60)), w = rng.range(13, 22); if (this.clear(at, x, w * 0.7)) { const h = rng.range(24, 62), c = rng.pick(WALLS); this.jobs.push(() => { const p = this.way.place(at, x, 0, _a); return H.put(p.x, p.y - 2, p.z, this.way.yaw(at), w, h, w, c) }) } }
      const kerb = o.half + 0.75; for (let q = s0 + (d > 0 ? 3 : 11); q < s0 + CHUNK; q += 16) { const free = (at: number) => !this.walled(at, d) && !this.gapes(at, 0.4) && !this.stood(at, d * (kerb + 0.6), 0.9); if (free(q)) this.jobs.push(() => this.model('lamp', lamp, q, d * kerb, PAVED, d * Math.PI / 2, 1, 200)); const at = q + 8; if (free(at) && this.clear(at, d * (kerb + 0.5), 0.5)) this.jobs.push(() => this.grow(TREES[n4++ % 4], at, d * (kerb + 1.5), PAVED, 0.52)); for (const k of [3, 5.4, 11.2]) if (rng.chance(0.55)) { const w = rng.int(0, 4), x = d * (kerb + rng.range(0.1, 0.9)); if (free(q + k)) this.jobs.push(() => this.model(`piece${w}`, (m) => pavement(m, w, o.pal), q + k, x, PAVED, d * Math.PI / 2, 1, 80)) } }
    }
    if (rng.chance(0.5) && !o.open) { const at = s0 + rng.range(4, 28); this.jobs.push(() => this.model('garland', garland(front, o.pal), at, 0, 7.2, 0, 1, 170)) }
  }
  private roofs(s0: number) {
    const { rng, o } = this, H = this.houses!
    // The houses whose roofs one runs over: a row of boxes under the way, and all around others, lower and higher.
    for (const [a, b] of this.firm(s0, s0 + CHUNK, 8)) this.jobs.push(() => { const s = (a + b) / 2, p = this.way.place(s, 0, 0, _a); return H.put(p.x, p.y - 45.12, p.z, this.way.yaw(s), o.half * 2 + 2.6, 45, b - a + 0.12, WALLS[Math.floor(noise2(Math.floor(s / 40) * 7.3, 1.7, 5) * 5 + 5) % WALLS.length]) })
    for (const d of this.sides) for (const [a, b, n, lo, hi] of [[11, 17, 2, -17, 1], [26, 50, 3, -20, 9], [60, 120, 3, -14, 30]] as const) for (let i = 0; i < n; i++) {
      const at = s0 + (i + rng.next()) / n * CHUNK, w = rng.range(10, 17), x = d * (o.half + rng.range(a, b)), top = rng.range(lo, hi), c = rng.pick(WALLS); if (!this.clear(at, x, w * 0.75)) continue; this.jobs.push(() => { const p = this.way.place(at, x, 0, _a); return H.put(p.x, p.y - 46, p.z, this.way.yaw(at) + (a > 50 ? rng.range(-0.4, 0.4) : 0), w, 46 + top, rng.range(9, 15), c) })
      if (a < 50 && rng.chance(0.7)) { const k = rng.int(0, 3); this.jobs.push(() => this.model(`roof${k}`, (m) => onRoof(m, k, o.pal), at, x, top, rng.range(0, 6), rng.range(0.9, 1.4), 160)) }
    }
    for (const d of this.sides) if (rng.chance(0.6)) { const k = rng.int(0, 3), at = s0 + rng.range(2, 30), x = d * (o.half + 0.75); if (!this.walled(at, x) && !this.gapes(at, 1) && !this.stood(at, x)) this.jobs.push(() => this.model(`rim${k}`, (m) => rim(m, k, o.pal), at, x, 0, d * Math.PI / 2, 1, 90)) }
    if (rng.chance(0.4) && !o.open) { const at = s0 + rng.range(4, 28); if (!this.gapes(at)) this.jobs.push(() => this.model('garland', (m) => { garland(o.half + 1.1, o.pal)(m); m.paint(o.pal.metal, 'metal'); m.both(() => { m.cylinder(0.05, 7, { sides: 8 }).at(o.half + 1.1, -2, 0); m.box(0.3, 0.08, 0.3, 0.02).at(o.half + 1.1, -5.5, 0) }) }, at, 0, 5.5, 0, 1, 150)) }
  }
  private ruins(s0: number) {
    const { rng, o, sides } = this, edge = o.half + 0.55
    for (let s = s0 + 1; s < s0 + CHUNK; s += 2) for (const d of sides) { if (!this.clear(s, d * (edge + 0.2), -o.half + 0.6) || rng.chance(0.28) || this.gapes(s, 0.9) || this.walled(s, d) || this.stood(s, d * (edge + 0.5), 0.8)) continue; const k = rng.int(0, 3); this.jobs.push(() => this.model(`parapet${k}`, (m) => { m.paint(k % 2 ? o.pal.stone : o.pal.stone2, 'stone'); m.box(0.5, 0.5 + k * 0.12, 1.92, 0.06).noise(0.03, 2).at(0, 0.2 + k * 0.06, 0); m.paint(o.pal.top); m.box(0.44, 0.08, 1.1, 0.03).noise(0.04, 3).at(0, 0.46 + k * 0.12, (k - 1.5) * 0.3) }, s, d * edge, 0, 0, 1, 110)) }
    // What carries the way: thick walls with an arch in them, down into the mist.
    for (const [a, b] of this.firm(s0, s0 + CHUNK, 4)) { const l = Math.max(1, Math.round(b - a)); this.jobs.push(() => { const s = (a + b) / 2, q = along(this.way, s, 0, -0.06, 0, 1, _m).scale(_s.set(1, 1, (b - a + 0.05) / l)); return this.copy(`pier${l}`, (m) => { const w = o.half * 2 + 1.5; for (let y = 0; y < 5; y++) { m.paint(y % 2 ? o.pal.stone : o.pal.stone2, 'stone'); m.box(w - y * 0.1, 0.96, l, 0.05).noise(0.03, 1.2).at(0, -0.48 - y * 0.96, 0) } m.paint(o.pal.stone, 'stone'); m.both(() => m.box(1.9, 11, l, 0.08).noise(0.05, 0.8).at(w / 2 - 1.3, -10, 0)); m.paint(o.pal.top); m.both(() => { m.box(0.1, 0.5, l * 0.6, 0.03).noise(0.05, 3).at(w / 2 - 0.02, -0.5, 0) }) }, q, 260) }) }
    for (let i = 0; i < 3; i++) { const d = rng.pick(sides), at = s0 + (i + rng.next()) / 3 * CHUNK, k = rng.int(0, 4), x = d * (edge + 0.9); if (this.clear(at, x, 0.7) && !this.walled(at, x) && !this.stood(at, x)) this.jobs.push(() => this.model(`column${k}`, (m) => column(m, k, o.pal), at, x, 0, d * Math.PI / 2, 1, 190)) }
    // The tops of tall trees out of the mist below, and towers of the same people further off.
    for (let i = 0; i < 13; i++) { const d = rng.pick(sides), at = s0 + rng.next() * CHUNK, x = d * (o.half + rng.range(6.5, 42)); if (!this.clear(at, x, 3.4)) continue; const name = rng.pick(['jungle_tree', 'palm', 'palm', 'jungle_tree', 'banana']), y = -rng.range(9, 13); this.jobs.push(() => this.grow(name, at, x, y, rng.range(1, 1.5))) }
    if (rng.chance(0.42)) { const d = rng.pick(sides), at = s0 + rng.next() * CHUNK, x = d * rng.range(38, 80), k = rng.int(0, 2); if (this.clear(at, x, 14)) this.jobs.push(() => this.model(`shrine${k}`, (m) => shrine(m, k, o.pal), at, x, -13, rng.range(0, 6), rng.range(0.9, 1.5), 400)) }
  }
  private stars(s0: number) {
    const { rng, o } = this; for (let s = s0; s < s0 + CHUNK; s += 16) this.jobs.push(() => this.model('hoop', (m) => {
      const r = o.half + 3.4; if (o.open) { for (const [k, w, c, as] of [[r, 0.2, o.pal.metal, 'hull'], [r - 0.24, 0.05, o.pal.accent, 'neon']] as const) { m.paint(c, as); m.tube(Array.from({ length: 17 }, (_, i) => { const a = PI * (0.12 + 0.76 * i / 16); return [Math.sin(a) * k, Math.cos(a) * k, 0] as [number, number, number] }), w, 10) } return } // half of it, behind him
      m.paint(o.pal.metal, 'hull'); m.ring(r, 0.2).turn(Math.PI / 2, 0, 0); m.paint(o.pal.accent, 'neon'); m.ring(r - 0.24, 0.05).turn(Math.PI / 2, 0, 0); m.paint(o.pal.stone, 'hull'); m.around(8, r, () => m.box(0.9, 0.5, 0.7, 0.1)).turn(Math.PI / 2, 0, 0) }, s, 0, 2.6, 0, 1, 260, true))
    for (let i = 0; i < 7; i++) { const a = o.open ? rng.range(1.8, 4.5) : rng.range(0, 6.28), r = o.half + rng.range(9, 44), k = rng.int(0, 3), at = s0 + rng.next() * CHUNK; this.jobs.push(() => this.model(`rock${k}`, (m) => { m.paint(o.pal.stone2, 'stone'); m.rock(3, 2.4, 2.8, 3); m.paint(o.pal.stone, 'stone'); m.rock(1.4, 1.2, 1.4).at(0.9, 0.5, 0.4) }, at, Math.cos(a) * r, 2.6 + Math.sin(a) * r * 0.8, rng.range(0, 6), rng.range(0.4, 1.9), 300)) }
  }
  dispose() { for (const c of this.made) for (const f of c.drops) f(); this.houses?.dispose(); if (this.plants) { this.plants.crowd.root.removeFromParent(); this.plants.dispose?.() } }
}
const FRONT = new Vector3(0, 0, 1), /** Metres from mast to mast. */ MAST = 44, /** Metres that a cable hangs lower there, 0 to 1 between two masts. */ hang = (t: number) => 1.5 * (1 - (2 * t - 1) ** 2)
const _a = new Vector3(), _b = new Vector3(), { PI } = Math; let n4 = 0
/** Along a street. */ const TREES = ['birch', 'cherry_tree', 'birch', 'maple']

// ---- small models: x is to the left and right of whoever looks at them, z towards him ----
const lamp = (m: Maker) => { m.paint('#39424d', 'metal'); m.cylinder(0.13, 0.5, { sides: 10 }).at(0, 0.25, 0); m.cylinder(0.055, 5.2, { sides: 8 }).at(0, 2.8, 0); m.pipe([[0, 5.3, 0], [0, 5.75, 0], [0, 5.75, 1.5]], 0.045, 0.4); m.box(0.24, 0.1, 0.62, 0.04).at(0, 5.72, 1.6); m.paint('#ffe9b8', 'lamp'); m.box(0.18, 0.04, 0.5, 0.01).at(0, 5.66, 1.6) }
const shopfront = (m: Maker, k: number, p: Palette) => {
  const C = [p.main, '#2f6f8f', '#e9b44c', '#4f8a5b', '#a5466f', '#efe6d2'][k]; m.paint(C, 'cloth'); const n = 9; m.row(n, 0.72, (i) => { m.paint(i % 2 ? '#f6f0e2' : C, 'cloth'); m.box(0.73, 0.05, 1.3, 0.01).turn(0.42, 0, 0) }).at(0, 2.95, 0.62); m.row(n, 0.72, (i) => { m.paint(i % 2 ? '#f6f0e2' : C, 'cloth'); m.box(0.73, 0.26, 0.03, 0.01) }).at(0, 2.58, 1.2)
  m.paint('#3b3f48', 'paint'); m.box(6.7, 0.5, 0.14, 0.03).at(0, 3.62, 0.08); m.paint('#fff1cf', 'lamp'); for (let i = 0; i < 5; i++) m.box(m.rng.range(0.4, 0.9), 0.22, 0.05, 0.02).at(-2.2 + i * 1.1, 3.62, 0.17); if (k % 2) { m.paint(p.metal, 'metal'); m.box(3.4, 0.08, 1.1, 0.02).at(0, 5.6, 0.5); m.row(9, 0.42, () => m.box(0.04, 0.9, 0.04, 0)).at(0, 6.05, 1.02); m.box(3.4, 0.05, 0.05, 0).at(0, 6.5, 1.02); m.paint(p.leaf); for (let i = 0; i < 4; i++) m.blob([[0, 0, 0, 0.2], [0.18, 0.08, 0, 0.15]], 0.1, 10).at(-1.2 + i * 0.8, 5.85, 0.9) }
}
const pavement = (m: Maker, k: number, p: Palette) => {
  if (k === 0) { m.paint(p.wood, 'wood'); for (let i = 0; i < 3; i++) m.box(1.8, 0.05, 0.13, 0.01).at(0, 0.46, -0.16 + i * 0.16); m.box(1.8, 0.13, 0.05, 0.01).at(0, 0.72, -0.24); m.paint(p.metal, 'metal'); m.both(() => m.box(0.08, 0.46, 0.46, 0.02).at(0.74, 0.23, 0)) }
  else if (k === 1) { m.paint(p.main, 'paint'); m.cylinder(0.15, 0.62, { top: 0.13, sides: 12 }).at(0, 0.31, 0); m.ball(0.15, 12).at(0, 0.64, 0); m.both(() => m.cylinder(0.07, 0.14, { sides: 10 }).turn(0, 0, PI / 2).at(0.18, 0.44, 0)) }
  else if (k === 2) { m.paint('#3f5a4c', 'paint'); m.cylinder(0.26, 0.86, { top: 0.3, sides: 14 }).at(0, 0.43, 0); m.paint('#2b2d33', 'metal'); m.cylinder(0.31, 0.08, { sides: 14 }).at(0, 0.88, 0) }
  else if (k === 3) { m.paint(p.stone2, 'stone'); m.box(1.5, 0.46, 0.6, 0.05).at(0, 0.23, 0); m.paint(p.leaf); m.blob([[-0.4, 0.62, 0, 0.3], [0.05, 0.7, 0.05, 0.34], [0.45, 0.6, 0, 0.27]], 0.2, 16); m.paint(p.accent); for (let i = 0; i < 7; i++) m.ball(0.06, 8).at(m.rng.range(-0.6, 0.6), m.rng.range(0.78, 1), m.rng.range(0.05, 0.28)) }
  else { m.paint('#2f5f9f', 'paint'); m.box(0.5, 1.1, 0.42, 0.07).at(0, 0.62, 0); m.box(0.56, 0.1, 0.48, 0.04).at(0, 1.18, 0); m.paint('#f6f0e2', 'print'); m.box(0.3, 0.14, 0.02, 0).at(0, 0.8, 0.215) }
}
const mast = (m: Maker, h: number, p: Palette) => { m.paint(p.stone, 'stone'); m.box(1.3, 0.7, 1.3, 0.06).at(0, 0.05, 0); m.paint('#8f979f', 'metal'); m.cylinder(0.3, h, { top: 0.19, sides: 12 }).at(0, h / 2, 0); m.box(3.5, 0.24, 0.3, 0.04).at(0, h - 0.05, 0); m.paint(p.main, 'paint'); m.both(() => { m.box(0.14, 0.2, 1.7, 0.04).at(1.5, h + 0.02, 0); m.paint('#26292e', 'rubber'); m.row(4, 0.42, () => m.cylinder(0.15, 0.09, { sides: 12 }).turn(0, 0, PI / 2), 'z').at(1.5, h - 0.14, 0); m.paint(p.main, 'paint') }); m.paint(p.accent, 'paint'); m.box(0.7, 0.5, 0.05, 0.03).at(0, 2.6, -0.3) }
const seat = (m: Maker, p: Palette) => { m.paint('#4b525b', 'metal'); m.pipe([[0, 0, 0], [0, -0.5, 0], [0, -0.7, -0.32], [0, -2.1, -0.32]], 0.035, 0.2); m.box(1.3, 0.05, 0.05, 0.01).at(0, -2.1, -0.32); m.both(() => m.pipe([[0.62, -1.5, -0.3], [0.62, -2.2, -0.26], [0.62, -2.28, 0.32]], 0.025, 0.1)); m.paint(p.main, 'paint'); m.box(1.16, 0.07, 0.46, 0.03).at(0, -2.24, 0.02); m.box(1.16, 0.5, 0.06, 0.03).turn(-0.14, 0, 0).at(0, -1.88, -0.26); m.paint('#f4faff'); m.box(1.1, 0.06, 0.4, 0.03).at(0, -2.18, 0.02) }
const garland = (half: number, p: Palette) => (m: Maker) => { const y = (x: number) => 1.5 * (x / half) ** 2; m.paint('#e9e4d8'); m.tube(Array.from({ length: 9 }, (_, i) => { const x = (i / 4 - 1) * half; return [x, y(x), 0] as [number, number, number] }), 0.014, 5); const n = Math.round(half * 2.6); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n * 2 - 1) * half; m.paint([p.main, '#f6f0e2', p.accent, '#3f8fb0', '#4f9a5b'][i % 5], 'cloth'); m.plate([[-0.17, 0], [0.17, 0], [0, -0.42]], 0.02, 0).at(x, y(x) - 0.01, 0) } }
const onRoof = (m: Maker, k: number, p: Palette) => { if (k === 0) { m.paint(p.metal, 'metal'); for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) m.box(0.1, 1.6, 0.1, 0).at(x, 0.8, z); m.paint(p.wood, 'wood'); m.cylinder(1.2, 2, { sides: 16 }).at(0, 2.6, 0); m.paint(p.main, 'paint'); m.cone(1.4, 0.8, 16).at(0, 4, 0) } else if (k === 1) { m.paint(p.stone, 'stone'); m.box(2.6, 2.4, 3, 0.04).at(0, 1.2, 0); m.box(2.9, 0.2, 3.3, 0.03).at(0, 2.45, 0); m.paint(p.main, 'paint'); m.box(0.9, 1.9, 0.08, 0.02).at(0, 0.95, 1.52) } else if (k === 2) { m.paint('#cfd3d4', 'paint'); m.row(3, 1.7, () => { m.box(1.3, 1, 1.1, 0.05).at(0, 0.5, 0); m.paint('#3a3f45', 'metal'); m.cylinder(0.4, 0.06, { sides: 16 }).at(0, 1.02, 0); m.paint('#cfd3d4', 'paint') }) } else { m.paint(p.metal, 'metal'); m.cylinder(0.06, 5, { sides: 6 }).at(0, 2.5, 0); for (const y of [3, 3.8, 4.6]) m.box(1.8 - (y - 3) * 0.5, 0.05, 0.05, 0).at(0, y, 0); m.paint('#ff5a4a', 'glow'); m.ball(0.12, 10).at(0, 5.05, 0) } }
const rim = (m: Maker, k: number, p: Palette) => { if (k === 0) { m.paint(p.wood, 'wood'); m.box(1.7, 0.42, 0.5, 0.03).at(0, 0.21, 0); m.paint(p.leaf); m.blob([[-0.5, 0.55, 0, 0.27], [0, 0.66, 0, 0.32], [0.5, 0.55, 0, 0.26]], 0.2, 14); m.paint(p.main); for (let i = 0; i < 6; i++) m.ball(0.065, 8).at(m.rng.range(-0.7, 0.7), m.rng.range(0.66, 0.95), 0.2) } else if (k === 1) { m.paint(p.metal, 'metal'); m.cylinder(0.04, 2.4, { sides: 6 }).at(0, 1.2, 0); m.lathe([[0.02, 0], [0.45, 0.12], [0.62, 0.32]], 18).turn(1.1, 0, 0).at(0, 2.3, 0.05) } else if (k === 2) { m.paint(p.stone2, 'stone'); m.box(1.1, 1.3, 0.5, 0.03).at(0, 0.65, 0); m.paint(p.accent, 'clay'); m.row(2, 0.5, () => m.cylinder(0.14, 0.5, { top: 0.11, sides: 10 }).at(0, 1.5, 0)) } else { m.paint(p.metal, 'metal'); m.cylinder(0.26, 0.9, { sides: 14 }).at(0, 0.45, 0); m.lathe([[0.3, 0], [0.42, 0.12], [0.3, 0.3], [0, 0.36]], 14).at(0, 0.95, 0) } }
const column = (m: Maker, k: number, p: Palette) => {
  const h = [5.6, 5.6, 2.6, 4.2, 5][k]; m.paint(p.stone2, 'stone'); m.box(1.15, 13, 1.15, 0.06).at(0, -6.4, 0); m.box(1.3, 0.3, 1.3, 0.05).at(0, 0.2, 0); if (k === 4) { m.paint(p.stone, 'stone'); m.box(0.95, 3.2, 0.9, 0.12).noise(0.02, 2).at(0, 1.9, 0); m.paint(p.stone2, 'stone'); m.box(1.05, 0.9, 1, 0.16).at(0, 3.9, 0); m.paint('#2a2620'); m.both(() => m.box(0.22, 0.14, 0.05, 0.02).at(0.22, 4, 0.5)); m.paint(p.accent, 'glow'); m.both(() => m.ball(0.05, 8).at(0.22, 4, 0.53)); return }
  m.paint(p.stone, 'stone'); for (let y = 0.35; y < h; y += 0.75) m.cylinder(0.42, 0.72, { sides: 12, bevel: 0.03 }).noise(0.02, 2).at(m.rng.range(-0.02, 0.02), y + 0.36, 0); if (k < 2) { m.paint(p.stone2, 'stone'); m.box(1.1, 0.26, 1.1, 0.05).at(0, h + 0.3, 0); m.paint(p.accent, 'clay'); m.lathe([[0.3, 0], [0.5, 0.2], [0.55, 0.32], [0.42, 0.34], [0.36, 0.2], [0, 0.18]], 16).at(0, h + 0.42, 0); m.paint('#ffb04a', 'glow'); m.cone(0.24, 0.55, 8).at(0, h + 0.86, 0) } m.paint(p.top); m.tube([[0.42, h, 0.1], [0.5, h - 0.8, 0.2], [0.44, h - 1.9, 0.12]], (t) => 0.05 * (1 - t * 0.7), 6)
}
const shrine = (m: Maker, k: number, p: Palette) => { const n = 5 + k; for (let i = 0; i < n; i++) { const w = 15 - i * (13 / n); m.paint(i % 2 ? p.stone2 : p.stone, 'stone'); m.box(w, 3.1, w, 0.2).noise(0.05, 0.6).at(0, 1.5 + i * 3, 0); m.paint(p.top); m.box(w * 0.99, 0.18, w * 0.99, 0.05).noise(0.06, 1).at(0, 3.08 + i * 3, 0) } m.paint(p.stone2, 'stone'); m.box(3.2, 2.8, 3.2, 0.1).at(0, n * 3 + 1.3, 0); m.box(4, 0.5, 4, 0.1).at(0, n * 3 + 2.9, 0); m.paint('#1d1a16'); m.box(1.2, 1.9, 0.1, 0).at(0, n * 3 + 1, 1.62); m.paint(p.stone, 'stone'); m.box(3.2, 0.4, 8, 0.05).turn(0.98, 0, 0).at(0, n * 1.5, 8) }
