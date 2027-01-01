// From a tree of three.js objects to draw calls. Every thing that can be drawn has a place in one big buffer; what does not move costs nothing there.
// For each eye the things in sight are picked, put in order and recorded, with as few changes between two calls as possible.
import { BatchedMesh, Box3, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, Matrix4, Mesh, Object3D, Sphere, Vector3, Vector4, type BufferGeometry, type Camera, type InstancedMesh, type Light, type Material, type Matrix4 as M4, type Skeleton, type SkinnedMesh, type Vector2 } from 'three'
import { guard, report, warn } from '../core/errors'
import { Copies, type Choice, type Step } from './copies'
import type { EyeValues } from './globals'
import { OBJ, type Canvas, type Gpu, type Pipe } from './gpu'
import type { Dress, Program, Way, Wearer } from './shader'
import { layoutOf, type Layout, type Lines, type Rungs, type Shape, type Stream } from './shapes'
import { Sight, SPECK, version, widest } from './sight'
import { cluster, worth } from './thin'

/** What a thing wears besides its material: another colour, a flash, light of its own. Several meshes may share one. Put it on a mesh as mesh.paint. there: how much of it is there, 0 to 1, as a fine grid of holes; say 1 from the start, so that its shader is ready when it goes. gate: it stands in an opening, and is cut off there: the number of the plane in GLOBALS.gCut, from 1. lined: one looks into the cut end. */
export interface Paint { tint?: Vector4; flash?: Vector4; fill?: number; color?: Vector4; there?: number; gate?: number; lined?: boolean }
/** What a copy in a BatchedMesh may have of its own, by its number: mesh.each = [{ paint }, …]. bones: where its numbers begin in the list of all bones (gpu.boneRoom); shaders read that as o.more.y. reach: how many metres its shader may move it out of its shape. */
export interface Copy { paint?: Paint; bones?: number; reach?: number }
interface Rec { m: Material; group: number; /** Of copies: which step from near to far, what is drawn there, and whom this eye sees. */ step: number; form?: Step; choice?: Choice; /** Every copy of it is a thing of its own; else all of them share one. */ apart: boolean; /** Its shader asks nothing of the material. */ free: boolean; way: Way; on: number; dress: Dress; ds: number; shape: Shape; ss: number; /** What its copies had when it was made, and whether it stood the other way round: a thing has several of these, for the picture and for its shadow, and each has to notice by itself. */ extra: Stream[]; mirrored: boolean; wear: string; pipe: Pipe; vb: (GPUBuffer | null)[]; vs: number[]; order: number; partly: boolean; half: boolean; lined: boolean; shaded: boolean; wire?: Lines; far: number; /** The same in steps: see bucket(). */ band: number; /** So far off a simpler version of it may be in this picture, in its own metres. */ may: number; of: Thing; /** Its shape, or the simpler one it has in shadows. */ geo: BufferGeometry; swap: boolean; /** Only this side of it is left out, whatever its material says. */ cull?: GPUCullMode }
/** three.js keeps shadows off a mesh until it is told to let them fall on it, and most who make one of their own forget that. Here they fall on every mesh, unless somebody says receiveShadow = false. What three.js itself writes there while the object is made, before it is a mesh, does not count. */
Object.defineProperty(Mesh.prototype, 'receiveShadow', { configurable: true, get(this: any) { return !this._unshaded }, set(this: any, on: boolean) { if (this.isMesh) this._unshaded = !on } })
/** The copies of a batch that an eye sees. runs: of which shape, in which version, where their numbers begin in the list of the card, how many. */
interface Flock { frame: number; sight?: Sight; back: boolean; /** Metres to the nearest. */ near: number; runs: number[]; /** What there is of simpler versions of each of its shapes. */ rungs: (Rungs | null | undefined)[]; /** The same for the picture and for shadows, as it was found out lately: when, and how often it has been used since. */ known: { of?: BufferGeometry; turn: number; asks: number; /** Some are still to be made. */ waits: boolean; rungs: (Rungs | null | undefined)[] }[] }
let made = 0
class Thing {
  /** The copies that it shows, and which part of their model it is. */ copies?: Copies; part = 0; private heard?: { m: Material; v: number; geo: BufferGeometry; plain: boolean }; private lists = new Map<InstancedBufferAttribute, number>(); private shown = 0; private looked = -1
  slot = -1; n = 1; seen = 0; fresh = 0; readonly ball = new Sphere(); recs: Rec[] = []; next = 0; wear: Wearer = { key: '', flags: {} }; wearOf = ''; bones = -1; boneCount = 0; late = false; extra: Stream[] = []; geo: BufferGeometry | null = null
  readonly was = new Float64Array(12).fill(NaN); private paint = new Float32Array(10); painted = false
  /** How many times as large as its shape it stands in the world. */ size = 1; /** Balls round the squares of a large shape, in the world. */ private squares?: { of: Rungs; turn: number; at: Float32Array }; private turn = 0
  /** Of a batch: a ball round every copy, how much larger than its shape it is, and what it looked like when they were made. */ balls?: Float32Array; sizes?: Float32Array; /** How far a shader moves one of them out of its shape at most. */ reach = 0; readonly flock: Flock = { frame: -1, back: false, near: 0, runs: [], rungs: [], known: [0, 1].map(() => ({ turn: -1, asks: 0, waits: false, rungs: [] })) }; private mv = -1; private cv = -1; private gn = -1; private rest = 0; /** Its copies in groups of neighbours. */ groups?: { order: Uint32Array; starts: Uint32Array; balls: Float32Array }
  readonly born = made++; /** Materials that do not go with its geometry, and as what both were when that was told. */ bad?: Map<Material, string>
  /** What it is: one thing, copies of its own (Throng), an InstancedMesh or a BatchedMesh. */ readonly kind: 'one' | 'throng' | 'copies' | 'batch'; /** Which ways it is drawn in this picture, as bits: see BIT. What wears several materials goes every way, and each of them says for itself. */ ways = 0
  constructor(readonly o: Object3D, readonly gpu: Gpu) { const x = o as any; this.kind = x.isThrong ? 'throng' : x.isInstancedMesh ? 'copies' : x.isBatchedMesh ? 'batch' : 'one'; if (x.geometry?.morphAttributes?.position?.length) warn(`"${o.name || o.type}" has morph targets, which are not drawn.`, 'Move its parts with bones, or its corners with hook(material, { vertex }).') }
  /** Its place, colours and bones, as they are now. Done once per picture, for whatever is drawn. */
  freshen() {
    const { gpu, o } = this; if (this.fresh === gpu.frame || this.copies) return; this.fresh = gpu.frame; const x = o as any
    if (x.isBatchedMesh) return this.batch(x)
    if (this.slot < 0) { this.slot = gpu.slot(); const d = gpu.things, a = this.slot * OBJ; d.fill(0, a, a + OBJ); d.fill(1, a + 12, a + 16); d[a + 27] = 1; d[a + 26] = (this.born * 0.618) % 1; gpu.touched(this.slot) }
    const e = o.matrixWorld.elements, w = this.was, d = gpu.things, at = this.slot * OBJ, mid = x.isSprite ? x.center as Vector2 : null, e8 = mid ? mid.x : e[8], e9 = mid ? mid.y : e[9] // a sprite has no depth: its middle stands there
    if (e[0] !== w[0] || e[4] !== w[1] || e8 !== w[2] || e[12] !== w[3] || e[1] !== w[4] || e[5] !== w[5] || e9 !== w[6] || e[13] !== w[7] || e[2] !== w[8] || e[6] !== w[9] || e[10] !== w[10] || e[14] !== w[11]) {
      w[0] = e[0]; w[1] = e[4]; w[2] = e8; w[3] = e[12]; w[4] = e[1]; w[5] = e[5]; w[6] = e9; w[7] = e[13]; w[8] = e[2]; w[9] = e[6]; w[10] = e[10]; w[11] = e[14]; for (let i = 0; i < 12; i++) d[at + i] = w[i]; gpu.touched(this.slot); this.size = widest(e); this.turn++
    }
    const p = x.paint as Paint | undefined; if (p || this.painted) {
      const q = this.paint, t = p?.tint, f = p?.flash, l = p?.fill ?? 0, k = (p?.there ?? 1) + 2 * (p?.gate ?? 0); this.painted = !!t || !!f || !!l || k !== 1
      if (q[0] !== Math.fround(t?.x ?? 0) || q[1] !== Math.fround(t?.y ?? 0) || q[2] !== Math.fround(t?.z ?? 0) || q[3] !== Math.fround(t?.w ?? 0) || q[4] !== Math.fround(f?.x ?? 0) || q[5] !== Math.fround(f?.y ?? 0) || q[6] !== Math.fround(f?.z ?? 0) || q[7] !== Math.fround(f?.w ?? 0) || q[8] !== Math.fround(l) || q[9] !== Math.fround(k)) {
        q[0] = t?.x ?? 0; q[1] = t?.y ?? 0; q[2] = t?.z ?? 0; q[3] = t?.w ?? 0; q[4] = f?.x ?? 0; q[5] = f?.y ?? 0; q[6] = f?.z ?? 0; q[7] = f?.w ?? 0; q[8] = l; q[9] = k; for (let i = 0; i < 9; i++) d[at + 16 + i] = q[i]; d[at + 27] = k; gpu.touched(this.slot)
      }
    }
    if (x.isSkinnedMesh) this.bend(x, at)
  }
  /** Rows of world × bone × how the skin was bound, so that a corner goes straight to its place in the world. */
  private bend(o: SkinnedMesh, at: number) {
    const { gpu } = this, s = o.skeleton as Skeleton & { _on?: { frame: number; at: number; bind: M4; n: number; size: number } }, n = s.bones.length, straight = o.bindMode === 'attached'; let k = straight ? s._on : undefined
    if (!k || k.n !== n || !same(k.bind, o.bindMatrix)) { if (this.boneCount !== n && this.bones >= 0) { gpu.boneDone(this.bones, this.boneCount); this.bones = -1 } if (this.bones < 0) { this.bones = gpu.boneRoom(n); this.boneCount = n } k = { frame: 0, at: this.bones, bind: o.bindMatrix.clone(), n, size: 1 }; if (straight && !s._on) s._on = k }
    if (gpu.things[at + 25] !== k.at) { gpu.things[at + 25] = k.at; gpu.touched(this.slot) }
    if (k.frame === gpu.frame) { this.size = k.size; return } k.frame = gpu.frame; const to = gpu.bones, B = o.bindMatrix.elements, plain = isOne(B), before = straight ? null : _pre.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).elements; let c = k.at * 4
    for (let i = 0; i < n; i++, c += 12) {
      let W: ArrayLike<number> = s.bones[i].matrixWorld.elements, I: ArrayLike<number> = s.boneInverses[i].elements; if (before) W = times(before, W, _w); if (!plain) I = times(I, B, _i)
      const a = W[0], b = W[1], e = W[2], f = W[4], g = W[5], h = W[6], j = W[8], l = W[9], m = W[10]
      to[c] = a * I[0] + f * I[1] + j * I[2]; to[c + 1] = a * I[4] + f * I[5] + j * I[6]; to[c + 2] = a * I[8] + f * I[9] + j * I[10]; to[c + 3] = a * I[12] + f * I[13] + j * I[14] + W[12]
      to[c + 4] = b * I[0] + g * I[1] + l * I[2]; to[c + 5] = b * I[4] + g * I[5] + l * I[6]; to[c + 6] = b * I[8] + g * I[9] + l * I[10]; to[c + 7] = b * I[12] + g * I[13] + l * I[14] + W[13]
      to[c + 8] = e * I[0] + h * I[1] + m * I[2]; to[c + 9] = e * I[4] + h * I[5] + m * I[6]; to[c + 10] = e * I[8] + h * I[9] + m * I[10]; to[c + 11] = e * I[12] + h * I[13] + m * I[14] + W[14]
    }
    const r = k.at * 4, wide = (q: number) => to[r + q] ** 2 + to[r + 4 + q] ** 2 + to[r + 8 + q] ** 2; this.size = k.size = Math.sqrt(Math.max(wide(0), wide(1), wide(2))); gpu.boneTouched(k.at, n)
  }
  /** Every copy in a batch is a thing of its own, all side by side. */
  private batch(o: any) {
    const { gpu } = this, most = o._maxInstanceCount as number, info = o._instanceInfo as { visible: boolean; active: boolean; geometryIndex: number }[]; if (this.slot < 0 || this.n !== most) { if (this.slot >= 0) gpu.unslot(this.slot, this.n); this.n = most; this.slot = gpu.slot(most); this.balls = new Float32Array(most * 4); this.sizes = new Float32Array(most); this.mv = -1 }
    const M = o._matricesTexture, C = o._colorsTexture, each = o.each as (Copy | undefined)[] | undefined, e = o.matrixWorld.elements, w = this.was, still = e[0] === w[0] && e[5] === w[5] && e[10] === w[10] && e[12] === w[3] && e[13] === w[7] && e[14] === w[11] && e[1] === w[4] && e[4] === w[1]; if (this.mv === M.version && this.cv === (C?.version ?? 0) && this.gn === info.length && still && !each) { if (++this.rest === 20 && info.length > 24) this.near(info.length); return } this.rest = 0; this.groups = undefined
    this.mv = M.version; this.cv = C?.version ?? 0; this.gn = info.length; w.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]); const src = M.image.data as Float32Array, col = C?.image.data as Float32Array | undefined, d = gpu.things, one = isOne(e), balls = this.balls!, sizes = this.sizes!; this.reach = 0
    for (let i = 0; i < info.length; i++) {
      if (!info[i].active) continue; const s = i * 16; let q: ArrayLike<number> = src, k = s; if (!one) { q = times(e, src.subarray(s, s + 16), _w); k = 0 } const a = (this.slot + i) * OBJ
      d[a] = q[k]; d[a + 1] = q[k + 4]; d[a + 2] = q[k + 8]; d[a + 3] = q[k + 12]; d[a + 4] = q[k + 1]; d[a + 5] = q[k + 5]; d[a + 6] = q[k + 9]; d[a + 7] = q[k + 13]; d[a + 8] = q[k + 2]; d[a + 9] = q[k + 6]; d[a + 10] = q[k + 10]; d[a + 11] = q[k + 14]
      if (col) { const c = i * 4; d[a + 12] = col[c]; d[a + 13] = col[c + 1]; d[a + 14] = col[c + 2]; d[a + 15] = col[c + 3] } else d.fill(1, a + 12, a + 16); d.fill(0, a + 16, a + 27); d[a + 26] = i
      const own = each?.[i], P = own?.paint, T = P?.tint, F = P?.flash; if (own?.bones) d[a + 25] = own.bones; if (T) { d[a + 16] = T.x; d[a + 17] = T.y; d[a + 18] = T.z; d[a + 19] = T.w } if (F) { d[a + 20] = F.x; d[a + 21] = F.y; d[a + 22] = F.z; d[a + 23] = F.w } if (P?.fill) d[a + 24] = P.fill; d[a + 27] = (P?.there ?? 1) + 2 * (P?.gate ?? 0)
      const g = o._geometryInfo[info[i].geometryIndex]; if (!g.boundingSphere) o.getBoundingSphereAt(info[i].geometryIndex, _s); const b = g.boundingSphere ?? _s, x = b.center.x, y = b.center.y, z = b.center.z
      balls[i * 4] = q[k] * x + q[k + 4] * y + q[k + 8] * z + q[k + 12]; balls[i * 4 + 1] = q[k + 1] * x + q[k + 5] * y + q[k + 9] * z + q[k + 13]; balls[i * 4 + 2] = q[k + 2] * x + q[k + 6] * y + q[k + 10] * z + q[k + 14]
      sizes[i] = widest(q, k); balls[i * 4 + 3] = b.radius * sizes[i] + (own?.reach ?? 0); if (own?.reach) this.reach = Math.max(this.reach, own.reach / Math.max(1e-3, sizes[i]))
    }
    gpu.touched(this.slot, info.length)
  }
  /** Puts the copies of a batch that rests into groups of neighbours, with a ball round each: so nobody has to look at them one by one where none of them is in sight. */
  private near(n: number) {
    const B = this.balls!, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = B[i * 4 + k]; const { order, starts } = cluster(C, n, 12), N = starts.length - 1, balls = new Float32Array(N * 4)
    for (let c = 0; c < N; c++) { _b.makeEmpty(); for (let j = starts[c]; j < starts[c + 1]; j++) { const i = order[j] * 4; _b.expandByPoint(_c.set(B[i], B[i + 1], B[i + 2])) } _b.getCenter(_c); let r = 0; for (let j = starts[c]; j < starts[c + 1]; j++) { const i = order[j] * 4; r = Math.max(r, Math.hypot(B[i] - _c.x, B[i + 1] - _c.y, B[i + 2] - _c.z) + B[i + 3]) } balls.set([_c.x, _c.y, _c.z, r], c * 4) } this.groups = { order, starts, balls }
  }
  /** The copies of an InstancedMesh, each a thing of its own, as they are now. Nothing where all of them share one: where a shader reads their lists by itself, or where they are seen through. */
  many(o: InstancedMesh & { perCopy?: Record<string, InstancedBufferAttribute>; paint?: Paint }, late: boolean): Copies | undefined {
    if (this.looked === this.gpu.frame) return this.heard!.plain ? this.copies : undefined; this.looked = this.gpu.frame; const { gpu } = this, m = o.material as Material, g = o.geometry, h = this.heard; if (h?.m !== m || h.v !== m.version || h.geo !== g) { const d = Array.isArray(m) ? undefined : gpu.wear(m), own = Object.values(o.perCopy ?? {}); this.heard = { m, v: m.version, geo: g, plain: !!d && !d.lists && !late && !m.transparent && !m.userData.late && own.length < 9 && own.every((a) => a.itemSize < 5) && !(o.instanceMatrix.usage === DynamicDrawUsage && o.instanceMatrix.count > 6000) && !Object.values(g.attributes).some((a: any) => a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer) } }
    if (!this.heard!.plain) return; let C = this.copies, all = false; const M = o.instanceMatrix, K = o.instanceColor, e = o.matrixWorld.elements, w = this.was, own = Object.values(o.perCopy ?? {}), n = copiesOf(o), L = this.lists, news = (a: InstancedBufferAttribute | null) => { if (!a || L.get(a) === a.version) return; L.set(a, a.version); const r = a.updateRanges.length && !all ? a.updateRanges.map((q) => [Math.floor(q.start / a.itemSize), Math.ceil((q.start + q.count) / a.itemSize)]) : [[0, n]]; a.clearUpdateRanges(); return r }
    if (!C) { C = this.copies = new Copies(gpu); C.parts.push({ mesh: o, forms: [{ geo: g, off: 0 }] }); const gone = () => { C!.end(); this.copies = undefined; this.lists.clear(); this.shown = 0; o.removeEventListener('dispose', gone) }; o.addEventListener('dispose', gone); this.off = gone } const f = C.parts[0].forms[0]; if (f.geo !== g) { f.geo = g; all = true; for (const G of C.grades) G.turn = -1 }
    if (!g.boundingSphere) g.computeBoundingSphere(); const s = _s.copy(g.boundingSphere!); if (gpu.wear(m)!.stirs) s.radius *= 1.25; if (!s.equals(C.ball)) { C.ball.copy(s); if (!g.boundingBox) g.computeBoundingBox(); C.box.copy(g.boundingBox!).expandByScalar(s.radius - g.boundingSphere!.radius); all = true } if (!(e[0] === w[0] && e[5] === w[5] && e[10] === w[10] && e[12] === w[3] && e[13] === w[7] && e[14] === w[11] && e[1] === w[4] && e[4] === w[1])) { w.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]); all = true }
    if (all || C.room < n) { C.reserve(M.count); L.clear() } if (own.length) C.rows(...Object.entries(o.perCopy!).map(([name, a]): [string, number] => [name, a.itemSize])); for (let i = n; i < this.shown; i++) C.drop(i); if (n > this.shown) L.clear(); this.shown = n; const A = M.array, one = isOne(e), P = o.paint
    for (const [a, b] of news(M) ?? []) for (let i = a; i < Math.min(b, n); i++) if (one) C.set(i, A, i * 16); else C.set(i, times(e, A.subarray(i * 16, i * 16 + 16), _w)); if (K) for (const [a, b] of news(K) ?? []) for (let i = a; i < Math.min(b, n); i++) C.color(i, K.array[i * 3], K.array[i * 3 + 1], K.array[i * 3 + 2])
    own.forEach((l, k) => { const z = l.itemSize, d = l.array; for (const [a, b] of news(l) ?? []) for (let i = a; i < Math.min(b, n); i++) C!.row(i, k, d[i * z], z > 1 ? d[i * z + 1] : 0, z > 2 ? d[i * z + 2] : 0, z > 3 ? d[i * z + 3] : 0) })
    if (P || this.painted) { const q = [P?.tint?.x ?? 0, P?.tint?.y ?? 0, P?.tint?.z ?? 0, P?.tint?.w ?? 0, P?.flash?.x ?? 0, P?.flash?.y ?? 0, P?.flash?.z ?? 0, P?.flash?.w ?? 0, P?.fill ?? 0]; if (all || q.some((x, i) => Math.fround(x) !== this.paint[i])) { this.paint.set(q); for (let i = 0; i < n; i++) C.put(i, 16, ...q) } this.painted = q.some((x) => x !== 0) } return C
  }
  /** A ball round it in the world. Nothing for what must always be drawn. Measured once per picture: the eye asks for it, and every map of shadows. */
  bound(): Sphere | null { const o = this.o as any; if (!o.frustumCulled) return null; if (this.bounded === this.gpu.frame) return this.ball; this.bounded = this.gpu.frame; return this.measure(o) }
  private bounded = -1
  private measure(o: any): Sphere {
    const g = o.geometry as BufferGeometry, b = this.ball
    if (o.isSkinnedMesh) { if (o.boundingSphere) return b.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.skeleton as Skeleton, one = s.bones[0]; b.copy(g.boundingSphere!); b.radius *= 1.6; return one ? b.applyMatrix4(o.bindMatrix).applyMatrix4(s.boneInverses[0]).applyMatrix4(one.matrixWorld) : b.applyMatrix4(o.matrixWorld) }
    if (o.isSprite) { b.center.set(0, 0, 0); b.radius = 0.7072 + Math.hypot(o.center.x - 0.5, o.center.y - 0.5); b.applyMatrix4(o.matrixWorld); if (!o.material.sizeAttenuation) b.radius = 1e9 /* it is as wide as it is far away */; return b }
    let s: Sphere | null = o.boundingSphere ?? null; if (!s && o.isInstancedMesh) { o.computeBoundingSphere(); s = o.boundingSphere } if (!s) { if (!g.boundingSphere) g.computeBoundingSphere(); s = g.boundingSphere } b.copy(s!).applyMatrix4(o.matrixWorld)
    if (o.isPoints && o.material.sizeAttenuation !== false) b.radius += (o.material.size ?? 1) * 0.7072 /* the last dot is as wide as its material says */; return b
  }
  /** Balls round the squares of its shape where it stands now. */
  round(r: Rungs): Float32Array {
    const had = this.squares; if (had?.of === r && had.turn === this.turn && had.at.length === r.balls.length && !r.fresh) return had.at; r.fresh = false; const e = this.o.matrixWorld.elements, B = r.balls, at = had?.at.length === B.length ? had.at : new Float32Array(B.length)
    for (let i = 0; i < B.length; i += 4) { const x = B[i], y = B[i + 1], z = B[i + 2]; at[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; at[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; at[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; at[i + 3] = B[i + 3] * this.size } this.squares = { of: r, turn: this.turn, at }; return at
  }
  /** Stops listening to the batch it stands for. */ off?: () => void
  drop() { this.off?.(); this.off = undefined; if (this.slot >= 0) this.gpu.unslot(this.slot, this.n); if (this.bones >= 0) { this.gpu.boneDone(this.bones, this.boneCount); const s = (this.o as any).skeleton; if (s?._on?.at === this.bones) s._on = undefined } this.slot = this.bones = -1; this.was.fill(NaN); this.recs = []; delete (this.o as any)._thing }
}
const _now: Stream[] = [], _pre = new Matrix4(), _w = new Float64Array(16), _i = new Float64Array(16), _s = new Sphere(), _b = new Box3(), _c = new Vector3(), ONE = new Matrix4().elements, LONE = new InstancedBufferAttribute(new Float32Array(ONE), 16)
const isOne = (e: ArrayLike<number>) => { for (let i = 0; i < 16; i++) if (e[i] !== ONE[i]) return false; return true }
const same = (a: M4, b: M4) => { const x = a.elements, y = b.elements; for (let i = 0; i < 16; i++) if (x[i] !== y[i]) return false; return true }
/** a × b for matrices whose last row is 0 0 0 1. */
function times(a: ArrayLike<number>, b: ArrayLike<number>, to: Float64Array) { for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = c === 3 ? 1 : 0; to[c * 4] = a[0] * x + a[4] * y + a[8] * z + a[12] * w; to[c * 4 + 1] = a[1] * x + a[5] * y + a[9] * z + a[13] * w; to[c * 4 + 2] = a[2] * x + a[6] * y + a[10] * z + a[14] * w; to[c * 4 + 3] = w } return to }

/** A geometry whose number of copies only the card knows: five whole numbers in a buffer of usage INDIRECT, as drawIndexedIndirect takes them, written by some Work. about: at most so many, for g.render.info. */
export type DrawnBy = BufferGeometry & { drawnBy?: { buffer: GPUBuffer; at: number; about: number } }
/** A geometry of many copies that says where in the world each of them lies: a ball round it (x, y, z, radius). Every eye and every shadow then draws only those it sees. */
export type Strewn = BufferGeometry & { balls?: Float32Array; /** Of ground: how much it rises towards x and z in each of them, at least and at most. */ rise?: Float32Array }
/** What only depth is drawn on. */
export const DEPTH: Canvas = { w: 1, h: 1, colors: [], fine: [], formats: [], depthFormat: 'depth32float', samples: 1 }
/** Where things are drawn: what the pictures of a target are made of. */
interface On { id: number; formats: GPUTextureFormat[]; depthFormat?: GPUTextureFormat; samples: number }

export class Drawer {
  /** Everything in the scene that can be drawn, as found by gather(); of these again what one looks through, and what throws a shadow. */ readonly things: Thing[] = []; private readonly lates: Thing[] = []; private readonly casters: Thing[] = []; readonly lights: Light[] = []
  private ons = new Map<string, On>(); private all = new Set<Thing>(); private turn = 0; private orders = new WeakMap<Pipe, number>()
  /** Things that have a simpler shape in shadows. */ shades?: Map<Mesh, BufferGeometry>
  /** How many things were in sight in the last picture, solid or seen through. */ seen = 0; private root!: Object3D
  constructor(readonly gpu: Gpu) {}
  /** A new scene begins: everything in the one before is let go at once, not only when nobody has seen it for a while. What stays is found again. */
  leave() { for (const t of this.all) t.drop(); this.all.clear(); this.things.length = this.lights.length = this.lates.length = this.casters.length = this.list.length = 0; (this as any).root = undefined; this.gpu.shapes.leave() }
  /** Walks through a tree. late: all in it is drawn after what is solid. all: for making things ready, also what is hidden now but may show at any moment: levels of detail, and whatever says so itself (rests: true). */
  gather(root: Object3D, late = false, eye?: Camera, fresh = true, all = false) {
    if (fresh) { this.root = root; this.seen = 0; this.things.length = this.lights.length = this.lates.length = this.casters.length = 0 } const { gpu, things, lights, lates, casters } = this, now = gpu.frame
    const walk = (o: Object3D) => {
      const x = o as any; if (!o.visible && !(all && (o === root || x.rests || (o.parent as any)?.isLOD))) return; let t = x._thing as Thing | null | undefined; if (t === undefined) t = this.meet(x)
      if (t) {
        t.seen = now; const { kind } = t; if (kind === 'throng' && !t.copies!.there && !all) { /* none of them is there */ } else if (kind === 'batch' && !x._matricesTexture) gone(x)
        else { t.late = late; things.push(t); if (t.ways = waysOf(t, x)) { if (t.ways & BIT.late) lates.push(t); if (t.ways & BIT.shadow && x.castShadow) casters.push(t) } }
      } else if (t === undefined) if (x.isLight) lights.push(x); else if (x.isLOD && x.autoUpdate && eye) x.update(eye)
      const c = o.children; for (let i = 0; i < c.length; i++) walk(c[i])
    }
    walk(root); if (++this.turn % 150 === 0) for (const t of this.all) if (now - t.seen > 600) { t.drop(); this.all.delete(t) }
  }
  /** What an object is, found out when it is met for the first time: a thing; null if there is never anything to draw of it, as of a group or a bone; and nothing for what has to be looked at each time, a light or levels of detail. */
  private meet(x: any): Thing | null | undefined {
    let t: Thing | null = null; if (x.isMesh || x.isLine || x.isPoints || x.isSprite) { this.all.add(t = new Thing(x, this.gpu)); if (x.isThrong) { t.copies = x.copies; t.part = x.part } } else if (x.isLight || x.isLOD) return
    Object.defineProperty(x, '_thing', { value: t, enumerable: false, configurable: true, writable: true }); return t
  }
  on(c: Canvas): On { const key = `${c.formats.join()}|${c.depthFormat}|${c.samples}|${this.gpu.turned}`; let o = this.ons.get(key); if (!o) this.ons.set(key, o = { id: this.ons.size + 1, formats: c.formats, depthFormat: c.depthFormat, samples: c.samples }); return o }

  /** Is each copy of it a thing of its own, whose number stands in a list? One that stands alone has a list of one, for the same shader: whoever takes it out of a batch, such as a chest that opens, sees no gap. */
  private apart(t: Thing) { const o = t.o as any; return !t.extra.length && !o.isPoints && !o.geometry.isInstancedBufferGeometry }
  /** What kind of wearer a thing is for a shader. */
  private wearer(t: Thing, shape: Shape, g: BufferGeometry): Wearer {
    const o = t.o as any, A = g.attributes, partly = o.paint?.there !== undefined, half = halved(o), lined = !!o.paint?.lined, shaded = !o.isMesh || o.receiveShadow, own = t.copies?.names.length ? t.copies.names : undefined, copies = t.extra.length > 0, key = `${shape.stamp}${o.instanceColor ? 'c' : ''}${partly ? 'p' : ''}${half ? 'h' : ''}${lined ? 'e' : ''}${shaded ? '' : 's'}${copies ? 'l' : ''}`; if (t.wearOf === key) return t.wear; t.wearOf = key; const c = A.color
    const flags = { NORMAL: !!A.normal, UV: !!A.uv, COLOR: c ? c.itemSize === 4 ? 4 : 3 : 0, COLOR_TYPE: c?.itemSize === 4 ? 'vec4f' : 'vec3f', SKIN: !!o.isSkinnedMesh, MANY: !!(g as any).isInstancedBufferGeometry, COPIES: copies, COPY_COLOR: copies && !!o.instanceColor, SWAY: !!A.gSway, POINTS: !!o.isPoints, SPRITE: !!o.isSprite, BATCH: !!o.isBatchedMesh, LISTED: this.apart(t), PARTLY: partly, HALF: half, LINED: lined, NO_SHADE: !shaded } as any
    return t.wear = { key: Object.values(flags).map(Number).join('') + (c ? c.itemSize : '') + (own ? own.join() : ''), flags, rows: own }
  }
  private rec(t: Thing, m: Material, group: number, way: Way, on: On, cull?: GPUCullMode, step = 0, form?: BufferGeometry): Rec | undefined {
    const { gpu } = this, o = t.o as any, dress = gpu.wear(m); if (!dress) return; const low = way === 'shadow' ? this.shades?.get(o) : undefined, geo = form ?? low ?? o.geometry, shape = gpu.shapes.use(geo, !!o.isBatchedMesh); let r: Rec | undefined; const { recs } = t; for (let n = recs.length, i = 0, j = t.next /* in every picture they are asked for in the same order */; i < n; i++, j++) { if (j >= n) j = 0; const x = recs[j]; if (x.m === m && x.group === group && x.way === way && x.on === on.id && x.swap === !!low && x.cull === cull && x.step === step) { r = x; t.next = j + 1; break } }
    // Where copies share a list, one of their kind that stands alone brings a list of one.
    if (t.copies) { if (t.extra.length) { t.extra = []; t.wearOf = '' } } else if (o.isInstancedMesh) { shape.copied = true; this.copies(t, o) } else if (t.extra.length || shape.copied && !t.recs.length && o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !geo.isInstancedBufferGeometry) { const one = gpu.shapes.own('im', LONE).stream; if (t.extra[0] !== one) { t.extra = [one]; t.wearOf = '' } }
    const mirrored = insideOut(o), partly = o.paint?.there !== undefined, half = halved(o), lined = !!o.paint?.lined, shaded = o.receiveShadow as boolean
    if (r && (r.pipe.made || !gpu.patient) && r.ds === dress.stamp && r.ss === shape.stamp && r.shape === shape && r.geo === geo && r.partly === partly && r.half === half && r.lined === lined && r.shaded === shaded && r.mirrored === mirrored && r.extra === t.extra && r.vb.length) { if (!gpu.idle) r.pipe.start?.() /* it stands in the line of those that somebody may need some day, and now somebody does */; return r }
    const sign = `${dress.stamp} ${shape.stamp}`; if (t.bad?.get(m) === sign || empty(geo)) return; const streams = t.extra.length ? [...shape.streams, ...t.extra] : shape.streams; let w: Wearer, p: Program, layout: Layout
    try { w = this.wearer(t, shape, geo); p = dress.program(w, way, on.samples); layout = layoutOf(streams, p.attrs, `"${o.name || m.name || m.type}"`, !!o.isPoints, this.apart(t)) } catch (e) { (t.bad ??= new Map()).set(m, sign); report(e); return } // it stays unseen until it is mended; whatever else there is can be drawn
    const wire = (m as any).wireframe && o.isMesh ? gpu.shapes.wires(geo) : o.isLine && !o.isLineSegments && (geo.index || o.isLineLoop) ? gpu.shapes.strip(geo, !!o.isLineLoop) : undefined
    const pipe = gpu.pipe(p, dress.layout, layout, dress.state(way, lined ? 'none' : cull), wire || o.isLineSegments ? 'line-list' : o.isLine ? 'line-strip' : o.isPoints ? 'triangle-strip' : 'triangle-list', mirrored, on, way); if (!this.orders.has(pipe)) this.orders.set(pipe, ++made)
    // Its material was changed: it goes on as it was until the shader is there.
    if (r && !pipe.made && r.pipe.made && r.ds !== dress.stamp && r.shape === shape && r.ss === shape.stamp && r.extra === t.extra) { const was = dress.before(r.ds); if (was) { r.dress = was; return r } }
    if (r && !pipe.made && r.pipe.made && r.ds === dress.stamp && r.shape === shape && r.ss === shape.stamp && r.extra === t.extra) return r // only what it wears is new, such as holes: it goes on as it was until the shader is there
    const next: Rec = { m, group, step, apart: this.apart(t), way, on: on.id, dress, ds: dress.stamp, shape, ss: shape.stamp, extra: t.extra, mirrored, wear: w.key, pipe, vb: layout.from.map((i) => i < 0 ? null : streams[i].buffer), vs: layout.from.map((i) => i < 0 ? 0 : streams[i].start), order: this.orders.get(pipe)!, free: !!p.free, partly, half, lined, shaded, wire, far: 0, band: 0, may: 0, of: t, geo, swap: !!low, cull }
    if (r) t.recs[t.recs.indexOf(r)] = next; else t.recs.push(next); if (pipe.asked && !pipe.tried && !gpu.idle) this.tryOut(next, on); return next
  }
  /** The matrices and colours of the copies of an InstancedMesh, and what else it brings for each of them: mesh.perCopy = { aFade: attribute }. Meshes may share these lists. */
  private copies(t: Thing, o: InstancedMesh & { perCopy?: Record<string, InstancedBufferAttribute> }) {
    const S = this.gpu.shapes, now = _now, was = t.extra; now.length = 0; now.push(S.own('im', o.instanceMatrix).stream); if (o.instanceColor) now.push(S.own('instanceColor', o.instanceColor).stream); for (const k in o.perCopy) now.push(S.own(k, o.perCopy[k]).stream)
    let same = now.length === was.length; for (let i = 0; same && i < was.length; i++) same = now[i] === was[i]; if (same) return
    if (!was.length) { t.off?.(); const gone = () => { for (const a of [o.instanceMatrix, o.instanceColor, ...Object.values(o.perCopy ?? {})]) if (a) S.forget(a); t.extra = [] }; o.addEventListener('dispose', gone); t.off = () => o.removeEventListener('dispose', gone) } t.extra = [...now]; t.wearOf = ''
  }
  /** Asks for the shaders of all that is there, in sight or not; and for those of whoever may have their picture taken (sits: true), which is done in the sun, wherever the game is. of: only of what wears one of these materials. */
  ready(solid: On, late: On, skin: On, shadows: GPUTextureFormat[], of?: Set<Material>) { const { shapes } = this.gpu; shapes.asking = true; try { this.foretell(solid, late, skin, shadows, of) } finally { shapes.asking = false } }
  private foretell(solid: On, late: On, skin: On, shadows: GPUTextureFormat[], of?: Set<Material>) {
    const dark = shadows.map((f) => this.on({ ...DEPTH, depthFormat: f }))
    for (const t of this.things) for (const [g, m] of worn(t.o as any)) { if (!m || of && !of.has(m) && !of.has(m.userData.glass)) continue; const way = t.late || m.transparent || !!m.userData.late ? 'late' : 'solid', on = way === 'late' ? late : solid; if ((t.o as any).isInstancedMesh) t.many(t.o as any, t.late); if ((t.o as any).isThrong) { t.copies!.parts[t.part].forms.forEach((f, k) => { if (!f.geo) return; for (const c of sides(m, way)) this.rec(t, m, g, way, on, c, k, f.geo); if (t.o.castShadow && !f.flat) for (const d of dark) this.rec(t, m, g, 'shadow', d, undefined, k, f.geo) }); continue } for (const c of sides(m, way)) this.rec(t, m, g, way, on, c); if (goes(t, m, 'skin')) this.rec(t, m, g, 'skin', skin); if (t.o.castShadow && goes(t, m, 'shadow')) for (const d of dark) this.rec(t, m, g, 'shadow', d); if (m.userData.glass) this.rec(t, m.userData.glass, g, 'shadow', this.on(DEPTH)); if (this.shapes.has(t.o)) this.rec(t, m, g, 'shadow', this.on(DEPTH)) }
    const { turns } = this.gpu; if (turns.SUN) return; turns.SUN = true; const sunny = this.on(solid as On & Canvas); for (const t of this.things) if ((t.o as any).sits && (!of || of.has((t.o as any).material))) this.rec(t, (t.o as any).material, -1, 'solid', sunny); turns.SUN = false
  }
  /** Asks for the shaders of a picture of these, all by themselves in the sun. Gives back those that are not there yet. */
  sitting(who: Object3D[], solid: On, sun: GPUTextureFormat): Pipe[] {
    const dark = this.on({ ...DEPTH, depthFormat: sun }), all: Pipe[] = []; who.forEach((o, i) => this.gather(o, false, undefined, !i, true))
    const { shapes } = this.gpu; shapes.asking = true; try { for (const t of this.things) { const o = t.o as any, m = o.material as Material; for (const r of [this.rec(t, m, -1, 'solid', solid), o.castShadow ? this.rec(t, m, -1, 'shadow', dark) : undefined]) if (r && !r.pipe.made && !r.pipe.dead) all.push(r.pipe) } } finally { shapes.asking = false } return all
  }
  /** Whatever throws its shadow and is in here has its shape drawn for whoever wants its outline: see near(). */ readonly shapes = new Set<Object3D>()
  /** What draws the depth, and nothing else, of bodies one looks through (material.userData.glass), and of those in shapes. */
  near(late: Rec[], sight: Sight): [Rec[], Rec[]] {
    const on = this.on(DEPTH), glass: Rec[] = []; for (const r of late) { const m = r.m.userData.glass as Material | undefined, d = m && this.rec(r.of, m, r.group, 'shadow', on); if (d) glass.push(d) } if (!this.shapes.size) return [glass, []]
    const { mask } = sight, { list } = this; sight.mask = -1; this.list = []; const shapes = this.pick('shadow', sight, on, (o) => this.shapes.has(o)); sight.mask = mask; this.list = list; return [glass, shapes]
  }
  private list: Rec[] = []
  /** Everything of one way that an eye sees, in the order in which it is best drawn. */
  pick(way: Way, sight: Sight, on: On, want?: (o: Object3D) => boolean, all = false): Rec[] {
    const { gpu, list } = this; list.length = 0; const { at, dir } = sight; let seen = 0
    const bit = BIT[way]; for (const t of way === 'late' ? this.lates : way === 'shadow' && !all ? this.casters : this.things) {
      const o = t.o as any, ms = o.material, lone = !Array.isArray(ms), { kind } = t; if (!(t.ways & bit) || !(o.layers.mask & sight.mask) || want && !want(o)) continue
      if (kind === 'batch') { if (lone) { const f = this.flock(t, o, sight, way); if (f.runs.length) { seen++; this.tell(o, way, sight); this.add(t, ms, -1, way, on, f.near) } } continue }
      const C = kind === 'throng' ? t.copies : kind === 'copies' ? t.many(o, t.late) : undefined; if (C) {
        if (!lone) continue; const d = kind === 'copies' ? gpu.wear(ms) : undefined, free = !!d && !d.simple && (d.stirs || !o.frustumCulled) /* its shader may move copies far from where they stand: all of them, or none */, b = free ? t.bound() : null; if (b && !sight.sees(b.center.x, b.center.y, b.center.z, b.radius)) continue; const c = C.choose(sight, way === 'shadow', free); if (c.hi < c.lo) continue; seen++; this.tell(o, way, sight)
        const { steps } = C.grades[+(way === 'shadow')]; for (let v = c.lo; v <= c.hi; v++) { const f = steps[v][t.part]; if (f && (c.card ? c.to[v] === v : c.many[v])) this.add(t, ms, -1, way, on, c.near[v], 0, v, f, c) } continue
      }
      const b = t.bound(), c = b?.center, fall = b && sight.falls ? sight.fall(c!.x, c!.y, c!.z, b.radius) : 0; if (b && (fall < 0 || !sight.falls && !sight.sees(c!.x, c!.y, c!.z, b.radius))) continue; const may = b ? sight.may(sight.lens ? c!.distanceTo(at) - b.radius : fall) : sight.lens ? 0 : sight.loose; if (b && b.radius < may * SPECK && o.isMesh && b.radius > 0 /* points, lines and sprites are as large as their material says, and what has no size gets one from its shader */) continue; this.tell(o, way, sight); if (none(o)) continue; seen++
      const far = b ? (b.center.x - at.x) * dir.x + (b.center.y - at.y) * dir.y + (b.center.z - at.z) * dir.z - (way === 'late' ? 0 : b.radius) : 0
      if (!lone) { const G = o.geometry.groups; for (let i = 0; i < G.length; i++) { const m = ms[G[i].materialIndex]; if (m) this.add(t, m, i, way, on, far, may) } } else this.add(t, ms, -1, way, on, far, may)
    }
    if (way === 'solid' || way === 'late') this.seen += seen; if (this.news.length) this.touch(this.news.splice(0), on)
    if (way === 'late') list.sort((a, b) => a.of.o.renderOrder - b.of.o.renderOrder || b.far - a.far || a.of.born - b.of.born)
    else if (way === 'shadow') list.sort((a, b) => a.order - b.order)
    // near things first, so that they hide what is behind them; within a distance whatever shares its shader stays together
    else list.sort((a, b) => a.of.o.renderOrder - b.of.o.renderOrder || a.band - b.band || a.order - b.order || a.dress.stamp - b.dress.stamp)
    return list
  }
  private add(t: Thing, m: Material, group: number, way: Way, on: On, far: number, may = 0, step = 0, form?: Step, choice?: Choice) {
    if (goes(t, m, way)) for (const c of sides(m, way)) { const r = this.rec(t, m, group, way, on, c, step, form?.geo); if (!r) return; r.form = form; r.choice = choice; t.freshen() /* before the pass begins: if the buffer of all things has to grow, the pass must get the new one */; r.far = far; if (way !== 'shadow') r.band = bucket(far); r.may = may / t.size; this.list.push(r); if (!r.pipe.used && r.pipe.made) this.news.push(r) }
  }
  /** Whoever waits for a shader waits until it has drawn once: only then is it finished everywhere. */
  private tryOut(r: Rec, on: On) {
    const { gpu } = this, { device } = gpu, { pipe } = r; pipe.tried = true
    pipe.asked = pipe.asked!.then(() => { if (gpu.device !== device || pipe.used || !this.all.has(r.of) || r.ds !== r.dress.stamp || r.ss !== r.shape.stamp) return; this.touch([r], on); return device.queue.onSubmittedWorkDone().catch(() => {}) as Promise<void> })
  }
  /** What wears a shader that has not drawn yet. */ private readonly news: Rec[] = []
  /** Has shaders draw for the first time: a little of something that wears them, on a scrap, each in a recording of its own. See Gpu.fresh(). */
  private touch(list: Rec[], on: On) {
    const { gpu } = this, { device, count } = gpu, was = { ...count }, { gone } = gpu.pictures
    for (const r of list) { if (!r.pipe.made || r.pipe.used || r.vb.some((b) => b && gone.has(b)) || r.shape.index && gone.has(r.shape.index) || r.dress.buffer && gone.has(r.dress.buffer) /* it has other copies by now, or is no longer there: the next one that wears the shader tries it */) continue; r.dress.again() /* one of its pictures may have been packed since */; if (r.ds !== r.dress.stamp || !gpu.fresh(r.pipe)) continue; const e = device.createCommandEncoder({ label: 'first use' }), pass = e.beginRenderPass(gpu.scrap(on)); this.draw(pass, [r], NOWHERE, gpu.group0({}, false, r.way), 0, true); pass.end(); device.queue.submit([e.finish()]) } Object.assign(count, was)
  }
  /** Whoever wants to know learns that a thing is about to be drawn. */
  private tell(o: any, way: Way, sight: Sight) { if (o.onBeforeRender !== NOTHING && o.onBeforeRender !== SORTING && way !== 'shadow') guard(`onBeforeRender of "${o.name || o.type}"`, () => o.onBeforeRender(this.gpu, this.root, sight.eye, o.geometry, o.material, null)) }
  private keys = new Float64Array(0); private count = new Int32Array(0); private which = new Uint8Array(0)
  /** Finds the copies of a batch that an eye sees and writes down their numbers: those of one shape in one version side by side, for one draw call, the nearest first; or strictly from far to near where things are seen through each other. */
  private flock(t: Thing, o: BatchedMesh, sight: Sight, way: Way): Flock {
    const { gpu } = this, f = t.flock, back = way === 'late'; if (f.frame === gpu.frame && f.sight === sight && f.back === back) return f; t.freshen(); f.frame = gpu.frame; f.sight = sight; f.back = back; f.runs.length = 0
    const x = o as any, info = x._instanceInfo as { visible: boolean; active: boolean; geometryIndex: number }[], G = x._geometryInfo as { start: number; count: number }[], B = t.balls!, Z = t.sizes!, cull = x.perObjectFrustumCulled, { at, dir } = sight, { runs } = f, most = G.length * 8; if (this.keys.length < info.length) { this.keys = new Float64Array(info.length * 2); this.which = new Uint8Array(info.length * 2) } if (this.count.length < most) this.count = new Int32Array(most * 2); const K = this.keys, C = this.count, V = this.which; let n = 0, near = Infinity
    const S = !back && sight.loose && !Array.isArray(o.material) ? gpu.wear(o.material)?.simple : undefined, shape = S && gpu.shapes.use(o.geometry, true), dark = way === 'shadow', had = f.known[+dark], as = S && { ...S, whole: true, dark }; if (had.of !== o.geometry || had.turn !== gpu.shapes.turn || ++had.asks > (had.waits ? 24 : 240)) Object.assign(had, { of: o.geometry, turn: gpu.shapes.turn, asks: 0, waits: false, rungs: [] }); const rungs = f.rungs = had.rungs
    const M = cull ? t.groups : undefined; for (let c = 0, N = M ? M.starts.length - 1 : 1; c < N; c++) { if (M && !sight.sees(M.balls[c * 4], M.balls[c * 4 + 1], M.balls[c * 4 + 2], M.balls[c * 4 + 3])) continue; for (let j = M ? M.starts[c] : 0, stop = M ? M.starts[c + 1] : info.length; j < stop; j++) {
      const i = M ? M.order[j] : j, q = info[i]; if (!q.active || !q.visible) continue; const a = i * 4, r = B[a + 3], fall = sight.falls ? sight.fall(B[a], B[a + 1], B[a + 2], r) : 0; if (cull && (fall < 0 || !sight.falls && !sight.sees(B[a], B[a + 1], B[a + 2], r))) continue; const dx = B[a] - at.x, dy = B[a + 1] - at.y, dz = B[a + 2] - at.z, may = sight.may(sight.lens ? Math.sqrt(dx * dx + dy * dy + dz * dz) - r : fall); if (r < may * SPECK) continue
      const g = q.geometryIndex, L = shape ? rungs[g] !== undefined ? rungs[g] : rungs[g] = gpu.shapes.rungs(o.geometry, shape, g, G[g].start, G[g].count, G[g].count / 3, as!) ?? null : null; if (L === null && shape && worth(G[g].count)) had.waits = true; V[i] = L ? version(L.off, may / Z[i]) : 0
      const far = way === 'shadow' ? 0 : Math.max(0, dx * dir.x + dy * dir.y + dz * dir.z - r); if (far < near) near = far; K[n++] = Math.floor(far * 8) * MANY + i
    } }
    f.near = near; if (!n) return f; if (way !== 'shadow') K.subarray(0, n).sort(); let first = gpu.copyRoom(n); const list = gpu.copies, what = (j: number) => { const i = K[j] % MANY; return info[i].geometryIndex * 8 + V[i] }, tell = (w: number, from: number, n: number) => runs.push(w >> 3, w & 7, from, n)
    if (back) { for (let j = n - 1, was = -1; j >= 0; j--) { const w = what(j); list[first] = t.slot + K[j] % MANY; if (w === was) runs[runs.length - 1]++; else tell(was = w, first, 1); first++ } return f }
    for (let j = 0; j < n; j++) { const w = what(j); if (!C[w]++) tell(w, 0, 0) }
    for (let j = 0; j < runs.length; j += 4) { const w = runs[j] * 8 + runs[j + 1]; runs[j + 2] = first; runs[j + 3] = C[w]; first += C[w]; C[w] = runs[j + 2] }
    for (let j = 0; j < n; j++) list[C[what(j)]++] = t.slot + K[j] % MANY
    for (let j = 0; j < runs.length; j += 4) C[runs[j] * 8 + runs[j + 1]] = 0; return f
  }
  /** Which stretch of its list of corners a thing draws: where it begins, and how long it is. */
  private span(r: Rec): [number, number] {
    const g = r.geo, R = r.swap ? null : g.drawRange, G = r.group >= 0 ? g.groups[r.group] : undefined, k = r.wire ? 2 : 1, less = r.wire?.strip ? 2 : 0, total = r.wire ? r.wire.count : (r.of.o as any).isPoints ? g.attributes.position.count : r.shape.count; let from = (R?.start ?? 0) * k, to = Math.min(total, R ? (R.start + R.count) * k - less : total)
    if (G) { from = Math.max(from, G.start * k); to = Math.min(to, (G.start + G.count) * k - less) } return [from, to - from]
  }
  /** The simpler versions of a single thing. Nothing if there are none yet, or if it has to stay as it is. */
  private simpler(r: Rec, sight: Sight, from: number, n: number, many: number): Rungs | undefined {
    const o = r.of.o as any, g = r.geo, R = r.swap ? null : g.drawRange, S = sight.loose && o.isMesh && !r.wire && r.way !== 'late' && r.way !== 'skin' && !(g as any).isInstancedBufferGeometry && (!R || R.start === 0 && R.count === Infinity) ? r.dress.simple : null
    return S ? this.gpu.shapes.rungs(g, r.shape, r.group, from, n, n / 3 * many, { ...S, ground: !!o.userData.ground, whole: !!o.isSkinnedMesh, dark: r.way === 'shadow' }) : undefined
  }
  /** Records them. few: only a triangle of each, for a shader that has never drawn. That may come pictures after they were picked, and what was chosen then no longer holds: of copies it takes the first number there is. */
  draw(pass: GPURenderPassEncoder, list: Rec[], sight: Sight, group0: GPUBindGroup, eye: number, few = false) {
    const { gpu } = this, count = gpu.count; let pipe: GPURenderPipeline | null = null, dress: GPUBindGroup | null = null, ix: GPUBuffer | undefined; const vb: (GPUBuffer | null)[] = [], vo: number[] = []; pass.setBindGroup(0, group0, [eye]); if (gpu.common) pass.setBindGroup(2, gpu.common.use(this.root))
    const wear = (b: GPUBuffer | undefined, f: GPUIndexFormat) => { if (b && b !== ix) pass.setIndexBuffer(ix = b, f) }, veiled = !few && gpu.chooser.hides(sight) && list[0]?.way === 'solid', sifted = (i: number, at: number) => { const { picked } = gpu.chooser.answers; pass.setVertexBuffer(i, vb[i] = picked, vo[i] = at) }
    for (const r of list) {
      const p = r.pipe.made, t = r.of, o = t.o as any; if (!p) { if (!r.pipe.dead && r.way === 'solid') count.waits++; if (!r.choice && !o.isBatchedMesh) { const [from, n] = this.span(r); if (n > 0) this.simpler(r, sight, from, n, 1) /* there is time to make them while it waits */ } continue } t.freshen(); if (p !== pipe) { pass.setPipeline(pipe = p); if (r.dress.m.stencilWrite) pass.setStencilReference(r.dress.m.stencilRef) } if (!r.free && r.dress.group !== dress) pass.setBindGroup(1, dress = r.dress.group)
      for (let i = 0; i < r.vb.length; i++) { const b = r.vb[i]; if (b === null) { const C = r.choice, listed = !!C || o.isBatchedMesh, at = C?.card ? few ? 0 : (C.list + (r.step - C.lo) * C.room) * 4 : r.apart ? 0 : t.slot * 4, c = C?.card ? gpu.chooser.answers.picked : listed ? gpu.copiesOn : gpu.shapes.counter(gpu.things.length / OBJ); if (vb[i] !== c || vo[i] !== at) pass.setVertexBuffer(i, vb[i] = c, vo[i] = at, r.apart ? c.size - at : 4) } else if (vb[i] !== b || vo[i] !== r.vs[i]) pass.setVertexBuffer(i, vb[i] = b, vo[i] = r.vs[i]) }
      const slotAt = r.vb.indexOf(null), s = r.shape, index = o.isPoints ? undefined /* each corner is a point, however often an index names it */ : r.wire?.buffer ?? s.index, format = r.wire ? 'uint32' : s.indexFormat
      if (few) { wear(index, format); if (index) pass.drawIndexed(Math.min(3, r.wire ? r.wire.count : s.count)); else pass.draw(o.isPoints ? 4 : Math.min(3, s.count)); continue }
      const C = r.choice, F = r.form; if (C && F) {
        const L = F.rungs, v = r.step; if (L) wear(s.thin, s.thinFormat); else wear(index, format); count.calls++; count.triangles += F.tris * C.about[v] * (C.card ? gpu.chooser.share : 1)
        if (C.card) { const at = (C.args + ((v - C.lo) * t.copies!.parts.length + t.part) * 5) * 4; if (index || L /* a simpler version always has one of its own */) pass.drawIndexedIndirect(gpu.chooser.answers.args, at); else pass.drawIndirect(gpu.chooser.answers.args, at); continue }
        const from = L ? L.base + L.at[F.v][0] : 0; if (index || L) pass.drawIndexed(F.tris * 3, C.many[v], from, 0, C.first[v]); else pass.draw(F.tris * 3, C.many[v], from, C.first[v]); continue
      }
      if (o.isBatchedMesh) {
        const { runs, rungs } = this.flock(t, o, sight, r.way); for (let j = 0; j < runs.length; j += 4) {
          const q = o._geometryInfo[runs[j]], v = runs[j + 1], L = v ? rungs[runs[j]]! : null, from = L ? L.base + L.at[v][0] : q.start, n = L ? L.at[v][1] - L.at[v][0] : q.count, many = runs[j + 3]; if (L) wear(s.thin, s.thinFormat); else wear(index, format)
          count.triangles += n / 3 * many; count.pieces++; if (n * many > HEAVY && r.way === 'solid') gpu.chooser.need(); if (veiled && (index || L) && n * many > HEAVY && slotAt >= 0) { o.getBoundingSphereAt(runs[j], _s); _s.radius += t.reach; o.getBoundingBoxAt(runs[j], _b).expandByScalar(t.reach); const a = gpu.chooser.sift(sight, gpu.copies, runs[j + 2], many, _s, _b, false, n, from); if (a) { sifted(slotAt, a[1]); pass.drawIndexedIndirect(gpu.chooser.answers.args, a[0]); continue } }
          if (slotAt >= 0 && vb[slotAt] !== gpu.copiesOn) pass.setVertexBuffer(slotAt, vb[slotAt] = gpu.copiesOn, vo[slotAt] = 0); if (index || L) pass.drawIndexed(n, many, from, 0, runs[j + 2]); else pass.draw(n, many, from, runs[j + 2]) } if (runs.length) count.calls++ /* its pieces share everything, so that each costs next to nothing more */; continue
      }
      const by = (o.geometry as DrawnBy).drawnBy; if (by && index) { wear(index, format); pass.drawIndexedIndirect(gpu.here(by.buffer), by.at); count.calls++; count.triangles += s.count / 3 * by.about; continue }
      const g = r.geo, [from, n] = this.span(r); if (n <= 0) continue
      const many = o.isInstancedMesh ? copiesOf(o) : (g as any).isInstancedBufferGeometry ? manyOf(g as any) : 1; if (many <= 0) continue; const first = r.apart ? t.slot : r.vb.includes(null) || many > 1 || (g as any).isInstancedBufferGeometry ? 0 : t.slot, down = r.way === 'shadow' && !sight.lens ? sight.dir : null
      const balls = (g as Strewn).balls; if (balls && index) { // neighbours in the list are neighbours in the world, so they come in a few runs; a small gap is drawn along
        wear(index, format); const { rise } = g as Strewn; let some = false; for (let i = 0, a = -1, b = 0; i <= many; i++) {
          const k = i * 4, seen = i < many && sight.sees(balls[k], balls[k + 1], balls[k + 2], balls[k + 3]) && !(down && rise && sunny(rise, k, down))
          if (a >= 0 && (i === many || seen && i - b > 8)) { pass.drawIndexed(n, b - a + 1, from, 0, a); count.pieces++; some = true; count.triangles += n / 3 * (b - a + 1); a = -1 } if (seen) { if (a < 0) a = i; b = i }
        } if (some) count.calls++
        continue
      }
      const L = this.simpler(r, sight, from, n, many)
      if (L && L.at[0].length > 2) { // squares, of which each is in sight or not, and as fine as it lies there
        const B = t.round(L), rise = down && L.rise && upright(o.matrixWorld.elements) ? L.rise : null, last = L.at[0].length - 1; let some = false; for (let q = 0, a = 0, was = -1; q <= last; q++) {
          const k = q * 4, x = B[k], y = B[k + 1], z = B[k + 2], v = q < last && sight.sees(x, y, z, B[k + 3]) && !(rise && sunny(rise, k, down!)) ? version(L.off, sight.may(sight.lens ? Math.hypot(x - sight.at.x, y - sight.at.y, z - sight.at.z) - B[k + 3] : 0) / t.size) : -1; if (v === was) continue
          if (was >= 0) { const A = L.at[was], c = A[q] - A[a]; if (was) wear(s.thin, s.thinFormat); else wear(index, format); pass.drawIndexed(c, many, (was ? L.base : L.from) + A[a], 0, first); count.pieces++; count.triangles += c / 3 * many; some = true } a = q; was = v
        } if (some) count.calls++; continue
      }
      const v = L ? version(L.off, r.may) : 0; let at = from, much = n; if (L && v) { const [a, b] = L.at[v]; at = L.base + a; much = b - a }
      if (much > HEAVY && r.way === 'solid') gpu.chooser.need(); if (veiled && r.apart && much > HEAVY && (v || index) && slotAt >= 0) { const b = t.bound(); if (b) { ONE_SLOT[0] = t.slot; if (o.isSkinnedMesh) b.getBoundingBox(_b); else { if (!g.boundingBox) g.computeBoundingBox(); _b.copy(g.boundingBox!).applyMatrix4(o.matrixWorld); if (r.dress.stirs) _b.expandByScalar(b.radius * 0.25) } const a = gpu.chooser.sift(sight, ONE_SLOT, 0, 1, b, _b, true, much, at); if (a) { if (v) wear(s.thin, s.thinFormat); else wear(index, format); sifted(slotAt, a[1]); pass.drawIndexedIndirect(gpu.chooser.answers.args, a[0]); count.calls++; count.triangles += much / 3 * gpu.chooser.share; continue } } }
      if (v) { wear(s.thin, s.thinFormat); pass.drawIndexed(much, many, at, 0, first); count.calls++; count.triangles += much / 3 * many; continue }
      wear(index, format); if (o.isPoints) pass.draw(4, n, 0, from); else if (index) pass.drawIndexed(n, many, from, 0, first); else pass.draw(n, many, from, first); count.calls++; count.triangles += o.isMesh ? n / 3 * many : 0
    }
    count.things += list.length
  }
}
/** The determinant of a matrix whose last row is 0 0 0 1. */
const turned = ({ elements: e }: M4) => e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5])
/** Do its front sides turn the other way round, as in a mirror? A skin goes where its bones are: a left hand may be a right one whose bones are mirrored. */
/** Does it stand in an opening, or one of its copies? Then its shadow is cut off there too, which takes a shader of its own. */
const halved = (o: { paint?: Paint; halved?: boolean }) => (o.paint?.gate ?? 0) > 0 || !!o.halved
const insideOut = (o: any) => !o.isInstancedMesh && !o.isBatchedMesh && (o.isSkinnedMesh ? turned(o.bindMode === 'attached' ? o.bindMatrix : o.matrixWorld) * turned(o.skeleton.bones[0].matrixWorld) * turned(o.skeleton.boneInverses[0]) : turned(o.matrixWorld)) < 0
/** Is it drawn this way? What one looks through throws a shadow if its mesh was told to (g.add() and models leave glass without); the panes of something solid let the light in. */
const goes = (t: Thing, m: Material, way: Way) => { const late = t.late || m.transparent || !!m.userData.late; return m.visible && (way === 'shadow' ? !late || !!m.userData.casts || !t.late && t.o.castShadow && !Array.isArray((t.o as any).material) : way === 'skin' ? late && !!m.userData.skin : late === (way === 'late')) }
/** All of these ways as bits; nothing for what cannot be drawn at all. */
const BIT: Record<Way, number> = { solid: 1, late: 2, shadow: 4, skin: 8 }, waysOf = (t: Thing, { material: m, geometry: g, castShadow }: any) => { // what goes() says of each of them, all at once
  if (!m || empty(g)) return 0; if (Array.isArray(m)) return 15; if (!m.visible) return 0; const { userData: u } = m; return t.late || m.transparent || u.late ? BIT.late | (u.skin ? BIT.skin : 0) | (u.casts || !t.late && castShadow ? BIT.shadow : 0) : BIT.solid | BIT.shadow
}
/** What one looks through from both sides is drawn twice if it writes depth, as three.js does it: first its far side, then its near one. So both are seen, and in the right order. */
const TWICE: (GPUCullMode | undefined)[] = ['front', 'back'], ONCE: typeof TWICE = [undefined], sides = (m: Material, way: Way) => way === 'late' && m.side === DoubleSide && m.transparent && writes(m) && !m.forceSinglePass && !(m as any).isShader ? TWICE : ONCE
/** Does it hide what is drawn behind it later? The materials of three.js do until somebody says depthWrite: false; glows and dust do not. */
export const writes = (m: Material) => m.depthWrite && m.depthTest
/** Does all of a piece of ground lie in the sun, whatever stands before it? Then none of its own shadow is missed: what a hill shades is found behind its other side, which does not. down: the way the light goes. */
const sunny = (rise: Float32Array, k: number, down: Vector3) => Math.max(-rise[k] * down.x, -rise[k + 1] * down.x) + Math.max(-rise[k + 2] * down.z, -rise[k + 3] * down.z) < -down.y - 0.02
const upright = (e: ArrayLike<number>) => e[0] === 1 && e[5] === 1 && e[10] === 1
/** So many corners are worth asking whether anybody sees them. */
const HEAVY = 2400, ONE_SLOT = new Uint32Array(1)
/** More copies than one batch can have. */
const MANY = 2 ** 21
const NOWHERE = new Sight()
const NOTHING = Object3D.prototype.onBeforeRender, /** What three.js does there for its own renderer. */ SORTING = BatchedMesh.prototype.onBeforeRender
const empty = (g: BufferGeometry) => { if (g.attributes.position) return false; for (const _ in g.attributes) return false; return true }
/** What it wears, with the number of the group that wears it: -1 for all of it. */
const worn = (o: any): [number, Material | undefined][] => Array.isArray(o.material) ? (o.geometry as BufferGeometry).groups.map((G, i) => [i, o.material[G.materialIndex!]]) : [[-1, o.material]]
/** Is there nothing of it to draw just now? */
const none = (o: any) => { const g = o.geometry; return g.drawRange.count === 0 || g.instanceCount === 0 || o.isInstancedMesh && o.count === 0 }
/** A batch that was disposed of has lost its lists: nothing of it can be drawn. */
const gone = (o: any) => { if (!short.has(o)) { short.add(o); report(new Error(`The BatchedMesh "${o.name || 'without a name'}" has been disposed of and is still in the scene, so it is not drawn.\n  Fix: take it out of the scene before you call dispose(), or make a new one.`)) } }
const bucket = (far: number) => far <= 1 ? 0 : Math.ceil(Math.log2(far) * 1.5)
/** A card refuses the whole picture when it is to draw more copies than a list has. */
const short = new WeakSet<object>(), fewer = (x: object, name: string, asked: number, there: number) => { if (asked === Infinity || short.has(x)) return there; short.add(x); warn(`"${name}" is to be drawn ${asked} times, but its lists have only ${there} copies.`, 'Make instanceMatrix, instanceColor and whatever else belongs to each copy as long as the largest count you will ever set.'); return there }
const copiesOf = (o: InstancedMesh & { perCopy?: Record<string, InstancedBufferAttribute> }) => { let n = Math.min(o.instanceMatrix.count, o.instanceColor?.count ?? Infinity); for (const k in o.perCopy) n = Math.min(n, o.perCopy[k].count); return o.count > n ? fewer(o, o.name || o.type, o.count, n) : o.count }
const manyOf = (g: BufferGeometry & { instanceCount: number }) => { let n = Infinity; const { attributes: A, instanceCount: want = Infinity } = g; for (const k in A) { const a = A[k] as any, d = a.data; if (d?.onCard) n = Math.min(n, Math.floor(d.onCard.size / (d.stride * d.array.BYTES_PER_ELEMENT)) - (d.start ?? 0)); else if (a.isInstancedBufferAttribute || d?.isInstancedInterleavedBuffer) n = Math.min(n, a.count) } return n === Infinity ? want === Infinity ? 1 : want : want > n ? fewer(g, g.name || g.type, want, n) : want }
export type { EyeValues }
export { Sight }
export { Vector4, _c }
