// Geometry on the graphics card. Places lie in a buffer of their own, because shadows need nothing else; all that never changes about a corner goes into a second one, in few bytes. How it is written there
// hangs on the names alone, never on the numbers: a card has to translate a shader anew for every way in which corners can lie, and what a player sees of that is a longer first start.
// Whatever changes before somebody plays keeps a buffer to itself. What changes later for the first time is written where it lies: in a buffer of its own it would need another shader, and be gone until that is there.
import { DynamicDrawUsage, IntType, UnsignedIntType, type BufferAttribute, type BufferGeometry, type InterleavedBuffer, type InterleavedBufferAttribute } from 'three'
import { aside, helped } from '../core/aside'
import { numbers, type Any } from '../core/corners'
import { fail, warn } from '../core/errors'
import { stamp } from './pictures'
import { canThin, gather, parcels, ready, remeasure, thin, worth, type Job, type Ladder, type Made, type Wish } from './thin'
import type { Attr } from './wgsl'

interface Field { format: GPUVertexFormat; offset: number }
/** One buffer with the numbers of every corner, or of every copy. */
export interface Stream { buffer: GPUBuffer; stride: number; step: GPUVertexStepMode; fields: Map<string, Field>; /** Where in it the first copy lies, in bytes. */ start: number }
export interface Shape { streams: Stream[]; index?: GPUBuffer; indexFormat: GPUIndexFormat; /** Corners to draw: of the index, or of the places. */ count: number; /** Another number whenever its buffers are others. */ stamp: number; /** Is it drawn in batches? */ copied?: boolean; /** The triangles of its simpler versions. */ thin?: GPUBuffer; thinFormat: GPUIndexFormat }
/** The simpler versions of a shape or of a part of it, and where in its two lists of triangles they begin. */
export interface Rungs extends Ladder { from: number; base: number; /** Its corners lie between these two. */ lo: number; hi: number; /** Its triangles square by square, if it was cut. */ first?: Uint16Array | Uint32Array; /** Its squares have been measured since somebody last asked. */ fresh?: boolean; textured: boolean; facets?: boolean }
/** What thin.ts wants to know of it: see Wish there. */
export interface Thinned { textured: boolean; /** Each triangle has one shade, whatever its corners say. */ facets?: boolean; ground?: boolean; /** It is one of the shapes in a batch: nothing cuts it, or joins it to what lies beside it. */ whole?: boolean; /** For the maps of shadows. */ dark?: boolean; beside?: BufferGeometry[] }
interface Asked extends Thinned { from: number; count: number; /** How many triangles have been drawn that a simpler version might have saved, in how many pictures, and which was the last. */ load: number; times: number; last: number }
/** What its corners wear may still be in the making, while a thread is at work on it: render/late.ts. It is drawn as far as it is known, and written once more when it has another version. */
interface Coming { draft?(): BufferAttribute | undefined; settle(all: boolean): void }
interface Kept extends Shape { frame: number; /** For the whole of it (-1), for a group or for a shape in a batch: twice that number, and one more for shadows. */ rungs?: Map<number, Rungs>; /** Those that somebody would like to have. */ wishes: Map<number, Asked>; /** When its places last changed. */ quiet: number; used: number; /** Its triangles lie in squares, not as in its index. */ cut?: boolean; watch: { name: string; a: Any; version: number; own?: Own; /** What was written is not all of it. */ draft?: boolean }[]; pack?: { ids: string; buffer: GPUBuffer }; ix: unknown; ixVersion: number; lines?: Lines; /** A line through all corners, and one that comes back to the first. */ line?: Lines; ring?: Lines }
/** An index of single stretches, two corners each. strip: they follow each other, so that n corners have n - 1 of them. */
export interface Lines { buffer: GPUBuffer; count: number; strip?: boolean }
interface Own { stream: Stream; version: number; /** How many geometries hold it. */ users: number; of: BufferAttribute | InterleavedBuffer; size: number; /** So many corners it has to reach for. */ room: number; /** The recording that asked for it last. */ seen: number }

const isWhole = (name: string, a: any) => name === 'skinIndex' || a.gpuType === IntType || a.gpuType === UnsignedIntType
/** How an attribute can be sent just as it lies in memory. Nothing if the card does not know such numbers. */
function plain(name: string, a: Any): GPUVertexFormat | undefined {
  const x = a as any, T = x.array ?? x.data.array, n = a.itemSize, whole = isWhole(name, x), many = n > 1 ? `x${n}` : ''
  if (n > 4) return; if (T instanceof Float32Array) return `float32${many}` as GPUVertexFormat
  if (T instanceof Uint32Array || T instanceof Int32Array) return whole ? `${T instanceof Uint32Array ? 'u' : 's'}int32${many}` as GPUVertexFormat : undefined
  const wide = T instanceof Uint16Array || T instanceof Int16Array ? 16 : T instanceof Uint8Array || T instanceof Int8Array || T instanceof Uint8ClampedArray ? 8 : 0; if (!wide || (n !== 4 && !(n === 2 && wide === 16)) || !(whole || a.normalized)) return
  const signed = T instanceof Int16Array || T instanceof Int8Array; return `${whole ? signed ? 's' : 'u' : signed ? 'sn' : 'un'}${whole ? 'int' : 'orm'}${wide}x${n}` as GPUVertexFormat
}
const SIZE = (f: string) => { const m = /(\d+)(?:x(\d))?$/.exec(f)!; return +m[1] / 8 * +(m[2] ?? 1) }
/** The smallest way to write an attribute that nobody will see. */
function small(name: string, a: Any): GPUVertexFormat {
  const n = a.itemSize; if (isWhole(name, a)) return plain(name, a) ?? 'uint16x4'
  if (name === 'normal' || name === 'tangent') return 'snorm16x4'
  const p = plain(name, a); if (p && !p.startsWith('float')) return p
  if (n === 2 && name.startsWith('uv')) return 'float32x2'
  if (n > 1 && (name === 'color' || name === 'skinWeight')) {
    const r = numbers(a, 0, a.count), most = r?.by || 1; let ok = true
    if (r) { const { S, span } = r; for (let i = 0, p = r.p; ok && i < a.count; i++, p += span) for (let k = 0; k < n; k++) if (S[p + k] < 0 || S[p + k] > most) ok = false } else for (let i = 0; ok && i < a.count; i++) for (let k = 0; k < n; k++) { const v = a.getComponent(i, k); if (v < 0 || v > 1) ok = false }
    if (ok) return 'unorm16x4' }
  return (n > 1 ? `float32x${n}` : 'float32') as GPUVertexFormat
}
/** Writes an attribute into packed corners: all of it, or so many from one on. */
function write(name: string, a: Any, f: GPUVertexFormat, to: ArrayBuffer, offset: number, stride: number, from = 0, count = a.count) {
  const n = a.itemSize, wide = /32/.test(f) ? 4 : /16/.test(f) ? 2 : 1, full = +(/x(\d)$/.exec(f)?.[1] ?? 1), scale = f.startsWith('unorm') ? wide === 2 ? 65535 : 255 : f.startsWith('snorm') ? wide === 2 ? 32767 : 127 : 0, step = stride / wide, at = offset / wide
  const way = f.startsWith('snorm') && (name === 'normal' || name === 'tangent'); if (!way && plain(name, a) === f && copy(a, wide * full, to, offset, stride, from, count)) return
  const T: any = f.startsWith('float') ? Float32Array : (f.startsWith('s') ? [Int8Array, Int16Array, 0, Int32Array] : [Uint8Array, Uint16Array, 0, Uint32Array])[wide - 1], d = new T(to), r = numbers(a, from, count)
  if (r) {
    const { S, span } = r, by = r.by || 1, lo = r.by ? -1 : -Infinity; let p = r.p, o = at
    if (way && n > 2 && full === 4) for (let i = 0, low = lo * by; i < count; i++, p += span, o += step) { // of a normal only its direction counts, and here is no room for one that is longer than 1
      const x = Math.max(S[p], low), y = Math.max(S[p + 1], low), z = Math.max(S[p + 2], low), q = x * x + y * y + z * z; d[o + 3] = n > 3 ? Math.round(Math.max(S[p + 3] / by, lo) * scale) : scale; if (!(q > 0)) { d[o] = d[o + 1] = d[o + 2] = 0; continue }
      const l = scale / Math.sqrt(q), up = scale + 1.5; d[o] = (x * l + up | 0) - scale - 1; d[o + 1] = (y * l + up | 0) - scale - 1; d[o + 2] = (z * l + up | 0) - scale - 1 // Math.round() takes three times as long
    } else if (f === 'unorm16x4' && n === 3) for (let i = 0, m = scale / by; i < count; i++, p += span, o += step) { d[o] = Math.round(S[p] * m); d[o + 1] = Math.round(S[p + 1] * m); d[o + 2] = Math.round(S[p + 2] * m); d[o + 3] = scale }
    else if (scale) for (let i = 0; i < count; i++, p += span, o += step) for (let k = 0; k < full; k++) d[o + k] = Math.round((k < n ? Math.max(S[p + k] / by, lo) : k === 3 ? 1 : 0) * scale)
    else for (let i = 0; i < count; i++, p += span, o += step) for (let k = 0; k < full; k++) d[o + k] = k < n ? Math.max(S[p + k] / by, lo) : k === 3 ? 1 : 0
    return
  }
  for (let i = from, m = from + count, o = at; i < m; i++, o += step) {
    const l = way ? 1 / (Math.hypot(a.getX(i), a.getY(i), a.getZ(i)) || 1) : 1
    for (let k = 0; k < full; k++) { const v = k < n ? a.getComponent(i, k) : k === 3 ? 1 : 0; d[o + k] = scale ? Math.round((k < 3 ? v * l : v) * scale) : v }
  }
}
/** What lies in memory as the card wants it is taken over in steps of four bytes. False if it does not lie at such steps. */
function copy(a: Any, bytes: number, to: ArrayBuffer, offset: number, stride: number, from: number, count: number): boolean {
  const x = a as any, data = x.isInterleavedBufferAttribute ? x.data : x, T = data.array as Uint8Array, e = T.BYTES_PER_ELEMENT, span = (data === x ? a.itemSize : data.stride) * e, first = T.byteOffset + (data === x ? 0 : x.offset * e) + from * span; if ((bytes | offset | stride | span | first) & 3) return false
  const words = count && ((count - 1) * span + bytes) >> 2; if (first + words * 4 > T.buffer.byteLength) return false; const S = new Uint32Array(T.buffer, first, words), D = new Uint32Array(to), n = bytes / 4, u = span / 4, v = stride / 4; let p = 0, o = offset / 4
  if (n === 1) for (let i = 0; i < count; i++, p += u, o += v) D[o] = S[p]
  else if (n === 2) for (let i = 0; i < count; i++, p += u, o += v) { D[o] = S[p]; D[o + 1] = S[p + 1] }
  else if (n === 3) for (let i = 0; i < count; i++, p += u, o += v) { D[o] = S[p]; D[o + 1] = S[p + 1]; D[o + 2] = S[p + 2] }
  else for (let i = 0; i < count; i++, p += u, o += v) for (let k = 0; k < n; k++) D[o + k] = S[p + k]
  return true
}

/** So many corners are written at a time where nobody waits for them. */
const PART = 4096
/** How many corners a geometry has. */
const many = (g: BufferGeometry) => { const A = g.attributes; if (A.position) return A.position.count; for (const k in A) if (!(A[k] as any).isInstancedBufferAttribute && !(A[k] as any).data?.isInstancedInterleavedBuffer) return A[k].count; return 0 }

export class Shapes {
  private held = new WeakMap<BufferGeometry, Kept>(); private owns = new WeakMap<object, Own>(); /** @internal */ frame = 0; /** Lists that belong to no geometry: the places and colours of copies. */ private readonly loose = new Set<Own>(); private readonly told = new WeakSet<BufferGeometry>()
  /** How many geometries are on the card. */ kept = 0; /** A picture that somebody keeps shows everything as it will be. */ whole = false
  /** Somebody only wants to know how corners lie, as for a shader. What is in them is written when they are first drawn, or before that, a little with every picture: see settle(). */ asking = false
  private readonly owing = new Map<Kept, Generator<void>>(); private readonly coming = new Set<BufferGeometry>()
  /** Something will take these shapes in a moment, such as its other levels of detail: they are on the card by then. */ expect(...all: BufferGeometry[]) { for (const g of all) if (!this.held.has(g)) this.coming.add(g) }
  /** The scene in which they would have come is over. */ leave() { this.coming.clear() }
  /** 0, 1, 2, 3 …: a number per copy that is the same for all copies of a thing, taken with a stride of nothing. */ private count?: GPUBuffer; private counted = 0
  constructor(public device: GPUDevice, private later: (x: { destroy(): void }) => void, private here: (b: GPUBuffer) => GPUBuffer, /** Does somebody play just now? */ private live: () => boolean) {}
  /** Begins anew on another device: every geometry is sent when it is next drawn. */
  start(device: GPUDevice) { this.device = device; this.held = new WeakMap(); this.owns = new WeakMap(); this.count = undefined; this.counted = this.kept = 0; this.wanted.clear(); this.away.clear(); this.task = undefined; this.loose.clear(); this.owing.clear(); this.coming.clear(); this.turn++ /* whoever remembers simpler versions means buffers of the old one */ }
  private buffer(size: number, usage: number, label: string) { return this.device.createBuffer({ label, size: Math.max(16, Math.ceil(size / 4) * 4), usage: usage | GPUBufferUsage.COPY_DST }) }
  private put(b: GPUBuffer, at: number, d: ArrayBufferView, from = 0, n = d.byteLength) {
    const whole = Math.floor(n / 4) * 4; if (whole) this.device.queue.writeBuffer(b, at, d.buffer as ArrayBuffer, d.byteOffset + from, whole)
    if (whole < n) { const rest = new Uint8Array(4); rest.set(new Uint8Array(d.buffer, d.byteOffset + from + whole, n - whole)); this.device.queue.writeBuffer(b, at + whole, rest) }
  }
  /** An attribute, or some that share a buffer already, sent as they are. An InstancedInterleavedBuffer whose onCard is a buffer that the card fills by itself (work.ts) is not sent at all; start: from which copy on it is read. */
  own(name: string, a: Any, /** It has to reach for so many corners. */ corners = 0): Own {
    const x = a as any, mixed = !!x.isInterleavedBufferAttribute, f = plain(name, a), together = mixed && !!f && (x.data.usage === DynamicDrawUsage || x.data.version > 1 || x.data.isInstancedInterleavedBuffer) /* what never changes gets a buffer that holds nothing else */
    const of: any = together ? x.data : a, version: number = mixed ? x.data.version : x.version, copies = !!(x.data?.isInstancedInterleavedBuffer || of.isInstancedBufferAttribute); let o = this.owns.get(of)
    if (of.onCard) { const each = of.array.BYTES_PER_ELEMENT, stride = of.stride * each; if (!o) this.owns.set(of, o = { stream: { buffer: this.here(of.onCard), stride, step: 'instance', fields: new Map(), start: (of.start ?? 0) * stride }, version, users: 0, of, size: 0, room: 0, seen: 0 }); o.stream.fields.set(name, { format: f!, offset: x.offset * each }); return o }
    const wide = of.itemSize === 16 && !mixed, src: ArrayBufferView = of.array, straight = together || !mixed && (wide || !!f), stride = together ? of.stride * of.array.BYTES_PER_ELEMENT : wide ? 64 : f && !mixed ? SIZE(f) : 4 * Math.min(4, a.itemSize), room = Math.max(corners, o?.room ?? +copies /* one is drawn to try a shader on */), size = Math.max(straight ? src.byteLength : a.count * stride, room * stride)
    if (!o) { this.owns.set(of, o = { stream: undefined!, version: -1, users: 0, of, size: -1, room, seen: 0 }); this.loose.add(o) } o.seen = this.frame
    if (o.size !== size) { if (o.stream) this.later(o.stream.buffer); Object.assign(o, { stream: { buffer: this.buffer(size, GPUBufferUsage.VERTEX, name), stride, step: copies ? 'instance' : 'vertex', fields: new Map(), start: 0 }, version: -1, size, room }) }
    if (o.version !== version) {
      const ranges = of.updateRanges as { start: number; count: number }[] | undefined
      if (!straight) { const b = new Float32Array(a.count * Math.min(4, a.itemSize)); write(name, a, (a.itemSize > 1 ? `float32x${a.itemSize}` : 'float32') as GPUVertexFormat, b.buffer, 0, stride); this.put(o.stream.buffer, 0, b) }
      else if (ranges?.length && o.version >= 0) { const e = of.array.BYTES_PER_ELEMENT; for (const r of ranges) { const from = Math.floor(r.start * e / 4) * 4, to = Math.min(src.byteLength, Math.ceil((r.start + r.count) * e / 4) * 4); if (to > from) this.put(o.stream.buffer, from, src, from, to - from) } }
      else this.put(o.stream.buffer, 0, src)
      of.clearUpdateRanges?.(); of.onUploadCallback?.(); o.version = version
    }
    if (wide) for (let i = 0; i < 4; i++) o.stream.fields.set(`im${i}`, { format: 'float32x4', offset: i * 16 })
    else o.stream.fields.set(name, { format: straight && f ? f : (a.itemSize > 1 ? `float32x${a.itemSize}` : 'float32') as GPUVertexFormat, offset: together ? x.offset * of.array.BYTES_PER_ELEMENT : 0 })
    return o
  }
  /** The buffers of a geometry, up to date. Costs next to nothing when nothing has changed. batch: what is new in it is another shape, not something that moves. */
  use(g: BufferGeometry, batch = false): Shape {
    let k = this.held.get(g); if (k && this.owing.size && !this.asking) this.pay(k); if (k && k.frame === this.frame) return k
    if (k) {
      if (this.whole) for (const w of k.watch) if (w.draft) (w.a as unknown as Coming).settle(true)
      let n = 0; for (const _ in g.attributes) n++; let same = k.ix === g.index && k.watch.length === n; for (const w of k.watch) { if (!same) break; const a = g.attributes[w.name] as any; if (a !== w.a) same = false; else { const v = a.isInterleavedBufferAttribute ? a.data.version : a.version; if (v !== w.version) if (this.pay(k), w.own) { w.version = v; if (w.name === 'position') this.shaken(k, g, (a.data ?? a).updateRanges, a.data ? a.data.stride : 3); if (!k.streams.includes(this.own(w.name, a).stream)) same = false } else if ((batch || w.draft || !a.isInterleavedBufferAttribute && this.live() /* in a buffer of its own it would need another shader, and be gone from the picture until that is there */) && this.add(g, k, w)) w.version = v; else { (a.data ?? a).usage = DynamicDrawUsage; same = false } } }
      if (same) { if (g.index && g.index.version !== k.ixVersion) this.index(g, k); k.frame = this.frame; return k }
    }
    return this.build(g, k)
  }
  private pay(k: Kept) { const run = this.owing.get(k); if (!run) return; while (!run.next().done); this.owing.delete(k) }
  /** Writes some of what has only been asked for so far, for so many milliseconds. */
  settle(ms: number) {
    const end = performance.now() + ms; do {
      const [k, run] = this.owing.entries().next().value ?? []; if (k) { if (run!.next().done) this.owing.delete(k); continue }
      const [g] = this.coming; if (!g) return; this.coming.delete(g); this.asking = true; try { this.use(g) } finally { this.asking = false }
    } while (performance.now() < end)
  }
  /** An attribute as it can be written now. */ private asIs(a: Any, w?: Kept['watch'][0]): Any { const d = this.whole ? undefined : (a as Partial<Coming>).draft?.(); if (w) w.draft = !!d; return d ?? a }
  /** Writes corners that are new or have changed to where they lie, or where a batch left room for them. All others lie as before, so nothing drawn from it needs another shader. False if the new numbers do not fit in. */
  private add(g: BufferGeometry, k: Kept, w: Kept['watch'][0]): boolean {
    const { name } = w, a = w.a as BufferAttribute, s = k.streams.find((x) => x.fields.has(name))!, z = a.itemSize, { format } = s.fields.get(name)!; if (!format.startsWith('float') /* there everything fits in */ && small(name, this.asIs(a, w)) !== format) return false
    for (const r of a.updateRanges.length ? a.updateRanges : [{ start: 0, count: a.count * z }]) {
      const from = Math.floor(r.start / z), n = Math.ceil((r.start + r.count) / z) - from, size = n * s.stride; if (this.sheet.byteLength < size) this.sheet = new ArrayBuffer(Math.ceil(size / 4096) * 4096); const to = this.sheet, bytes = new Uint8Array(to, 0, size).fill(0)
      for (const [x, f] of s.fields) { const b = this.asIs(g.attributes[x] as Any, k.watch.find((w) => w.name === x)); write(x, b, f.format, to, f.offset, s.stride, from, Math.max(0, Math.min(n, b.count - from))) } this.put(s.buffer, s.start + from * s.stride, bytes)
    }
    a.clearUpdateRanges(); return true
  }
  /** What changes is put together here. */ private sheet = new ArrayBuffer(0)
  private build(g: BufferGeometry, old?: Kept): Kept {
    if (old) this.free(old); else { this.kept++; const gone = () => { g.removeEventListener('dispose', gone); const k = this.held.get(g); if (k) { this.kept--; if (k.rungs) this.turn++; this.free(k); if (k.index) this.later(k.index); if (k.thin) this.later(k.thin); for (const x of [k.lines, k.line, k.ring]) if (x) this.later(x.buffer); this.wanted.delete(g); if (this.task?.g === g) this.task = undefined; this.held.delete(g) } }; g.addEventListener('dispose', gone) }
    const k: Kept = { streams: [], indexFormat: 'uint16', count: 0, stamp: stamp(), frame: this.frame, watch: [], ix: undefined, ixVersion: -1, index: old?.index, lines: undefined, thinFormat: 'uint16', wishes: new Map(), quiet: old ? this.frame : -1e9, used: 0 }; if (old) for (const x of [old.lines, old.line, old.ring]) if (x) this.later(x.buffer); this.held.set(g, k)
    const n = many(g), still: [string, Any][] = [], before = (name: string) => old?.watch.find((w) => w.name === name)
    for (const [name, a] of Object.entries(g.attributes) as [string, any][]) {
      const of = a.isInterleavedBufferAttribute ? a.data : a, w: Kept['watch'][0] = { name, a, version: of.version }; k.watch.push(w)
      // Places alone, and all that belongs to copies or has changed since it was first drawn; the rest is packed.
      const was = before(name), moves = !!was && (!!was.own || was.a === a && was.version !== of.version), copies = of.isInstancedInterleavedBuffer || of.isInstancedBufferAttribute, few = !copies && a.count < n
      if (few && !this.told.has(g)) { this.told.add(g); warn(`A geometry${g.name && ` ("${g.name}")`} has ${n} corners, but its "${name}" only ${a.count}.`, `The others get zeros. Give every corner its own: ${n * a.itemSize} numbers.`) } // a card draws nothing at all of a picture in which somebody reads beyond the end of a list
      if (name === 'position' || copies || of.usage === DynamicDrawUsage || moves || a.count !== n && !few || a.itemSize > 4) this.hold(k, w.own = this.own(name, a, few ? n : 0)); else still.push([name, this.asIs(a, w)])
    }
    if (still.length === 1 && plain(...still[0]) === small(...still[0])) { const w = k.watch.find((w) => w.name === still[0][0])!; w.draft = false; this.hold(k, w.own = this.own(w.name, w.a, n)) }
    else if (still.length) {
      // What most shapes have lies in regions of its own, so that it lies alike in all of them, whatever else they have; the rest of it beside each other behind that.
      const groups = [['normal'], ['uv'], ['skinIndex', 'skinWeight']].map((names) => still.filter(([x]) => names.includes(x))), rest = still.filter((x) => !groups.some((l) => l.includes(x))).sort(([a], [b]) => a < b ? -1 : 1); let size = 0
      const regions = [...groups, rest].filter((l) => l.length).map((list) => {
        let stride = 0; const fields = new Map<string, Field>(); for (const [name, a] of list) { const format = small(name, a); fields.set(name, { format, offset: stride }); stride += Math.max(4, Math.ceil(SIZE(format) / 4) * 4) } const start = size; size += n * stride; return { list, stride, fields, start }
      })
      const buffer = this.buffer(size, GPUBufferUsage.VERTEX, g.name || 'corners'), put = (to: ArrayBuffer) => this.put(buffer, 0, new Uint8Array(to)); k.pack = { ids: '', buffer }
      this.owing.set(k, (function* () {
        const to = new ArrayBuffer(size); for (const r of regions) for (const [name, a] of r.list) { const f = r.fields.get(name)!, all = Math.min(n, a.count); for (let i = 0; i < all; i += PART) { write(name, a, f.format, to, r.start + f.offset + i * r.stride, r.stride, i, Math.min(PART, all - i)); yield } (a as any).onUploadCallback?.() } put(to)
      })()); if (!this.asking || k.watch.some((w) => w.draft)) this.pay(k)
      for (const { stride, fields, start } of regions) k.streams.push({ buffer, stride, step: 'vertex', fields, start })
    }
    // Its simpler versions go on if only what its corners wear has become another one.
    const places = before('position'); if (old?.rungs && old.ix === g.index && old.ixVersion === (g.index?.version ?? -1) && places?.a === g.attributes.position && places.version === (g.attributes.position as any).version) { const { rungs, thin, thinFormat, used, index, indexFormat, count, cut, ix, ixVersion, wishes, quiet } = old; Object.assign(k, { rungs, thin, thinFormat, used, index, indexFormat, count, cut, ix, ixVersion, wishes, quiet }); return k }
    if (old) this.shaken(old, g); this.index(g, k); return k
  }
  private index(g: BufferGeometry, k: Kept) {
    if (k.cut) { k.rungs = undefined; k.cut = false; k.used = 0; this.turn++ } const ix = g.index; k.ix = ix; if (!ix) { if (k.index) this.later(k.index); k.index = undefined; k.count = many(g); return }
    const a = ix.array as any, d: Uint16Array | Uint32Array = a instanceof Uint32Array || a instanceof Uint16Array ? a : a.length && many(g) > 65535 ? new Uint32Array(a) : new Uint16Array(a), ranges = (ix as any).updateRanges as { start: number; count: number }[]
    if (!k.index || k.index.size < d.byteLength) { if (k.index) this.later(k.index); k.index = this.buffer(d.byteLength, GPUBufferUsage.INDEX, 'index'); k.stamp = stamp(); k.ixVersion = -1 }
    if (ranges?.length && k.ixVersion >= 0 && d === a) for (const r of ranges) { const e = d.BYTES_PER_ELEMENT, from = Math.floor(r.start * e / 4) * 4, to = Math.min(d.byteLength, Math.ceil((r.start + r.count) * e / 4) * 4); if (to > from) this.put(k.index, from, d, from, to - from) } else this.put(k.index, 0, d)
    ;(ix as any).clearUpdateRanges?.(); (ix as any).onUploadCallback?.(); k.ixVersion = ix.version; k.indexFormat = d instanceof Uint32Array ? 'uint32' : 'uint16'; k.count = ix.count
  }
  private hold(k: Kept, o: Own) { if (k.streams.includes(o.stream)) return; k.streams.push(o.stream); o.users++; this.loose.delete(o) }
  private free(k: Kept) { this.owing.delete(k); for (const o of new Set(k.watch.map((w) => w.own))) if (o && --o.users <= 0) { if (!(o.of as any).onCard /* that one belongs to whoever has the card fill it */) this.later(o.stream.buffer); this.owns.delete(o.of) } if (k.pack) this.later(k.pack.buffer); k.pack = undefined }
  // ---- simpler versions: see thin.ts ----
  /** Another number whenever there are other simpler versions of some shape. */ turn = 0
  private readonly wanted = new Set<BufferGeometry>(); private task?: { g: BufferGeometry; run: Generator<number> }
  /** What there is of a shape, or of a part of it: a group, or a shape in a batch. The first time it only notes that somebody would like to have it; drawn: how many triangles of it have just been drawn, in so many pictures. */
  rungs(g: BufferGeometry, shape: Shape, part: number, from: number, count: number, drawn: number, as: Thinned, pictures = 1): Rungs | undefined {
    const k = shape as Kept, key = part * 2 + +!!as.dark, r = k.rungs?.get(key); if (r && r.from === from && (as.dark || (r.textured || !as.textured) && (as.facets || !r.facets)) && !(k.wishes.size && k.wishes.has(key))) return r
    if (worth(count)) { // several materials may wear one shape: its versions have to do for the pickiest of them
      let w = k.wishes.get(key); if (!w) k.wishes.set(key, w = { ...as, from, count, load: 0, times: 0, last: -1 }); w.textured ||= as.textured || !!r?.textured; w.facets = !!w.facets && !!as.facets && (!r || !!r.facets); w.load += drawn; if (w.last !== this.frame) { w.last = this.frame; w.times += pictures } this.wanted.add(g)
    } return r?.from === from ? r : undefined
  }
  /**
   * Makes simpler versions of whatever costs most without them: for so many milliseconds, or until so many triangles have been looked at. Shapes whose places change all the time are left alone.
   * least: only those of which so many are drawn in a picture. A tool that takes three pictures has no use for the rest.
   */
  think(ms: number, most = Infinity, least = 0) {
    if (!canThin() || !this.able) return; const help = helped('shape'), waits = help === true || help && this.frame - (this.hoped ??= this.frame) < 600, end = performance.now() + ms; let n = 0; while (n < most && performance.now() < end) {
      if (!this.task) { if (waits) { if (help === true) this.lend(); return } const x = this.next(least, true); if (!x) return; this.task = { g: x[0], run: this.make(...x) } }
      const { g, run } = this.task, r = run.next(); n += (r.value ?? 0) + 50; if (r.done && this.task?.g === g) this.task = undefined
    }
  }
  /** What costs most without simpler versions: a shape, which part of it, and what is asked. now: nobody waits for a later picture. */
  private next(least: number, now = false): [BufferGeometry, number, Asked] | undefined {
    const { frame, line } = this, old = frame - this.ranked; if (!now && frame < this.rests) return; if (old > 40 || !line.length && old >= (now ? 1 : 12)) {
      this.ranked = frame; line.length = 0; for (const g of this.wanted) { const k = this.held.get(g); if (!k || !k.wishes.size) { this.wanted.delete(g); continue } if (frame - k.quiet > 90) for (const [key, w] of k.wishes) if (w.load > 0) line.push([g, key, w]) } line.sort((a, b) => b[2].load - a[2].load)
    }
    for (let i = 0; i < line.length; i++) { const [g, key, w] = line[i], k = this.held.get(g); if (k?.wishes.get(key) !== w) line.splice(i--, 1); else if (w.load >= least * w.times && !this.away.has(w) && (w.dark || !k.watch.some((x) => x.draft)) /* its colours are still to come */) return line.splice(i, 1)[0] } this.rests = frame + 12
  }
  /** The dearest first, and when that was found out: a scene has hundreds of them, and who costs most hardly changes from one picture to the next. */ private readonly line: [BufferGeometry, number, Asked][] = []; private ranked = -1e9; /** Until then nobody looks again: there was nothing to do. */ private rests = -1e9
  /** Is there anything left to do? */ get thinking() { return !!this.task || this.wanted.size > 0 }
  private able = false; private readonly made = ready.then(() => { this.able = true })
  private wish(geo: BufferGeometry, key: number, w: Asked): Wish { return { geo, ...w, facets: !!w.facets, whole: !!w.whole, ground: !!w.ground, dark: !!w.dark, joined: key >= 0 && !w.whole } }
  private *make(g: BufferGeometry, key: number, w: Asked): Generator<number> { const { quiet } = this.held.get(g)!, as = { ...w }, job = gather(this.wish(g, key, as)); this.take(g, key, as, job, quiet, yield* thin(job)) }
  /** Since which recording it has been waiting for a thread that does not answer. */ private hoped?: number
  /** What the thread beside the game works on just now. */ private readonly away = new Set<Asked>()
  /** Gives the thread one more, but never more than two at a time: what is wanted most may be another one in a moment. */
  private lend() {
    if (this.away.size > 1) return; const x = this.next(0); if (!x) return; const [g, key, w] = x, { quiet } = this.held.get(g)!, as = { ...w }, job = gather(this.wish(g, key, as), true)
    if (aside('shape', job, (got?: Made) => { this.away.delete(w); if (got) this.take(g, key, as, job, quiet, got) }, parcels(job))) this.away.add(w)
  }
  /** Puts them on the card; not if the shape has changed meanwhile: then they are made once more when it rests again. */
  private take(g: BufferGeometry, key: number, w: Asked, { lo, n }: Job, quiet: number, { l, more, first }: Made) {
    const now = this.held.get(g); if (!now || now.quiet !== quiet) return
    now.wishes.delete(key); const each = more.BYTES_PER_ELEMENT, wide = each > 2, base = now.used, old = now.thin
    if (more.length) {
      if (!old || old.size < (base + more.length) * each) { const b = this.buffer((base + more.length) * each * (key < 0 ? 1 : 2), GPUBufferUsage.INDEX | GPUBufferUsage.COPY_SRC, 'simpler versions'); if (old) { if (base) this.copy(old, b, base * each); this.later(old) } now.thin = b; now.thinFormat = wide ? 'uint32' : 'uint16' }
      this.put(now.thin!, base * each, more); now.used += more.length + (wide ? 0 : more.length & 1) // buffers are written by fours
    }
    if (first && !now.cut) { if (!now.index || now.index.size < first.byteLength) { if (now.index) this.later(now.index); now.index = this.buffer(first.byteLength, GPUBufferUsage.INDEX, 'index') } this.put(now.index, 0, first); now.indexFormat = wide ? 'uint32' : 'uint16'; now.count = first.length; now.cut = true }
    this.turn++; (now.rungs ??= new Map()).set(key, { ...l, from: w.from, base, lo, hi: lo + n - 1, first, textured: w.textured, facets: w.facets })
  }
  private copy(from: GPUBuffer, to: GPUBuffer, bytes: number) { const e = this.device.createCommandEncoder(); e.copyBufferToBuffer(from, 0, to, 0, Math.ceil(bytes / 4) * 4); this.device.queue.submit([e.finish()]) }
  /** Places have changed: whatever was made of the old ones is wrong there. The squares of a large shape stay, and are measured anew. */
  private shaken(k: Kept, g: BufferGeometry, ranges?: { start: number; count: number }[], stride = 3) {
    k.quiet = this.frame; if (!k.rungs) return; this.turn++; for (const [key, r] of k.rungs) {
      if (ranges?.length && !ranges.some((q) => q.start / stride <= r.hi && (q.start + q.count) / stride > r.lo)) continue; if (!r.first) { k.rungs.delete(key); if (!k.rungs.size) k.used = 0; continue }
      const had = r.off.length > 1; r.off.length = r.at.length = 1; k.used = 0; remeasure(r, g.attributes.position, ranges?.length ? ranges.map((q) => [q.start / stride, (q.start + q.count) / stride]) : undefined); if (had) k.wishes.set(key, { from: r.from, count: r.first.length, textured: r.textured, facets: r.facets, ground: !!r.rise, dark: !!(key & 1), load: 0, times: 0, last: -1 }); r.fresh = true
    }
  }
  /** The edges of all triangles, for materials with wireframe: true. */
  wires(g: BufferGeometry): Lines {
    const k = this.use(g) as Kept; if (k.lines) return k.lines; const ix = g.index, n = ix ? ix.count : g.attributes.position.count, d = new Uint32Array(n * 2), at = (i: number) => ix ? ix.getX(i) : i
    for (let i = 0; i + 2 < n; i += 3) d.set([at(i), at(i + 1), at(i + 1), at(i + 2), at(i + 2), at(i)], i * 2); const buffer = this.buffer(d.byteLength, GPUBufferUsage.INDEX, 'wires'); this.put(buffer, 0, d); return k.lines = { buffer, count: n * 2 }
  }
  /** A line through all corners of a shape, in the order of its index, as single stretches: a card knows no line that closes, and draws none with an index unless its kind was told beforehand. */
  strip(g: BufferGeometry, closed: boolean): Lines {
    const k = this.use(g) as Kept, had = closed ? k.ring : k.line; if (had) return had; const ix = g.index, n = ix ? ix.count : g.attributes.position.count, m = n < 2 ? 0 : closed ? n : n - 1, d = new Uint32Array(Math.max(2, m * 2)), at = (i: number) => ix ? ix.getX(i) : i
    for (let i = 0; i < m; i++) { d[i * 2] = at(i); d[i * 2 + 1] = at((i + 1) % n) } const buffer = this.buffer(d.byteLength, GPUBufferUsage.INDEX, 'line'); this.put(buffer, 0, d); return k[closed ? 'ring' : 'line'] = { buffer, count: m * 2, strip: !closed }
  }
  /** What every copy of one thing shares: its number. Taken from here with a stride of nothing. */
  counter(most: number): GPUBuffer {
    if (!this.count || this.counted < most) { if (this.count) this.later(this.count); this.counted = Math.max(4096, most * 2); this.count = this.buffer(this.counted * 4, GPUBufferUsage.VERTEX, 'numbers'); this.put(this.count, 0, Uint32Array.from({ length: this.counted }, (_, i) => i)) } return this.count
  }
  /** Lets go of the buffer of an attribute that belongs to no geometry: the places of an InstancedMesh. */
  forget(a: object) { const o = this.owns.get(a); if (o) { this.later(o.stream.buffer); this.owns.delete(a); this.loose.delete(o) } }
  /** The same for all of these that nobody has asked for in so many recordings: a mesh that has left its scene never says so. Whoever comes back sends them again. */
  tidy(since: number) { for (const o of this.loose) if (this.frame - o.seen >= since) this.forget(o.of) }
}

/** Which buffers a shader needs of a thing, and how it finds its attributes in them. */
export interface Layout { key: string; buffers: GPUVertexBufferLayout[]; /** Places in the list of streams, -1 for the number of the thing. */ from: number[] }
export function layoutOf(streams: Stream[], attrs: Attr[], where: string, dots = false, /** Every copy is a thing of its own. */ batch = false): Layout {
  const buffers: GPUVertexBufferLayout[] = [], from: number[] = []; let key = ''
  attrs.forEach((a, location) => {
    if (a.name === 'slot') { from.push(-1); buffers.push({ arrayStride: batch ? 4 : 0, stepMode: 'instance', attributes: [{ shaderLocation: location, offset: 0, format: 'uint32' }] }); key += `${location}#${batch ? 'b' : ''}`; return }
    const i = streams.findIndex((s) => s.fields.has(a.name)); if (i < 0) fail(`${where}: the shader wants the attribute "${a.name}", but the geometry has only ${[...new Set(streams.flatMap((s) => [...s.fields.keys()]))].map((x) => `"${x}"`).join(', ')}.`, `Give the geometry that attribute, or take "${a.name}" out of struct In.`)
    const s = streams[i], f = s.fields.get(a.name)!, whole = /int/.test(f.format), wants = /^(vec\d<?)?[iu]/.test(a.type.replace(/^vec(\d)([iu])$/, 'vec$1<$2')); if (whole !== wants) fail(`${where}: the attribute "${a.name}" ${whole ? 'holds whole numbers' : 'holds fractions'}, but struct In calls it ${a.type}.`, whole ? 'Use u32 or vec4u.' : 'Use f32, vec2f, vec3f or vec4f.')
    let b = from.indexOf(i); if (b < 0) { b = from.length; from.push(i); buffers.push({ arrayStride: s.stride, stepMode: dots ? 'instance' : s.step, attributes: [] }) }
    ;(buffers[b].attributes as GPUVertexAttribute[]).push({ shaderLocation: location, offset: f.offset, format: f.format }); key += `${location}:${b},${s.stride},${dots ? 'd' : s.step[0]},${f.offset},${f.format};`
  })
  if (buffers.length > 8) fail(`${where}: its shader reads ${buffers.length} lists, and graphics cards take 8.`, 'Put several into one: up to four numbers in an attribute, or const all = new THREE.InstancedInterleavedBuffer(numbers, 8) and new THREE.InterleavedBufferAttribute(all, 3, 0) for the first three of every eight.')
  return { key, buffers, from }
}
