// Copies of a shape by the thousand: trees, tiles, props, houses. Each is a thing of its own in the list of all things, so what stands still costs nothing there. Which of them an eye or the sun sees, and which
// version of its shape each gets, the card finds out by itself: one compute shader looks at all copies for all eyes of a picture at once, and writes down whom to draw (CHOOSE). The processor does the same where
// there is no WebGPU, where there are only a few of them, and until that shader is there (choose()): both have the same shape, change both.
import { Box3, Mesh, Sphere, Vector3, type BufferGeometry, type Intersection, type Material, type Raycaster } from 'three'
import { widest, version, SPECK, type Sight } from './sight'
import { OBJ, type Gpu } from './gpu'
import type { Sheet } from './pictures'
import type { Rungs } from './shapes'
import { cluster, worth } from './thin'
import { Work } from './work'

/** A shape for copies that look smaller than others: off tells how many metres it is off from the first, for a copy of size 1. null: this part of the model is not there. flat: a picture that turns to the eye and has no shadow. ready: can it be drawn yet? */
export interface Form { geo: BufferGeometry | null; off: number; flat?: boolean; ready?: () => boolean }
/** One mesh that all copies show, with one material. Several belong to a model of several materials. */
export interface Part { mesh: Mesh; forms: Form[] }
/** What a part shows at one of the steps from near to far: a form, in one of the versions that thin.ts has made of it. */
export interface Step { geo: BufferGeometry; v: number; rungs: Rungs | null; tris: number; flat: boolean }
/** From step to step: how far off its shapes are, what each part shows, and how many triangles that is. rungs and turn: what they were made of, and when. used: how many copies have been drawn since, in so many pictures (asks). */
interface Grade { off: number[]; steps: (Step | null)[][]; tris: number[]; rungs: (Rungs | undefined)[]; frame: number; used: number; asks: number; turn: number; looks: number; geos: BufferGeometry[]; /** How many of its forms could be drawn. */ there: number; /** It may become another one at any time: some of its forms come later and may go again, as photographs of trees do, or simpler versions are still being made. */ waits: boolean; /** Leaves are cut out of it: their levels are other crowns, and not only coarser ones. So the shade of a tree must not change with where the eye is, however soft it falls. */ leafy: boolean }
const blank = (): Grade => ({ off: [0], steps: [], tris: [], rungs: [], frame: -1, used: 0, asks: 0, turn: -1, looks: 0, geos: [], there: 0, waits: true, leafy: false })
/** Most steps from near to far. */
export const STEPS = 8
/** How much of a copy the list says is there (Obj.more.w) when only its shadow is. */
const SHADE = 0.25
/** So many triangles take a card about as long as one more draw call. */
const CALLS = 2000
/** Copies that stand near each other and are looked at together. */
const GROUP = 32, /** Where fewer than so many come into question the processor chooses: it has done so before the card has been told of them, and knows how many they are. */ FEW = 96

/** What one eye sees of them: for each step its nearest copy, where their numbers begin in the list, and how many there are. card: the card has the say, and says so in args. */
export interface Choice { frame: number; sight?: Sight; shadow: boolean; lo: number; hi: number; near: Float64Array; first: Uint32Array; many: Uint32Array; card: boolean; args: number; list: number; room: number; /** Copies that may be in sight, by step. */ about: Float64Array; /** Which step those of a step take: another one than their own where that saves a draw call. */ to: Uint8Array; /** Do these numbers say anything? */ any: boolean }

/** What stands in a scene for copies: one for each material of their model. Made by copies.show(). */
export class Throng extends Mesh {
  readonly isThrong = true
  constructor(readonly copies: Copies, readonly part: number, geo: BufferGeometry, material: Material) { super(geo, material); this.frustumCulled = this.matrixAutoUpdate = false; Object.assign(this, { rests: true }) }
  /** A ray of three.js meets every copy by itself, as with an InstancedMesh. */
  raycast(ray: Raycaster, hits: Intersection[]) {
    const { copies: C, geometry } = this, d = C.gpu.things, B = C.balls, one = new Mesh(geometry, this.material), mine: Intersection[] = []; for (let i = 0; i < C.n; i++) {
      const b = i * 4, a = (C.slot + i) * OBJ; if (!C.sizes[i] || !ray.ray.intersectsSphere(_s.set(_v.set(B[b], B[b + 1], B[b + 2]), B[b + 3]))) continue
      one.matrixWorld.set(d[a], d[a + 1], d[a + 2], d[a + 3], d[a + 4], d[a + 5], d[a + 6], d[a + 7], d[a + 8], d[a + 9], d[a + 10], d[a + 11], 0, 0, 0, 1); one.raycast(ray, mine); for (const h of mine.splice(0)) hits.push({ ...h, object: this, instanceId: i })
    }
  }
}
/** More groups than there ever are. */
const MANY = 2 ** 20
let packed = new Float64Array(1024), row = new Float64Array(64), parts = new Float32Array(64), falls = new Float32Array(64); const _b = new Box3(), _s = new Sphere(), _v = new Vector3()
export class Copies {
  /** Where they begin in the list of all things, and how many there is room for. */ slot = -1; room = 0; /** One more than the highest number of a copy. */ n = 0
  readonly parts: Part[] = []; /** A ball round the shape, by which every copy is judged. Say it before the first copy comes. */ readonly ball = new Sphere(); /** And a box, which tells more closely whether something hides it. */ readonly box = new Box3();
  /** Balls round all copies, and how large each is; 0: it is not there. */ balls = new Float32Array(0); sizes = new Float32Array(0); /** So many metres below its lowest point its shadow falls at most: little for what stands on the ground. */ below = Infinity; /** Its shadow has this one of its forms at least: nobody can tell which leaf threw it. */ dim = 0; /** From so many metres on it is not drawn; a long lens sees farther. */ far = Infinity; /** 1: only its shadow is there. */ private bare = new Uint8Array(0)
  /** What they look like from near to far; and the same for the maps of shadows. */ readonly grades: [Grade, Grade] = [blank(), blank()]
  /** Their numbers, neighbours side by side; a group is a stretch of them with a ball round it and the sizes of the smallest and the largest. */ private order = new Uint32Array(0); private count = 0; private groups = new Float32Array(0); private from = new Uint32Array(1); private G = 0; private home = new Int32Array(0); private worn = new Uint8Array(0); private anyWorn = false; private wide = new Float32Array(0)
  /** How many of them are there. */ there = 0; private stale = 0; private sorted = -1e9; private tidied = -1; private tail = -1; private ranks = -1; private choices: Choice[] = []; private last?: Choice
  constructor(readonly gpu: Gpu) {}

  /** Has them drawn with a material, in one shape or in several from near to far. Gives back what belongs into the scene. */
  show(material: Material, forms: Form[]): Throng { const m = new Throng(this, this.parts.length, forms.find((f) => f.geo)!.geo!, material); this.parts.push({ mesh: m, forms }); return m }
  /** Makes room for so many. Numbers stay what they are. */
  reserve(n: number) {
    if (n <= this.room) return; const { gpu } = this, was = this.slot, had = this.room, room = Math.max(16, n, had * 2), slot = gpu.slot(room), d = gpu.things; if (was >= 0) { d.copyWithin(slot * OBJ, was * OBJ, (was + this.n) * OBJ); gpu.unslot(was, had) }
    for (let i = this.n, a = (slot + i) * OBJ; i < room; i++, a += OBJ) { d.fill(0, a, a + OBJ); d.fill(1, a + 12, a + 16); d[a + 26] = i } gpu.touched(slot, room); this.slot = slot; this.room = room
    const more = <T extends Float32Array | Uint32Array | Int32Array | Uint8Array>(a: T, k: number): T => { const b = new (a.constructor as any)(room * k); b.set(a); return b }; this.balls = more(this.balls, 4); this.sizes = more(this.sizes, 1); this.bare = more(this.bare, 1); this.order = more(this.order, 1); this.home = more(this.home, 1); if (this.ranks >= 0) gpu.chooser.free(this.ranks, had); this.ranks = gpu.chooser.space(room); this.tell(0, this.count); if (this.each) this.regrow(had)
  }
  private regrow(had: number) { const { gpu, each } = this, was = this.base, base = this.base = gpu.boneRoom(Math.ceil(this.room * each / 3)); gpu.bones.copyWithin(base * 4, was * 4, (was + had * each) * 4).fill(0, (base + had * each) * 4, (base + this.room * each) * 4); gpu.boneDone(was, Math.ceil(had * each / 3)); for (let i = 0; i < this.room; i++) gpu.things[(this.slot + i) * OBJ + 25] = base + i * each; gpu.touched(this.slot, this.room); gpu.boneTouched(base, Math.ceil(this.room * each / 3)) }
  /** Puts a copy somewhere: a matrix of 16 numbers, from k on in a list. One without a size is not there. */
  set(i: number, m: ArrayLike<number>, k = 0) {
    if (i >= this.room) this.reserve(i + 1); const { gpu, ball: { center: c, radius }, balls: B, sizes } = this, d = gpu.things, a = (this.slot + i) * OBJ, b = i * 4, size = widest(m, k), was = sizes[i]
    d[a] = m[k]; d[a + 1] = m[k + 4]; d[a + 2] = m[k + 8]; d[a + 3] = m[k + 12]; d[a + 4] = m[k + 1]; d[a + 5] = m[k + 5]; d[a + 6] = m[k + 9]; d[a + 7] = m[k + 13]; d[a + 8] = m[k + 2]; d[a + 9] = m[k + 6]; d[a + 10] = m[k + 10]; d[a + 11] = m[k + 14]; d[a + 27] = size > 0 ? this.bare[i] ? SHADE : 1 : 0; gpu.touched(this.slot + i)
    B[b] = m[k] * c.x + m[k + 4] * c.y + m[k + 8] * c.z + m[k + 12]; B[b + 1] = m[k + 1] * c.x + m[k + 5] * c.y + m[k + 9] * c.z + m[k + 13]; B[b + 2] = m[k + 2] * c.x + m[k + 6] * c.y + m[k + 10] * c.z + m[k + 14]; B[b + 3] = radius * size; sizes[i] = size; if (size > 0 !== was > 0) this.there += size > 0 ? 1 : -1
    if (i >= this.n) { for (let q = this.n; q < i; q++) this.home[q] = -1; this.home[i] = -1; this.n = i + 1 }
    if (size > 0 && this.home[i] < 0) this.join(i); else if (this.home[i] >= 0) { this.worn[this.home[i]] = 1; this.anyWorn = true; if (!size && was) this.stale++ }
  }
  /** Its own colour, multiplied with that of the material. */
  color(i: number, r: number, g: number, b: number) { const d = this.gpu.things, a = (this.slot + i) * OBJ + 12; d[a] = r; d[a + 1] = g; d[a + 2] = b; this.gpu.touched(this.slot + i) }
  /** One of the other numbers of the thing (see Obj in parts.ts): 16 to 19 its tint, 20 to 23 its flash, 24 light of its own, 25 where its own rows begin. */
  put(i: number, at: number, ...v: number[]) { const d = this.gpu.things, a = (this.slot + i) * OBJ + at; for (let q = 0; q < v.length; q++) d[a + q] = v[q]; this.gpu.touched(this.slot + i) }
  private each = 0; private base = -1; /** How hooks call these rows, and how many numbers of each count: they read them like attributes, in.iDye. */ names: [string, number][] = []
  /** Gives every copy rows of four numbers of its own, for hooks: rows(['iDye', 3], ['iLit', 4]). They are 0 until somebody writes them: the room they lie in may have been somebody's bones before. */
  rows(...names: [string, number][]) {
    const each = names.length; this.names = names; if (each === this.each) return; const { gpu } = this, bones = (k: number) => Math.ceil(this.room * k / 3); if (this.each) gpu.boneDone(this.base, bones(this.each)); this.each = each; this.base = gpu.boneRoom(bones(each))
    gpu.bones.fill(0, this.base * 4, (this.base + this.room * each) * 4); for (let i = 0; i < this.room; i++) gpu.things[(this.slot + i) * OBJ + 25] = this.base + i * each; gpu.touched(this.slot, this.room); gpu.boneTouched(this.base, bones(each))
  }
  row(i: number, k: number, x: number, y: number, z: number, w: number) { const at = this.base + i * this.each + k, d = this.gpu.bones; d[at * 4] = x; d[at * 4 + 1] = y; d[at * 4 + 2] = z; d[at * 4 + 3] = w; this.gpu.boneTouched(at, 1) }
  /** Leaves only its shadow there, or shows it again. */
  hush(i: number, on: boolean) { this.bare[i] = +on; if (this.sizes[i] > 0) this.put(i, 27, on ? SHADE : 1) }
  /** Goes through those for which test says yes, first of a ball round their group, then of their own. */
  around(test: (x: number, y: number, z: number, r: number) => boolean, fn: (i: number) => void) {
    this.tidy(); const { groups: g, from, order, sizes, balls: B } = this; for (let c = 0; c < this.G; c++) { const o = c * 6; if (!g[o + 5] || !test(g[o], g[o + 1], g[o + 2], g[o + 3])) continue; for (let q = from[c]; q < from[c + 1]; q++) { const i = order[q], k = i * 4; if (sizes[i] && test(B[k], B[k + 1], B[k + 2], B[k + 3])) fn(i) } }
  }
  /** Takes a copy away. Its number may be given to another one. */
  drop(i: number) { const { each, base } = this; if (each) { this.gpu.bones.fill(0, (base + i * each) * 4, (base + (i + 1) * each) * 4); this.gpu.boneTouched(base + i * each, Math.ceil(each / 3)) } this.bare[i] = 0; if (this.sizes[i] > 0) this.there--; this.sizes[i] = 0; this.balls[i * 4 + 3] = 0; this.gpu.things[(this.slot + i) * OBJ + 27] = 0; this.gpu.touched(this.slot + i); if (this.home[i] >= 0) this.stale++ }
  /** Lets go of everything. */
  end() { if (this.each) this.gpu.boneDone(this.base, Math.ceil(this.room * this.each / 3)); this.each = 0; if (this.slot >= 0) this.gpu.unslot(this.slot, this.room); if (this.ranks >= 0) this.gpu.chooser.free(this.ranks, this.room); this.slot = this.ranks = -1; this.room = this.n = this.count = this.G = this.there = 0; this.balls = new Float32Array(0); this.sizes = new Float32Array(0); this.order = new Uint32Array(0); this.home = new Int32Array(0) }

  // ---- neighbours ----
  private tell(from: number, to: number) { const R = this.gpu.chooser, d = R.ranks; for (let k = from; k < to; k++) d[this.ranks + k] = this.slot + this.order[k]; R.touched(this.ranks + from, to - from) }
  /** A new one goes to the others that are new, until all are put in order once more. */
  private join(i: number) {
    this.stale++; if (this.count === this.order.length) return this.sort(); if (this.tail < 0 || this.from[this.tail + 1] - this.from[this.tail] === GROUP) { this.tail = this.G++; this.space(); this.from[this.tail] = this.count; this.wide[this.tail] = 0 }
    this.order[this.count++] = i; this.home[i] = this.tail; this.from[this.G] = this.count; this.worn[this.tail] = 1; this.anyWorn = true; this.tell(this.count - 1, this.count)
  }
  private space() { if (this.from.length > this.G + 1) return; const n = this.G * 2 + 8, more = (a: any, k: number) => { const b = new a.constructor(n * k); b.set(a); return b }; this.from = more(this.from, 1); this.groups = more(this.groups, 6); this.worn = more(this.worn, 1); this.wide = more(this.wide, 1) }
  private sort() {
    const { n, sizes, balls: B } = this, all = new Uint32Array(n), C = new Float32Array(n * 3); let k = 0; for (let i = 0; i < n; i++) { this.home[i] = -1; if (!sizes[i]) continue; C[k * 3] = B[i * 4]; C[k * 3 + 1] = B[i * 4 + 1]; C[k * 3 + 2] = B[i * 4 + 2]; all[k++] = i }
    const { order, starts } = cluster(C, k, GROUP); this.count = k; this.G = starts.length - 1; this.space(); this.from.set(starts); for (let q = 0; q < k; q++) this.order[q] = all[order[q]]; for (let c = 0; c < this.G; c++) { for (let q = starts[c]; q < starts[c + 1]; q++) this.home[this.order[q]] = c; this.measure(c); this.wide[c] = this.groups[c * 6 + 3] }
    this.worn.fill(0); this.anyWorn = false; this.stale = 0; this.tail = -1; this.sorted = this.gpu.frame; this.tell(0, k)
  }
  /** A ball round a group. */
  private measure(c: number) {
    const { order, balls: B, sizes, groups: g } = this, a = this.from[c], b = this.from[c + 1]; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, s0 = Infinity, s1 = 0, r = 0
    for (let q = a; q < b; q++) { const i = order[q], k = i * 4, s = sizes[i]; if (!s) continue; const x = B[k], y = B[k + 1], z = B[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; if (s < s0) s0 = s; if (s > s1) s1 = s }
    const o = c * 6, x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2; if (s1) for (let q = a; q < b; q++) { const i = order[q], k = i * 4; if (sizes[i]) r = Math.max(r, Math.hypot(B[k] - x, B[k + 1] - y, B[k + 2] - z) + B[k + 3]) } g[o] = x; g[o + 1] = y; g[o + 2] = z; g[o + 3] = r; g[o + 4] = s0; g[o + 5] = s1
  }
  /** Once a picture: groups whose copies have moved are measured anew, and all are put in order again where they have come apart. */
  private tidy() {
    const now = this.gpu.frame; if (this.anyWorn) { this.anyWorn = false; for (let c = 0; c < this.G; c++) if (this.worn[c]) { this.worn[c] = 0; this.measure(c); if (this.groups[c * 6 + 3] > this.wide[c] * 2 + 1 && c !== this.tail) this.stale++ } }
    if (this.stale && (this.stale * 4 > this.count && now - this.sorted > this.count / 40 || now - this.sorted > (this.count > 4000 ? this.count : 90) /* thousands take milliseconds, and where somebody flies over a wood some come and go in every picture */)) this.sort()
  }

  // ---- from near to far ----
  /** Puts the forms of all parts, and the simpler versions of each, into one row of steps: a copy takes the same step in all of its parts. Of what is close enough the one with the fewest triangles is taken. */
  private grade(dark: boolean): Grade { const { gpu } = this, { shapes } = gpu, G = this.grades[+dark], was = shapes.asking; if (G.frame === gpu.frame) return G; G.frame = gpu.frame; shapes.asking = true /* only those that are drawn have to be there */; try { return this.steps(G, dark) } finally { shapes.asking = was } }
  private steps(G: Grade, dark: boolean): Grade {
    const { gpu, dim } = this, { shapes } = gpu
    // As a rule nothing has changed, so it is looked at more closely only now and then.
    G.asks++; for (const g of G.geos) shapes.use(g); if (G.turn === shapes.turn && G.asks < (G.waits ? 8 : 64) && G.looks > 2) return G; G.turn = shapes.turn; G.waits = this.parts.some((p) => p.forms.some((f) => f.ready)); G.looks++; let same = G.steps.length > 0
    // What is a flat picture or nothing at all from afar goes on throwing a shadow, and that in its simplest shape.
    const parts = this.parts.map((p) => { if (!dark) return p.forms.some((f) => f.ready) ? p.forms.filter((f) => !f.ready || f.ready()) : p.forms; let end = p.forms.length; while (end > 1 && (!p.forms[end - 1].geo || p.forms[end - 1].flat)) end--; const from = Math.min(dim, end - 1); return p.forms.slice(from, end) }), all = this.parts.length > 1 ? parts.map((f) => f.find((x) => x.geo && !x.flat)?.geo) : [], there = parts.reduce((n, l) => n + l.length, 0); if (there !== G.there) { G.there = there; same = false }
    G.geos.length = 0; G.leafy = false; parts.forEach((forms, i) => { const m = this.parts[i].mesh.material, f = forms.find((x) => x.geo && !x.flat), W = f && !Array.isArray(m) ? gpu.wear(m) : null, S = W?.simple, s = S && shapes.use(f!.geo!), L = S && s ? shapes.rungs(f!.geo!, s, -1, 0, s.count, s.count / 3 * G.used, { ...S, whole: true, dark, beside: all.filter((g, k): g is BufferGeometry => !!g && k !== i) }, G.asks) : undefined; G.leafy ||= !!W?.cut; if (s && !L && worth(s.count)) G.waits = true; if (s) G.geos.push(f!.geo!); if (G.rungs[i] !== L) { G.rungs[i] = L; same = false } }); G.used = G.asks = 0; if (same) return G
    const rows = parts.map((forms, i) => { let L = G.rungs[i]; return forms.flatMap((f, j): { off: number; step: Step | null }[] => {
      const off = j ? f.off : 0; if (!f.geo) return [{ off, step: null }]; const geo = f.geo, R = f.flat ? undefined : L, step = (v: number): Step => ({ geo, v, rungs: v ? R! : null, tris: (v ? R!.at[v][1] - R!.at[v][0] : gpu.shapes.use(geo).count) / 3, flat: !!f.flat }); if (R) L = undefined
      return [{ off, step: step(0) }, ...R ? R.off.slice(1).map((o, k) => ({ off: Math.hypot(off, o), step: step(k + 1) })) : []] }) })
    const at = (x: number) => rows.map((r) => { let s = r[0].step; for (const e of r) if (e.off <= x && (!s || s.flat || !e.step || e.step.flat || e.step.tris < s.tris)) s = e.step; return s }), cost = (l: (Step | null)[]) => l.reduce((n, s) => n + (s?.tris ?? 0), 0), every = [0, ...new Set(rows.flat().map((e) => e.off).filter((x) => x > 0))].sort((a, b) => a - b).map((off) => ({ off, steps: at(off) }))
    let last: (Step | null)[] | undefined; const keep = every.filter((x) => { if (last && cost(x.steps) >= cost(last) * 0.85 && x.steps.every((s, i) => !s === !last![i] && !s?.flat === !last![i]?.flat)) return false; last = x.steps; return true })
    while (keep.length > STEPS) { let k = 1, least = Infinity; for (let i = 1; i < keep.length - 1; i++) { const gain = cost(keep[i - 1].steps) / Math.max(1, cost(keep[i].steps)); if (gain < least && !keep[i].steps.some((s) => !s || s.flat)) { least = gain; k = i } } keep.splice(k, 1) }
    G.off = keep.map((x) => x.off); G.steps = keep.map((x) => x.steps); G.tris = G.steps.map(cost); return G
  }
  /** A step that saves only a few triangles is not worth a draw call of its own: those who would take it take the finer one before it. many: how many there are at each. */
  private few(C: Choice, G: Grade, many: Float64Array | Uint32Array) {
    const { near, to } = C, { tris } = G; let last = C.lo; to[last] = last; for (let v = C.lo + 1; v <= C.hi; v++) {
      if (near[v] === Infinity) near[v] = near[v - 1]; const c = tris[v], was = tris[last]; if (!c || !was || many[v] * (was - c) >= CALLS) { to[v] = last = v; continue } to[v] = last; many[last] += many[v]; many[v] = 0; near[last] = Math.min(near[last], near[v])
    }
  }
  /** Which of them an eye sees, and how finely. all: whoever they are, as for things whose shader moves them far from where they stand. Without anybody to be seen lo is above hi. */
  choose(sight: Sight, shadow: boolean, all = false, byHand = false): Choice {
    const { gpu, last: L } = this, now = gpu.frame; if (L && L.frame === now && L.sight === sight && L.shadow === shadow) return L /* the parts of a model ask one after the other */; let C: Choice | undefined; for (const c of this.choices) if (c.frame !== now) C = c; else if (c.sight === sight && c.shadow === shadow) return this.last = c
    if (!C) this.choices.push(C = { frame: 0, shadow, lo: 0, hi: -1, near: new Float64Array(STEPS).fill(Infinity), first: new Uint32Array(STEPS), many: new Uint32Array(STEPS), card: false, args: 0, list: 0, room: 0, about: new Float64Array(STEPS), to: new Uint8Array(STEPS), any: false })
    this.last = C; C.frame = now; C.sight = sight; C.shadow = shadow; C.card = false; C.lo = STEPS; C.hi = -1; if (C.any) { C.any = false; for (let v = 0; v < STEPS; v++) { C.near[v] = Infinity; C.many[v] = C.about[v] = 0 } } if (!this.count) return C; if (this.tidied !== now) { this.tidied = now; this.tidy() }
    const { groups: g, from, bare } = this, { at, lens } = sight, end = lens && !all ? this.far * sight.zoom : Infinity; if (this.count >= FEW) gpu.chooser.need(); const R = gpu.chooser, mark = R.waiting; let n = 0, some = 0, asked = 0; if (row.length < this.G) { row = new Float64Array(this.G * 2); parts = new Float32Array(this.G * 2); falls = new Float32Array(this.G * 2) }
    for (let c = 0; c < this.G; c++) {
      const o = c * 6, r = g[o + 3], x = g[o], y = g[o + 1], z = g[o + 2]; if (!g[o + 5]) continue; let away = 0; if (lens) { const dx = x - at.x, dy = y - at.y, dz = z - at.z; away = Math.sqrt(dx * dx + dy * dy + dz * dz); if (away - r > end) continue /* most small things are too far off to be seen */ }
      const fall = sight.falls && !all ? sight.fall(x, y, z, r, this.below) : 0, share = all ? 1 : fall < 0 ? 0 : sight.part(x, y, z, r); if (!share) continue; falls[c] = lens ? away : fall; asked += from[c + 1] - from[c]; parts[c] = share; row[some++] = (lens ? Math.floor(Math.max(0, falls[c] - r) * 8) * MANY : 0) + c
    }
    if (!some) return C; C.any = true; const G = this.grade(shadow), { off } = G // how they look from near to far is only worked out for those that somebody sees
    const card = !byHand && asked >= FEW && !all && R.able; if (lens) row.subarray(0, some).sort() // the nearest first: they hide what stands behind them
    for (let q = 0; q < some; q++) {
      const c = row[q] % MANY, o = c * 6, r = g[o + 3], big = g[o + 5], share = parts[c], d = falls[c], fall = lens ? 0 : d, d0 = lens ? Math.max(0, d - r) : fall, d1 = lens ? d + r : fall, ease = lens ? 0 : G.leafy ? sight.loose : sight.may(fall) // whose shadow falls far is judged with its whole group
      const lo = all ? 0 : version(off, sight.may(d0) / big), hi = all ? 0 : version(off, sight.may(d1) / g[o + 4]), a = from[c], many = from[c + 1] - a; if (lo < C.lo) C.lo = lo; if (hi > C.hi) C.hi = hi; if (d0 < C.near[lo]) C.near[lo] = d0
      C.about[lo === hi ? lo : version(off, sight.may(d) / big)] += many * share; if (card) { if (R.jobs.length < (R.waiting + 1) * 4) R.more(); const j = R.waiting++ * 4; R.jobs[j] = this.ranks + a; R.jobs[j + 1] = many; R.how[j + 3] = ease; continue }
      const plain = lens && !all && share === 1 && lo === hi && d1 <= end && this.ball.radius * g[o + 4] >= sight.may(d1) * SPECK // all of them, and all alike
      const { order, balls: B, sizes } = this; for (let j = a, stop = from[c + 1]; j < stop; j++) {
        const i = order[j], k = i * 4, s = sizes[i], br = B[k + 3]; if (!s || !shadow && bare[i]) continue; let v = plain ? lo : 0; if (!all && !plain) { if (sight.falls ? sight.fall(B[k], B[k + 1], B[k + 2], br, this.below) < 0 : !sight.sees(B[k], B[k + 1], B[k + 2], br)) continue; const away = lens ? Math.sqrt((B[k] - at.x) ** 2 + (B[k + 1] - at.y) ** 2 + (B[k + 2] - at.z) ** 2) - br : 0, may = lens ? sight.may(away) : ease; if (away > end || br < may * SPECK) continue; v = version(off, may / s) }
        if (n === packed.length) { const b = new Float64Array(n * 2); b.set(packed); packed = b } packed[n++] = v * 4294967296 + this.slot + i; C.many[v]++
      }
    }
    if (C.lo <= C.hi) this.few(C, G, card ? C.about : C.many)
    if (card) { if (R.waiting > mark) { G.used += C.about.reduce((a, b) => a + b, 0); const at = R.ask(this, sight, C, mark, G); if (at < 0) { R.waiting = mark; C.frame = -1; return this.choose(sight, shadow, all, true) } C.card = true; C.args = at } return C }
    G.used += n; if (!n) { C.lo = STEPS; C.hi = -1; return C } let first = gpu.copyRoom(n); const list = gpu.copies, to = C.first; for (let v = 0; v < STEPS; v++) { to[v] = first; first += C.many[v] } for (let q = 0; q < n; q++) { const v = C.to[Math.floor(packed[q] / 4294967296)]; list[to[v]++] = packed[q] % 4294967296 } for (let v = 0; v < STEPS; v++) { to[v] -= C.many[v]; C.about[v] = C.many[v] }
    return C
  }
}

/** Rows of four numbers for an eye and for a set of copies in the plan; numbers for a draw call in args, and before the first of them. */
const EYE = 18, SET = 9, CALL = 5, HEAD = 8
const CHOOSE = /* wgsl */`
struct Thing { a: vec4f, b: vec4f, c: vec4f, color: vec4f, tint: vec4f, flash: vec4f, more: vec4f }
fn row(i: u32) -> vec4f { return bitcast<vec4f>(plan[i]); }
/// The nearest and the farthest metres that the last picture shows between two places of it.
fn depths(lo: vec2f, hi: vec2f, size: vec2f, copies: f32) -> vec2f {
  let px = (hi - lo) * size; let k = u32(clamp(ceil(log2(max(max(px.x, px.y), 1.0))), 0.0, copies - 1.0)); let per = size / f32(1u << k); let last = vec2i(textureDimensions(deep, k)) - 1; let a = min(vec2i(lo * per), last); let b = min(vec2i(hi * per), last);
  var r = vec2f(1e9, 0); for (var y = a.y; y <= b.y; y++) { for (var x = a.x; x <= b.x; x++) { let d = textureLoad(deep, vec2i(x, y), k).xy; r = vec2f(min(r.x, d.x), max(r.y, d.y)); } } return r;
}
/// Was a box hidden in the last picture, and would it have been from wherever the eye may have gone since then? mid and the three ways from there to its sides, in the world.
fn hidden(mid: vec3f, X: vec3f, Y: vec3f, Z: vec3f, e: u32) -> bool {
  let P = row(e + 16u); let K = row(e + 17u); if (P.z < 1.0) { return false; } // P: how wide and high its depths are, how many smaller copies there are of them, how far the eye has gone. K: what a metre takes up of it, one metre away
  let M = mat4x4f(row(e + 12u), row(e + 13u), row(e + 14u), row(e + 15u)); let c = (M * vec4f(mid, 1)).xyw; let x = (M * vec4f(X, 0)).xyw; let y = (M * vec4f(Y, 0)).xyw; let z = (M * vec4f(Z, 0)).xyw; var lo = vec2f(1e9); var hi = vec2f(-1e9); var near = 1e9;
  for (var i = 0u; i < 8u; i++) { let q = c + select(-x, x, (i & 1u) == 1u) + select(-y, y, (i & 2u) == 2u) + select(-z, z, (i & 4u) == 4u); if (q.z < 0.3) { return false; } near = min(near, q.z); let uv = vec2f(q.x, -q.y) / q.z * 0.5 + 0.5; lo = min(lo, uv); hi = max(hi, uv); }
  if (any(lo < vec2f(0)) || any(hi > vec2f(1))) { return false; } let d = depths(lo, hi, P.xy, P.z); if (near < d.y * 1.01 + 0.05) { return false; } // nobody knows what lies beside it
  let more = K.xy * (P.w * max(0.0, 1.0 / max(d.x, 0.2) - 1.0 / c.z)); lo -= more; hi += more; if (any(lo < vec2f(0)) || any(hi > vec2f(1))) { return false; } return near > depths(lo, hi, P.xy, P.z).y * 1.01 + 0.05;
}
/// Which step a copy takes, 8 for none. ease: how far off its shapes may be in a map of shadows.
fn look(slot: u32, s: u32, ease: f32) -> u32 {
  let o = things[slot]; let e = plan[s + 3u].x; let mid = row(s + 7u).xyz; let half = row(s + 8u).xyz; if (plan[s + 4u].z == 0u) { if (!hidden(mid, vec3f(half.x, 0, 0), vec3f(0, half.y, 0), vec3f(0, 0, half.z), e)) { return 0u; } atomicAdd(&args[0], u32(row(s + 5u).x)); return 8u; } // one thing alone, whose box is told as it lies in the world
  let how = row(e + 11u); if (o.more.w <= select(${SHADE}, 0.0, how.z > 0.5)) { return 8u; } let ball = row(s); let q = plan[s + 4u]; let p = vec4f(ball.xyz, 1); let at = vec3f(dot(o.a, p), dot(o.b, p), dot(o.c, p));
  let X = vec3f(o.a.x, o.b.x, o.c.x); let Y = vec3f(o.a.y, o.b.y, o.c.y); let Z = vec3f(o.a.z, o.b.z, o.c.z); let size = sqrt(max(dot(X, X), max(dot(Y, Y), dot(Z, Z)))); let r = ball.w * size; if (r <= 0.0) { return 8u; }
  if (how.w > 0.5) { // does its shadow fall into the stretch of the view that this map is for? See Sight.fall()
    let way = row(e + 10u).xyz; var soon = 0.0; var late = 1e9; if (way.y < -1e-3) { late = (2.0 * r + bitcast<f32>(q.w)) / -way.y; }
    for (var i = 0u; i < 6u; i++) { let side = row(e + i); let k = dot(side.xyz, at) + side.w + r; let v = dot(side.xyz, way); if (v > 1e-6) { soon = max(soon, -k / v); } else if (k < 0.0) { return 8u; } else if (v < -1e-6) { late = min(late, k / -v); } } if (soon > late) { return 8u; }
  } else { for (var i = 0u; i < 10u; i++) { let side = row(e + i); if (dot(side.xyz, at) + side.w < -r) { return 8u; } } }
  let away = select(0.0, distance(at, row(e + 10u).xyz) - r, how.y > 0.5); let may = select(ease, how.x * max(away, 0.0), how.y > 0.5); if (r < may * ${SPECK} || away > row(s + 7u).w) { return 8u; }
  let off = array<vec4f, 2>(row(s + 1u), row(s + 2u)); let own = vec4f(may / size); let v = clamp(u32(dot(step(off[0], own) + step(off[1], own), vec4f(1))) - 1u, q.x, q.y); let far = vec4f(mid, 1); if (!hidden(vec3f(dot(o.a, far), dot(o.b, far), dot(o.c, far)), X * half.x, Y * half.y, Z * half.z, e)) { return v; }
  atomicAdd(&args[0], u32(row(s + 5u + (v >> 2u))[v & 3u])); return 8u; // so many triangles were spared
}
var<workgroup> taken: array<u32, ${GROUP}>; var<workgroup> room: array<u32, ${STEPS}>;
@compute @workgroup_size(${GROUP}) fn choose(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) i: u32) {
  let job = plan[u32(m.first) + w.x]; let s = job.z; let to = plan[s + 3u]; let q = plan[s + 4u]; let parts = max(q.z, 1u); var v = 8u; var slot = 0u; if (i < job.y) { if ((job.x >> 31u) == 1u) { let k = (job.x & 0x7fffffffu) + i; slot = plan[k >> 2u][k & 3u]; } else { slot = ranks[job.x + i]; } v = look(slot, s, bitcast<f32>(job.w)); }
  taken[i] = v; workgroupBarrier(); var before = 0u;
  if (v < 8u) { // the first at each step asks for room for all of its group that take the same one, in every part of the model
    var all = 0u; for (var k = 0u; k < job.y; k++) { if (taken[k] == v) { all++; if (k < i) { before++; } } }
    if (before == 0u) { let a = to.y + (v - q.x) * parts * ${CALL}u + 1u; room[v] = atomicAdd(&args[a], all); for (var p = 1u; p < parts; p++) { atomicAdd(&args[a + p * ${CALL}u], all); } }
  }
  workgroupBarrier(); if (v < 8u) { picked[to.z + (v - q.x) * to.w + room[v] + before] = slot; }
}`

/** Tells the card in every picture which copies to look at for whom, and holds what it answers: how many of each shape to draw, and which. */
export class Chooser {
  /** The numbers of all copies, neighbours side by side: Copies keeps them up to date. */ ranks = new Uint32Array(1024); private ranked = 0; private spare = new Map<number, number[]>(); private news: [number, number] = [Infinity, 0]
  /** Groups to look at, four numbers each: their first number, how many they are, and for whom. */ jobs = new Uint32Array(4096); /** The same as fractions: the fourth of each says how far off its shapes may be in a shadow's map. */ how = new Float32Array(this.jobs.buffer); waiting = 0
  private plan = new Uint32Array(8192); private seen = new Float32Array(this.plan.buffer); private rows = 0; private told = 0; private args = new Uint32Array(4096); private calls = HEAD; private sent = HEAD; private listed = 0; private eyes = new Map<Sight, number>(); private wants = { calls: 0, listed: 0 }
  private on!: { ranks: GPUBuffer; plan: GPUBuffer; args: GPUBuffer; picked: GPUBuffer }; private work?: Work; private readonly first = { value: 0 }; private readonly deep = { value: null as Sheet | null }; private blank?: Sheet
  /** What hides things in this picture: the depths of the last one, and how it was seen. */ private past?: { deep: Sheet; from: ArrayLike<number>; proj: [number, number]; w: number; h: number; gone: number; sight: Sight }
  /** Triangles that were drawn and that were hidden when the card last said so. */ readonly said = { drawn: 0, hidden: 0 }; /** How many triangles it drew for each one that was reckoned with. */ share = 1; private guess = 0; private back?: GPUBuffer; private asking = false
  constructor(readonly gpu: Gpu) {}
  /** Who waits for its shader: nobody, so it comes behind those of the first picture. Pipeline says how. */ later: (run: () => void) => void = (run) => run(); private asked = false
  /** There are enough copies to have the card choose. */
  need() { if (this.asked || this.gpu.card.kind !== 'webgpu') return; this.asked = true; this.later(() => this.wake()) }
  private wake() { const { gpu } = this; if (this.work || gpu.card.kind !== 'webgpu') return; this.start(); this.make() }
  private make() { const { gpu, on } = this, { args, picked, plan, ranks } = on; this.work = new Work(gpu, { name: 'whom to draw', code: CHOOSE, uniforms: { first: this.first, deep: this.deep }, lists: { plan: { buffer: plan, type: 'array<vec4u>' }, ranks: { buffer: ranks, type: 'array<u32>' }, things: { buffer: gpu.thingsOn, type: 'array<Thing>' }, args: { buffer: args, type: 'array<atomic<u32>>', write: true }, picked: { buffer: picked, type: 'array<u32>', write: true } } }) }
  /** On another card: everything is sent again. */
  start() {
    const { gpu } = this, U = GPUBufferUsage; if (gpu.card.kind !== 'webgpu') return; const make = (label: string, size: number, usage: number) => gpu.device.createBuffer({ label, size, usage: usage | U.STORAGE | U.COPY_DST })
    this.blank = gpu.pictures.sheet('nothing is hidden', 1, 1, 'rg32float', { hard: true }); this.deep.value = this.blank; this.on = { ranks: make('neighbours', this.ranks.byteLength, 0), plan: make('plan', this.plan.byteLength, 0), args: make('how many to draw', this.args.byteLength, U.INDIRECT | U.COPY_SRC), picked: make('whom to draw', 65536 * 4, U.VERTEX) }; this.news = [0, this.ranked]; this.back = this.ear(this.args.byteLength); this.asking = false; if (this.work) this.make()
  }
  /** Where the card tells how much it drew. */ private ear(size: number) { return this.gpu.device.createBuffer({ label: 'what the card said', size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }) }
  /** Can the card be asked now? */ get able() { return !!this.work?.ready }
  /** Room for the numbers of so many copies. */
  space(n: number): number { const f = this.spare.get(n)?.pop(); if (f !== undefined) return f; const at = this.ranked; this.ranked += n; if (this.ranked > this.ranks.length) { const b = new Uint32Array(this.ranked * 2); b.set(this.ranks); this.ranks = b } return at }
  free(at: number, n: number) { (this.spare.get(n) ?? this.spare.set(n, []).get(n)!).push(at) }
  touched(at: number, n: number) { const d = this.news; if (at < d[0]) d[0] = at; if (at + n > d[1]) d[1] = at + n }
  /** One more group than there was room for. */ more() { const b = new Uint32Array(this.jobs.length * 2); b.set(this.jobs); this.jobs = b; this.how = new Float32Array(b.buffer) }
  /** A picture begins. What was missing in the last one is there now. */
  begin() {
    this.rows = this.told = this.waiting = this.listed = this.guess = 0; this.calls = this.sent = HEAD; this.eyes.clear(); this.past = undefined; if (!this.work) return; const { gpu, on, wants } = this
    const grown = (b: GPUBuffer, size: number) => { if (b.size >= size) return b; gpu.pictures.later(b); return gpu.device.createBuffer({ label: b.label, size: size * 2, usage: b.usage }) }; on.args = grown(on.args, wants.calls * 4); on.picked = grown(on.picked, wants.listed * 4); if (this.args.length * 4 < on.args.size) this.args = new Uint32Array(on.args.size / 4); wants.calls = wants.listed = 0
  }
  /** What stood before what when an eye last looked: whoever is behind all of that is not drawn. */
  hide(past: NonNullable<Chooser['past']>) { this.past = past }
  /** Is it known what was hidden from this eye? */ hides(s: Sight) { return this.past?.sight === s && this.able }
  /** Is it worth the trouble of finding that out? Now and then it is tried; where hardly anything is hidden, as on a meadow, it is left at that for a while. */
  get worth() { if (!this.work) return false; if (this.gpu.patient) return true; const { frame } = this.gpu; if (this.trial < 0 || frame - this.trial > (this.pays ? 1e9 : 900)) this.trial = frame; return this.pays || frame - this.trial < 120 }
  private trial = -1; private pays = false
  /**
   * Leaves out of a draw call whoever is hidden: a heavy piece of a batch, or one thing alone. slots: their numbers in the list of all things. ball and box: round their shape; or the box round the one thing in the world (alone).
   * Gives back where the arguments of the call lie and where the numbers of those who are drawn begin, both in bytes, or nothing if there is no room for that in this picture.
   */
  sift(sight: Sight, slots: Uint32Array, from: number, n: number, ball: Sphere, box: Box3, alone: boolean, corners: number, first: number): [number, number] | undefined {
    const { wants } = this, list = this.listed, at = this.calls; wants.calls = Math.max(wants.calls, at + CALL); wants.listed = Math.max(wants.listed, list + n); if ((list + n) * 4 > this.on.picked.size || (at + CALL) * 4 > this.on.args.size) return
    this.listed += n; this.calls += CALL; this.guess += corners / 3 * n; const eye = this.eye(sight, false), set = this.room4(SET), held = this.room4(Math.ceil(n / 4)), f = this.seen, u = this.plan, o = set * 4, { x, y, z } = ball.center; f.set([x, y, z, ball.radius, 0, 1e30, 1e30, 1e30, 1e30, 1e30, 1e30, 1e30], o); u.set([eye, at, list, n, 0, 0, alone ? 0 : 1], o + 12); f[o + 19] = 1e9; f.fill(0, o + 20, o + 28); f[o + 20] = corners / 3; this.boxed(box, o, Infinity)
    u.set(slots.subarray(from, from + n), held * 4); for (let i = 0; i < n; i += GROUP) { if (this.jobs.length < (this.waiting + 1) * 4) this.more(); const j = this.waiting++ * 4; this.jobs[j] = (held * 4 + i | 0x80000000) >>> 0; this.jobs[j + 1] = Math.min(GROUP, n - i); this.jobs[j + 2] = set; this.how[j + 3] = 0 } this.args.set([corners, 0, first, 0, 0], at); return [at * 4, list * 4]
  }
  private room4(n: number) { if ((this.rows + n) * 4 > this.plan.length) { const b = new Uint32Array(Math.max(this.plan.length * 2, (this.rows + n) * 8)); b.set(this.plan); this.plan = b; this.seen = new Float32Array(b.buffer) } const at = this.rows; this.rows += n; return at }
  private eye(s: Sight, shadow: boolean): number {
    let at = this.eyes.get(s); if (at !== undefined) return at; this.eyes.set(s, at = this.room4(EYE)); const f = this.seen, o = at * 4; const { falls } = s, P0 = falls ? s.stretch : s.p, n0 = falls ? 24 : s.sides, w = falls ? s.dir : s.at; for (let i = 0; i < 40; i++) f[o + i] = i < n0 ? P0[i] : i % 4 === 3 ? 1e30 : 0; f.set([w.x, w.y, w.z, 0, s.loose, s.lens ? 1 : 0, shadow ? 1 : 0, falls ? 1 : 0], o + 40)
    const P = this.past?.sight === s ? this.past : undefined; f.fill(0, o + 48, o + 72); if (P) { f.set(P.from, o + 48); f.set([P.w / 2, P.h / 2, P.deep.tex.mipLevelCount, P.gone, Math.abs(P.proj[0]) / 2, Math.abs(P.proj[1]) / 2, 0, 0], o + 64); this.deep.value = P.deep } return at
  }
  /** Its box, and from how many metres on it is gone. */
  private boxed(b: Box3, o: number, far: number) { b.getCenter(_v); this.seen.set([_v.x, _v.y, _v.z, Math.min(1e30, far)], o + 28); b.getSize(_v); this.seen.set([_v.x / 2, _v.y / 2, _v.z / 2, 0], o + 32) }
  /** Has the card look at the groups from mark on: whom does this eye see, and at which step? Gives back where the arguments of its draw calls begin, or -1 if there is no room for them in this picture. */
  ask(c: Copies, sight: Sight, C: Choice, mark: number, G: Grade): number {
    const { jobs, wants } = this, parts = c.parts.length, steps = C.hi - C.lo + 1; let most = 0; for (let j = mark; j < this.waiting; j++) most += jobs[j * 4 + 1]; const list = this.listed, at = this.calls, calls = at + parts * steps * CALL; this.listed += most * steps; wants.calls = Math.max(wants.calls, calls); wants.listed = Math.max(wants.listed, this.listed)
    if (this.listed * 4 > this.on.picked.size || calls * 4 > this.on.args.size) { this.listed = list; return -1 } this.calls = calls; const eye = this.eye(sight, C.shadow), set = this.room4(SET), f = this.seen, u = this.plan, o = set * 4, { x, y, z } = c.ball.center
    f.set([x, y, z, c.ball.radius], o); for (let v = 0; v < STEPS; v++) { f[o + 4 + v] = v < G.off.length ? G.off[v] : 1e30; if (v > C.lo && v <= C.hi && C.to[v] !== v) { let w = v; while (w <= C.hi && C.to[w] !== w) w++; f[o + 4 + v] = w <= C.hi ? G.off[w] : 1e30 } f[o + 20 + v] = G.tris[v] ?? 0 } this.boxed(c.box.isEmpty() ? c.ball.getBoundingBox(_b) : c.box, o, c.far * sight.zoom); u[o + 12] = eye; u[o + 13] = at; u[o + 14] = list; u[o + 15] = most; u[o + 16] = C.lo; u[o + 17] = C.to[C.hi]; u[o + 18] = parts; f[o + 19] = Math.min(1e9, c.below)
    for (let j = mark; j < this.waiting; j++) jobs[j * 4 + 2] = set; for (let v = C.lo, a = at; v <= C.hi; v++) for (const s of G.steps[v]) { const L = s?.rungs, from = L ? L.at[s!.v][0] : 0; this.args[a++] = s ? L ? L.at[s.v][1] - from : s.tris * 3 : 0; this.args[a++] = 0; this.args[a++] = L ? L.base + from : 0; this.args[a++] = 0; this.args[a++] = 0 }
    for (let v = C.lo; v <= C.hi; v++) this.guess += G.tris[v] * C.about[v]; C.list = list; C.room = most; return at
  }
  /** Where the card finds its answers. */ get answers() { return this.on }
  /** Work that has to be done before whatever is recorded now. */
  flush(): GPUCommandBuffer[] {
    const { gpu, on, waiting: n } = this, { queue } = gpu.device; if (!this.work || !n) return []; if (on.ranks.size < this.ranks.byteLength) { gpu.pictures.later(on.ranks); on.ranks = gpu.device.createBuffer({ label: on.ranks.label, size: this.ranks.byteLength, usage: on.ranks.usage }); this.news = [0, this.ranked] }
    const [a, b] = this.news; if (b > a) { queue.writeBuffer(on.ranks, a * 4, this.ranks.buffer, a * 4, (b - a) * 4); this.news = [Infinity, 0] } const at = this.room4(n); this.plan.set(this.jobs.subarray(0, n * 4), at * 4); this.first.value = at; this.waiting = 0
    if (on.plan.size < this.plan.byteLength) { gpu.pictures.later(on.plan); on.plan = gpu.device.createBuffer({ label: on.plan.label, size: this.plan.byteLength, usage: on.plan.usage }); this.told = 0 } queue.writeBuffer(on.plan, this.told * 16, this.plan.buffer, this.told * 16, (this.rows - this.told) * 16); this.told = this.rows
    if (this.sent === HEAD) { this.args.fill(0, 0, HEAD); this.sent = 0 } queue.writeBuffer(on.args, this.sent * 4, this.args.buffer, this.sent * 4, (this.calls - this.sent) * 4); this.sent = this.calls
    this.work.lend({ plan: on.plan, ranks: on.ranks, things: gpu.thingsOn, args: on.args, picked: on.picked }); const e = gpu.device.createCommandEncoder({ label: 'whom to draw' }), pass = e.beginComputePass({ label: 'whom to draw' }); this.work.into(pass, n); pass.end(); return [e.finish()]
  }
  /** Asks the card now and then how much it drew and how much of it was hidden. */
  listen(e: GPUCommandEncoder): (() => void) | undefined {
    if (!this.work || this.asking || this.calls === HEAD) return; const { gpu, on, past, guess } = this, size = this.calls * 4; if (this.back!.size < size) { gpu.pictures.later(this.back!); this.back = this.ear(size * 2) } const back = this.back!; e.copyBufferToBuffer(on.args, 0, back, 0, size); this.asking = true
    return () => void back.mapAsync(GPUMapMode.READ, 0, size).then(() => { const d = new Uint32Array(back.getMappedRange(0, size)); let n = 0; const known = !!past; for (let i = HEAD; i < d.length; i += CALL) n += d[i] / 3 * d[i + 1]; this.said.drawn = n; this.said.hidden = d[0]; if (n && guess) this.share = Math.min(2, n / guess); if (known) this.pays = d[0] > 4e4 || d[0] > n * 0.2; back.unmap(); this.asking = false }, () => { this.asking = false })
  }
}
