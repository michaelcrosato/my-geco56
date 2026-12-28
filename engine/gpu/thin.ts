// Simpler versions of shapes, made by themselves while a game loads and runs. What is small in the picture, or lies on a few pixels of a shadow's map, is drawn with fewer triangles; and since it is known how far
// each version is from the shape itself, and how large it may be before one sees that (eye.ts), one is taken only where nobody sees it change. All versions share the corners of the shape, only the list of
// triangles is another one. For the maps of shadows there are versions of their own: of those only the outline counts, so they have a third of the triangles.
// They are made by a thread beside the game (core/aside.ts), or, where there is none, a little in every picture.
// Large single shapes, such as land, are cut into squares as well, so that only those in sight are drawn, each as finely as it lies there.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute } from 'three'
import { Eye, type Paints } from './eye'

type Any = BufferAttribute | InterleavedBufferAttribute
/** The versions of a shape. For each: how far it is off at most, in the shape's own metres (as many of them as a pixel may cover before one sees it), and where in its list of triangles every square begins; behind the last square lies where it ends. Version 0 is the shape itself. */
export interface Ladder { off: number[]; at: Uint32Array[]; /** A ball round every square: x, y, z, radius. */ balls: Float32Array; /** Of ground: how much it rises towards x and z in every square, at least and at most. */ rise?: Float32Array }
/** What is asked of the versions of a list of triangles. */
interface Asks { /** Its pictures are laid on by uv: they must not slip. */ textured: boolean; /** Each triangle has one shade. */ facets: boolean; /** What lies beside it must go on fitting. */ joined: boolean; /** Not to be cut into squares. */ whole: boolean; ground: boolean; /** Only its shadow is wanted. */ dark: boolean }
/** A list of triangles to make simpler: all of a geometry, one of its groups, or one of the shapes in a batch. */
export interface Wish extends Asks { geo: BufferGeometry; from: number; count: number; /** What else belongs to the same thing. */ beside?: BufferGeometry[] }
type Numbers = Float32Array | Int8Array | Uint8Array | Uint8ClampedArray | Int16Array | Uint16Array | Int32Array | Uint32Array
/** An attribute as it lies in the page: plain numbers, so that a thread can be given a copy. z: how many belong to a corner, step: how many lie from one corner to the next, at: where the first of them is, whole: whole numbers that stand for fractions of 1. */
interface Row { d: Numbers; z: number; step: number; at: number; whole: boolean }
/** The same wish in plain numbers. Of a batch only the corners of this one shape are looked at: from lo on, n of them. */
export interface Job extends Asks { ix?: Uint16Array | Uint32Array | Uint8Array; from: number; count: number; lo: number; n: number; P: Row; parts: { name: string; row: Row; w?: number | number[] }[]; keep?: Uint8Array; beside?: { P: Row; n: number; ix?: Uint16Array | Uint32Array | Uint8Array }[]; /** Its corners have numbers above 65535. */ wide: boolean }
/** The versions; the triangles of all but the first; and the order in which those of the first have to lie if it was cut into squares. */
export interface Made { l: Ladder; more: Uint16Array | Uint32Array; first?: Uint16Array | Uint32Array }

/** Fewer triangles than that are not worth the trouble; more of them are cut into squares of about so many. */
const FEW = 40, LARGE = 3000, SQUARE = 420, /** So many are worked on in one go: some milliseconds on a phone. */ PART = 2400
/** How much one unit of an attribute counts: where it is wrong by so much over some metres, it is as bad as if the shape were off by these metres. geometry.userData.counts = { aWet: 1 } says it for others, or a number for each part of one: { aPart: [255, 1] }. userData.keep: 1 for every corner that has to stay. */
const COUNTS: Record<string, number | number[]> = { normal: 0.45, color: 1, uv: 0, gMat: 1, gSway: 0.5, aWet: 1, aSurf: 1, aPart: [255, 255, 255, 1] }, NEVER = /^(position|tangent|skinIndex|skinWeight|uv[1-9])$/, /** What only colours it. */ PAINT = /^(normal|color|uv|gMat|aWet|aSurf|aPart|aPaint|aDye)$/
export const ready = M.ready.catch(() => {})
export const canThin = () => M.supported

/** Reads out of the page all that is needed for it. apart: as copies, to be given away. */
export function gather(w: Wish, apart = false): Job {
  const g = w.geo, all = g.attributes.position.count, own = g.userData.counts as Record<string, number | number[]> | undefined, keep = g.userData.keep as Uint8Array | undefined, given = g.index?.array as Job['ix'], ix = given?.subarray(w.from, w.from + w.count)
  let lo = w.from, hi = w.from + w.count - 1; if (ix) { lo = Infinity; hi = 0; for (let i = 0; i < ix.length; i++) { const v = ix[i]; if (v < lo) lo = v; if (v > hi) hi = v } } const n = hi - lo + 1, parts: Job['parts'] = []
  for (const [name, a] of Object.entries(g.attributes) as [string, any][]) { if (NEVER.test(name) && !own?.[name] || w.dark && PAINT.test(name) || a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer || a.count !== all || name === 'uv' && !w.textured || name === 'normal' && w.facets) continue; parts.push({ name, row: row(a, lo, n, apart), w: own?.[name] }) }
  const { textured, facets, joined, whole, ground, dark } = w, mine = <T extends Numbers | undefined>(x: T) => (apart ? x?.slice() : x) as T
  return { ix: mine(ix), from: w.from, count: w.count, lo, n, P: row(g.attributes.position as Any, lo, n, apart), parts, keep: mine(keep?.subarray(lo, lo + n)), beside: w.beside?.map((b) => ({ P: row(b.attributes.position as Any, 0, b.attributes.position.count, apart), n: b.attributes.position.count, ix: mine(b.index?.array as Job['ix']) })), wide: all > 65535, textured, facets, joined, whole, ground, dark }
}
/** All that lies in such copies, for the way to a thread. */
export const parcels = (j: Job): ArrayBuffer[] => [j.ix, j.P.d, j.keep, ...j.parts.map((p) => p.row.d), ...(j.beside ?? []).flatMap((b) => [b.ix, b.P.d])].flatMap((x) => x ? [x.buffer as ArrayBuffer] : [])
/** Makes them, in pieces of work of some milliseconds at most; each tells how many triangles it looked at. */
export function* thin(w: Job): Generator<number, Made> {
  const { lo, n, ix, keep } = w, index = new Uint32Array(w.count); for (let i = 0; i < w.count; i++) index[i] = (ix ? ix[i] : w.from + i) - lo
  const P = floats(w.P, n), parts = w.parts.map(({ name, row, w: own }) => { const d = floats(row, n); if (name === 'color') for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(Math.max(0, d[i])); return { d, k: row.z, w: own ?? COUNTS[name] ?? 8 / wide(d), name } }), k = parts.reduce((a, p) => a + p.k, 0); yield n
  const A = new Float32Array(n * k), weights: number[] = []; let o = 0, slip = -1, per = 1; for (const p of parts) { for (let i = 0; i < n; i++) for (let q = 0; q < p.k; q++) A[i * k + o + q] = p.d[i * p.k + q]; if (p.name === 'uv') { slip = o; per = stretched(index, P, p.d) } o += p.k; for (let q = 0; q < p.k; q++) weights.push(typeof p.w === 'number' ? p.w : p.w[q]) }
  const same = weld(index, P, A, k, n), T = w.count / 3, cuts = T > LARGE && !w.whole ? squares(index, P, SQUARE) : null, starts = cuts?.starts ?? Uint32Array.of(0, w.count), S = starts.length - 1, first = cuts ? pick3(index, cuts.order) : index; yield T
  const balls = new Float32Array(S * 4), rise = w.ground ? new Float32Array(S * 4) : undefined; let r = 0; for (let s = 0; s < S; s++) { ball(first, starts[s], starts[s + 1], P, balls, s * 4); if (rise) slopes(first, starts[s], starts[s + 1], P, rise, s * 4); r = Math.max(r, balls[s * 4 + 3]) }
  const L: Ladder = { off: [0], at: [starts], balls, rise }, now: Uint32Array[] = Array.from({ length: S }, (_, s) => same(first.subarray(starts[s], starts[s + 1]))), more: Uint32Array[] = []; let had = w.count, total = 0, off = 0, turn = 0
  const of = (name: string) => parts.find((p) => p.name === name)?.d, eye = w.dark || S > 1 ? null : new Eye(first, { P, N: of('normal'), U: of('uv'), C: of('color'), c: parts.find((p) => p.name === 'color')?.k ?? 3, per } satisfies Paints, balls, w.beside?.map((b) => ({ P: floats(b.P, b.n), ix: b.ix ?? Uint32Array.from({ length: b.n }, (_, i) => i) })))
  // What is worked on part by part: where two parts meet every corner stays, so that no gap opens; and pieces that hang together with nothing else, such as sills and rivets, go when they are smaller than what may be off.
  const place = T > PART || S > 1 ? M.generatePositionRemap(P, 3) : undefined, broad = place && pieces(first, P, place), meet = place && S > 1 ? seams(now, place) : undefined
  // Each version comes from the one before. Their mistakes point here and there, so together they grow like the sides of a triangle, not like their sum.
  for (let e = w.dark ? Math.max(r * 0.0008, Math.min(r * 0.004, 0.008)) /* a pixel of the nearest map covers about a centimetre, however large the shape is */ : r * 0.004; e < r * 0.7 && L.off.length < 8 && had > FEW * 1.5; e *= 2) {
    if (slip >= 0) weights[slip] = weights[slip + 1] = per / (8 * e) /* one pixel of it is as bad as one of the shape where it slips over eight */;
    let count = 0, worst = 0, part = 0; const next: Uint32Array[] = [], step = (ix: Uint32Array, prune: boolean, meet?: Uint8Array) => { const [j, x] = simpler(ix, P, A, k, weights, e, w.joined, prune, keep || meet ? (v) => +!!(keep?.[v] || meet?.[place![v]]) : undefined); worst = Math.max(worst, x); part += ix.length / 3; return j }
    for (let s = 0; s < S; s++) {
      let j = now[s]; if (broad) j = j.filter((_, i) => { const d = broad[now[s][i - i % 3]]; if (d >= e) return true; worst = Math.max(worst, d); return false }); if (j.length <= PART * 3) j = step(j, S === 1, meet)
      else { const { order, starts } = squares(j, P, PART, turn++ % 2 ? 0.36 : 0.5), all = pick3(j, order), l = Array.from({ length: starts.length - 1 }, (_, q) => all.subarray(starts[q], starts[q + 1])), meet = seams(l, place!); for (let q = 0; q < l.length; q++) { l[q] = step(l[q], false, meet); yield part; part = 0 } j = join(l) } // where two parts meet is somewhere else for the next version
      next.push(j); count += j.length; if (part > PART) { yield part; part = 0 }
    } yield part
    if (count > had * 0.8 || !count) continue; off = Math.hypot(off, worst); had = count; const seen = eye ? Math.max(off, r / (yield* eye.same(next[0], r / off))) : off
    while (L.off.length > 1 && L.off[L.off.length - 1] >= seen) { L.off.pop(); total = L.at.pop()![0]; more.length -= S } // this one is simpler, and as good
    L.off.push(seen); const at = new Uint32Array(S + 1); for (let s = 0; s < S; s++) { at[s] = total; total += next[s].length; now[s] = next[s]; more.push(next[s]) } at[S] = total; L.at.push(at)
  }
  const back = (l: Uint32Array) => { const out = w.wide ? new Uint32Array(l.length) : new Uint16Array(l.length); for (let i = 0; i < l.length; i++) out[i] = l[i] + lo; return out }; return { l: L, more: back(join(more)), first: cuts ? back(first) : undefined }
}
/** Is there enough of it? */
export const worth = (corners: number) => corners / 3 >= FEW

const row = (a: Any, from: number, n: number, apart: boolean): Row => { const x = (a as InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as InterleavedBufferAttribute) : undefined, step = x ? x.data.stride : a.itemSize, d = ((x ? x.data.array : (a as BufferAttribute).array) as Numbers).subarray(from * step, (from + n) * step); return { d: apart ? d.slice() : d, z: a.itemSize, step, at: x?.offset ?? 0, whole: a.normalized && !(d instanceof Float32Array) } }
/** What whole numbers are divided by to stand for fractions. */ const PER = (d: Numbers) => 2 ** (d.BYTES_PER_ELEMENT * 8 - +/^Int/.test(d.constructor.name)) - 1
const floats = ({ d, z, step, at, whole }: Row, n: number) => { if (d instanceof Float32Array && step === z) return d.slice(0, n * z); const out = new Float32Array(n * z), per = whole ? 1 / PER(d) : 1; for (let i = 0; i < n; i++) for (let k = 0; k < z; k++) out[i * z + k] = whole ? Math.max(-1, d[i * step + at + k] * per) : d[i * step + at + k]; return out }
const wide = (d: Float32Array) => { let lo = Infinity, hi = -Infinity; for (const x of d) { if (x < lo) lo = x; if (x > hi) hi = x } return Math.max(1e-3, hi - lo) }
const pick3 = (ix: Uint32Array, order?: Uint32Array) => { if (!order) return ix; const to = new Uint32Array(ix.length); for (let i = 0; i < order.length; i++) { const t = order[i] * 3; to[i * 3] = ix[t]; to[i * 3 + 1] = ix[t + 1]; to[i * 3 + 2] = ix[t + 2] } return to }

const join = (l: Uint32Array[]) => { const all = new Uint32Array(l.reduce((n, x) => n + x.length, 0)); let q = 0; for (const x of l) { all.set(x, q); q += x.length } return all }
/** Fewer triangles over the same corners, none farther off than e; and how far they are. Only the corners in use are handed over. */
function simpler(ix: Uint32Array, P: Float32Array, A: Float32Array, k: number, weights: number[], e: number, border: boolean, prune: boolean, keep?: (v: number) => number): [Uint32Array, number] { // border: its edges stay where they are
  if (ix.length < 12) return [ix, 0]; const { local, back } = compact(ix), n = back.length, p = new Float32Array(n * 3), a = new Float32Array(n * k)
  for (let i = 0; i < n; i++) { const b = back[i]; p[i * 3] = P[b * 3]; p[i * 3 + 1] = P[b * 3 + 1]; p[i * 3 + 2] = P[b * 3 + 2]; for (let q = 0; q < k; q++) a[i * k + q] = A[b * k + q] }
  const flags = ['ErrorAbsolute', 'Permissive', ...(border ? ['LockBorder'] : []), ...(prune ? ['Prune'] : [])] as any, [out, off] = M.simplifyWithAttributes(local, p, 3, a, k, weights, keep ? Uint8Array.from(back, keep) : null, 0, e, flags)
  for (let i = 0; i < out.length; i++) out[i] = back[out[i]]; return [out, off]
}
let known = new Int32Array(0)
/** Numbers for only those corners that a list uses. */
function compact(ix: Uint32Array) { let top = 0; for (const v of ix) if (v > top) top = v; if (known.length <= top) known = new Int32Array(top * 2 + 1).fill(-1); const local = new Uint32Array(ix.length), back: number[] = []; for (let i = 0; i < ix.length; i++) { const v = ix[i]; if (known[v] < 0) { known[v] = back.length; back.push(v) } local[i] = known[v] } for (const v of back) known[v] = -1; return { local, back } }

/** How wide the piece is that a corner belongs to: all that hangs together with it. place: the first corner that stands at the same place. */
function pieces(ix: Uint32Array, P: Float32Array, place: Uint32Array): Float32Array {
  const n = place.length, up = place.slice(), root = (v: number) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v }, box = new Float32Array(n * 6).fill(-Infinity), broad = new Float32Array(n)
  for (let i = 0; i < ix.length; i += 3) for (let k = 1; k < 3; k++) { const a = root(ix[i]), b = root(ix[i + k]); if (a !== b) up[b] = a }
  for (const v of ix) { const r = root(v) * 6; for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; if (x > box[r + k]) box[r + k] = x; if (-x > box[r + 3 + k]) box[r + 3 + k] = -x } }
  for (const v of ix) { const o = root(v), r = o * 6, p = v * 3; broad[o] = Math.max(broad[o], 2 * Math.hypot(P[p] - (box[r] - box[r + 3]) / 2, P[p + 1] - (box[r + 1] - box[r + 4]) / 2, P[p + 2] - (box[r + 2] - box[r + 5]) / 2)) }
  for (const v of ix) broad[v] = broad[root(v)]; return broad
}
/** The places that belong to more than one of these lists. */
function seams(lists: Uint32Array[], place: Uint32Array): Uint8Array {
  const of = new Int32Array(place.length).fill(-1), meet = new Uint8Array(place.length); lists.forEach((l, q) => { for (const v of l) { const p = place[v]; if (of[p] < 0) of[p] = q; else if (of[p] !== q) meet[p] = 1 } }); return meet
}
/** Corners that are alike in everything count as one, or nothing could be joined across them. */
function weld(index: Uint32Array, P: Float32Array, A: Float32Array, k: number, n: number) {
  const size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1), one = new Int32Array(n).fill(-1), p = new Int32Array(P.buffer), a = new Int32Array(A.buffer); for (let i = 0; i < P.length; i++) P[i] += 0; for (let i = 0; i < A.length; i++) A[i] += 0 // no number is less than nothing by a hair
  for (const v of index) {
    if (one[v] >= 0) continue; let h = 17; for (let q = 0; q < 3; q++) h = Math.imul(h ^ p[v * 3 + q], 0x9e3779b1); for (let q = 0; q < k; q++) h = Math.imul(h ^ a[v * k + q], 0x85ebca6b); h = (h ^ h >>> 15) & size - 1
    for (;; h = h + 1 & size - 1) { const w = table[h]; if (w < 0) { table[h] = one[v] = v; break } let alike = true; for (let q = 0; alike && q < 3; q++) alike = p[v * 3 + q] === p[w * 3 + q]; for (let q = 0; alike && q < k; q++) alike = a[v * k + q] === a[w * k + q]; if (alike) { one[v] = w; break } }
  }
  return (ix: Uint32Array) => ix.map((v) => one[v])
}
/** Cuts triangles into squares of neighbours. */
function squares(ix: Uint32Array, P: Float32Array, most: number, share = 0.5) {
  const n = ix.length / 3, C = new Float32Array(n * 3); for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) C[t * 3 + k] = (P[ix[t * 3] * 3 + k] + P[ix[t * 3 + 1] * 3 + k] + P[ix[t * 3 + 2] * 3 + k]) / 3
  const { order, starts } = cluster(C, n, most, share); return { order, starts: starts.map((x) => x * 3) }
}
/** How many metres one unit of uv covers. */
function stretched(ix: Uint32Array, P: Float32Array, U: Float32Array) {
  let wide = 0, flat = 0; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], u = P[b * 3] - P[a * 3], v = P[b * 3 + 1] - P[a * 3 + 1], w = P[b * 3 + 2] - P[a * 3 + 2], x = P[c * 3] - P[a * 3], y = P[c * 3 + 1] - P[a * 3 + 1], z = P[c * 3 + 2] - P[a * 3 + 2]; wide += Math.hypot(v * z - w * y, w * x - u * z, u * y - v * x); flat += Math.abs((U[b * 2] - U[a * 2]) * (U[c * 2 + 1] - U[a * 2 + 1]) - (U[b * 2 + 1] - U[a * 2 + 1]) * (U[c * 2] - U[a * 2])) }
  return Math.sqrt(wide / Math.max(flat, 1e-9))
}
/** Puts n places into an order in which neighbours come one after the other, in lists of at most so many: always cut across the longer side, about in the middle, or where so large a share lies on one side. */
export function cluster(C: Float32Array, n: number, most: number, share = 0.5): { order: Uint32Array; starts: Uint32Array } {
  const order = Uint32Array.from({ length: n }, (_, i) => i), starts = [0], bins = new Uint32Array(64); const cut = (from: number, to: number) => {
    if (to - from <= most) { starts.push(to); return } const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { const c = C[order[i] * 3 + k]; if (c < lo[k]) lo[k] = c; if (c > hi[k]) hi[k] = c }
    const long = hi.map((x, k) => x - lo[k]), axis = long.indexOf(Math.max(...long)), per = 63.99 / (long[axis] || 1), half = (to - from) * share; bins.fill(0); for (let i = from; i < to; i++) bins[(C[order[i] * 3 + axis] - lo[axis]) * per | 0]++
    let b = 0; for (let sum = bins[0]; sum < half && b < 62;) sum += bins[++b]; let i = from, j = to - 1; while (i <= j) { if ((C[order[i] * 3 + axis] - lo[axis]) * per < b + 1) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t } }
    if (i === from || i === to) i = from + to >> 1; cut(from, i); cut(i, to)
  }; if (n) cut(0, n); return { order, starts: Uint32Array.from(starts) }
}
/** Measures the squares of a shape again whose corners have moved: all of them, or those with corners in these stretches. */
export function remeasure(l: Ladder & { first?: ArrayLike<number>; /** The lowest and the highest corner of every square: most are far from what has moved. */ ends?: Uint32Array }, a: Any, where?: number[][]) {
  const P = floats(row(a, 0, a.count, false), a.count), ix = l.first!, at = l.at[0], S = at.length - 1; let { ends } = l; if (where && !ends) { l.ends = ends = new Uint32Array(S * 2); for (let s = 0; s < S; s++) { let lo = Infinity, hi = 0; for (let i = at[s]; i < at[s + 1]; i++) { const v = ix[i]; if (v < lo) lo = v; if (v > hi) hi = v } ends[s * 2] = lo; ends[s * 2 + 1] = hi } }
  for (let s = 0; s < S; s++) {
    if (where) { let hit = false; for (const [from, to] of where) { if (ends![s * 2] >= to || ends![s * 2 + 1] < from) continue; for (let i = at[s]; !hit && i < at[s + 1]; i++) hit = ix[i] >= from && ix[i] < to; if (hit) break } if (!hit) continue }
    ball(ix, at[s], at[s + 1], P, l.balls, s * 4); if (l.rise) slopes(ix, at[s], at[s + 1], P, l.rise, s * 4)
  }
}
function ball(ix: ArrayLike<number>, from: number, to: number, P: Float32Array, out: Float32Array, o: number) {
  let a = Infinity, b = Infinity, c = Infinity, A = -Infinity, B = -Infinity, C = -Infinity, r = 0; for (let i = from; i < to; i++) { const v = ix[i] * 3, x = P[v], y = P[v + 1], z = P[v + 2]; if (x < a) a = x; if (x > A) A = x; if (y < b) b = y; if (y > B) B = y; if (z < c) c = z; if (z > C) C = z }
  const x = (a + A) / 2, y = (b + B) / 2, z = (c + C) / 2; for (let i = from; i < to; i++) { const v = ix[i] * 3; r = Math.max(r, (P[v] - x) ** 2 + (P[v + 1] - y) ** 2 + (P[v + 2] - z) ** 2) } out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = Math.sqrt(r)
}
/** How much its triangles rise towards x and z, at least and at most. */
function slopes(ix: ArrayLike<number>, from: number, to: number, P: Float32Array, out: Float32Array, o: number) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = from; i < to; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (Math.abs(ny) < 1e-12) { if (Math.hypot(nx, nz) < 1e-12) continue; x0 = z0 = -1e9; x1 = z1 = 1e9; break }
    const gx = -nx / ny, gz = -nz / ny; if (gx < x0) x0 = gx; if (gx > x1) x1 = gx; if (gz < z0) z0 = gz; if (gz > z1) z1 = gz
  } out[o] = x0; out[o + 1] = x1; out[o + 2] = z0; out[o + 3] = z1
}
