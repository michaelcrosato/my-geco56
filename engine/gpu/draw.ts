// From a tree of three.js objects to draw calls. Every thing that can be drawn has a place in one big buffer; what does not move costs nothing there.
// For each eye the things in sight are picked, put in order and recorded, with as few changes between two calls as possible.
import { BatchedMesh, DoubleSide, InstancedBufferAttribute, Matrix4, Mesh, Object3D, Sphere, Vector3, Vector4, type BufferGeometry, type Camera, type InstancedMesh, type Light, type Material, type Matrix4 as M4, type Skeleton, type SkinnedMesh, type Vector2 } from 'three'
import { guard, report, warn } from '../core/errors'
import type { EyeValues } from './globals'
import { OBJ, type Canvas, type Gpu, type Pipe } from './gpu'
import type { Dress, Program, Way, Wearer } from './shader'
import { layoutOf, type Layout, type Shape, type Stream } from './shapes'

/** What a thing wears besides its material: another colour, a flash, light of its own. Several meshes may share one. Put it on a mesh as mesh.paint. there: how much of it is there, 0 to 1, as a fine grid of holes; say 1 from the start, so that its shader is ready when it goes. */
export interface Paint { tint?: Vector4; flash?: Vector4; fill?: number; color?: Vector4; there?: number }
/** What a copy in a BatchedMesh may have of its own, by its number: mesh.each = [{ paint }, …]. bones: where its numbers begin in the list of all bones (gpu.boneRoom); shaders read that as o.more.y. reach: how many metres its shader may move it out of its shape. */
export interface Copy { paint?: Paint; bones?: number; reach?: number }
interface Rec { m: Material; group: number; /** Its shader asks nothing of the material. */ free: boolean; way: Way; on: number; dress: Dress; ds: number; shape: Shape; ss: number; /** What its copies had when it was made, and whether it stood the other way round: a thing has several of these, for the picture and for its shadow, and each has to notice by itself. */ extra: Stream[]; mirrored: boolean; wear: string; pipe: Pipe; vb: (GPUBuffer | null)[]; vs: number[]; order: number; partly: boolean; shaded: boolean; wire?: { buffer: GPUBuffer; count: number }; far: number; of: Thing; swap: boolean; /** Only this side of it is left out, whatever its material says. */ cull?: GPUCullMode }
/** three.js keeps shadows off a mesh until it is told to let them fall on it, and most who make one of their own forget that. Here they fall on every mesh, unless somebody says receiveShadow = false. What three.js itself writes there while the object is made, before it is a mesh, does not count. */
Object.defineProperty(Mesh.prototype, 'receiveShadow', { configurable: true, get(this: any) { return !this._unshaded }, set(this: any, on: boolean) { if (this.isMesh) this._unshaded = !on } })
/** The copies of a batch that an eye sees. runs: of which shape, where their numbers begin in the list of the card, how many. */
interface Flock { frame: number; sight?: Sight; back: boolean; /** Metres to the nearest. */ near: number; runs: number[] }
let made = 0
class Thing {
  slot = -1; n = 1; seen = 0; fresh = 0; readonly ball = new Sphere(); recs: Rec[] = []; wear: Wearer = { key: '', flags: {} }; wearOf = ''; bones = -1; boneCount = 0; late = false; extra: Stream[] = []; geo: BufferGeometry | null = null
  readonly was = new Float64Array(12).fill(NaN); private paint = new Float32Array(10); painted = false
  /** Of a batch: a ball round every copy, and what it looked like when they were made. */ balls?: Float32Array; readonly flock: Flock = { frame: -1, back: false, near: 0, runs: [] }; private mv = -1; private cv = -1; private gn = -1
  readonly born = made++; /** Materials that do not go with its geometry, and as what both were when that was told. */ bad?: Map<Material, string>
  constructor(readonly o: Object3D, readonly gpu: Gpu) { if ((o as any).geometry?.morphAttributes?.position?.length) warn(`"${o.name || o.type}" has morph targets, which are not drawn.`, 'Move its parts with bones, or its corners with hook(material, { vertex }).') }
  /** Its place, colours and bones, as they are now. Done once per picture, for whatever is drawn. */
  freshen() {
    const { gpu, o } = this; if (this.fresh === gpu.frame) return; this.fresh = gpu.frame; const x = o as any
    if (x.isBatchedMesh) return this.batch(x)
    if (this.slot < 0) { this.slot = gpu.slot(); const d = gpu.things, a = this.slot * OBJ; d.fill(0, a, a + OBJ); d.fill(1, a + 12, a + 16); d[a + 27] = 1; d[a + 26] = (this.born * 0.618) % 1; gpu.touched(this.slot) }
    const e = o.matrixWorld.elements, w = this.was, d = gpu.things, at = this.slot * OBJ, mid = x.isSprite ? x.center as Vector2 : null, e8 = mid ? mid.x : e[8], e9 = mid ? mid.y : e[9] // a sprite has no depth: its middle stands there
    if (e[0] !== w[0] || e[4] !== w[1] || e8 !== w[2] || e[12] !== w[3] || e[1] !== w[4] || e[5] !== w[5] || e9 !== w[6] || e[13] !== w[7] || e[2] !== w[8] || e[6] !== w[9] || e[10] !== w[10] || e[14] !== w[11]) {
      w[0] = e[0]; w[1] = e[4]; w[2] = e8; w[3] = e[12]; w[4] = e[1]; w[5] = e[5]; w[6] = e9; w[7] = e[13]; w[8] = e[2]; w[9] = e[6]; w[10] = e[10]; w[11] = e[14]; for (let i = 0; i < 12; i++) d[at + i] = w[i]; gpu.touched(this.slot)
    }
    const p = x.paint as Paint | undefined; if (p || this.painted) {
      const q = this.paint, t = p?.tint, f = p?.flash, l = p?.fill ?? 0, k = p?.there ?? 1; this.painted = !!t || !!f || !!l || k !== 1
      if (q[0] !== Math.fround(t?.x ?? 0) || q[1] !== Math.fround(t?.y ?? 0) || q[2] !== Math.fround(t?.z ?? 0) || q[3] !== Math.fround(t?.w ?? 0) || q[4] !== Math.fround(f?.x ?? 0) || q[5] !== Math.fround(f?.y ?? 0) || q[6] !== Math.fround(f?.z ?? 0) || q[7] !== Math.fround(f?.w ?? 0) || q[8] !== Math.fround(l) || q[9] !== Math.fround(k)) {
        q[0] = t?.x ?? 0; q[1] = t?.y ?? 0; q[2] = t?.z ?? 0; q[3] = t?.w ?? 0; q[4] = f?.x ?? 0; q[5] = f?.y ?? 0; q[6] = f?.z ?? 0; q[7] = f?.w ?? 0; q[8] = l; q[9] = k; for (let i = 0; i < 9; i++) d[at + 16 + i] = q[i]; d[at + 27] = k; gpu.touched(this.slot)
      }
    }
    if (x.isSkinnedMesh) this.bend(x, at)
  }
  /** Rows of world × bone × how the skin was bound, so that a corner goes straight to its place in the world. */
  private bend(o: SkinnedMesh, at: number) {
    const { gpu } = this, s = o.skeleton as Skeleton & { _on?: { frame: number; at: number; bind: M4; n: number } }, n = s.bones.length, straight = o.bindMode === 'attached'; let k = straight ? s._on : undefined
    if (!k || k.n !== n || !same(k.bind, o.bindMatrix)) { if (this.boneCount !== n && this.bones >= 0) { gpu.boneDone(this.bones, this.boneCount); this.bones = -1 } if (this.bones < 0) { this.bones = gpu.boneRoom(n); this.boneCount = n } k = { frame: 0, at: this.bones, bind: o.bindMatrix.clone(), n }; if (straight && !s._on) s._on = k }
    if (gpu.things[at + 25] !== k.at) { gpu.things[at + 25] = k.at; gpu.touched(this.slot) }
    if (k.frame === gpu.frame) return; k.frame = gpu.frame; const to = gpu.bones, B = o.bindMatrix.elements, plain = isOne(B), before = straight ? null : _pre.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).elements; let c = k.at * 4
    for (let i = 0; i < n; i++, c += 12) {
      let W: ArrayLike<number> = s.bones[i].matrixWorld.elements, I: ArrayLike<number> = s.boneInverses[i].elements; if (before) W = times(before, W, _w); if (!plain) I = times(I, B, _i)
      const a = W[0], b = W[1], e = W[2], f = W[4], g = W[5], h = W[6], j = W[8], l = W[9], m = W[10]
      to[c] = a * I[0] + f * I[1] + j * I[2]; to[c + 1] = a * I[4] + f * I[5] + j * I[6]; to[c + 2] = a * I[8] + f * I[9] + j * I[10]; to[c + 3] = a * I[12] + f * I[13] + j * I[14] + W[12]
      to[c + 4] = b * I[0] + g * I[1] + l * I[2]; to[c + 5] = b * I[4] + g * I[5] + l * I[6]; to[c + 6] = b * I[8] + g * I[9] + l * I[10]; to[c + 7] = b * I[12] + g * I[13] + l * I[14] + W[13]
      to[c + 8] = e * I[0] + h * I[1] + m * I[2]; to[c + 9] = e * I[4] + h * I[5] + m * I[6]; to[c + 10] = e * I[8] + h * I[9] + m * I[10]; to[c + 11] = e * I[12] + h * I[13] + m * I[14] + W[14]
    }
    gpu.boneTouched(k.at, n)
  }
  /** Every copy in a batch is a thing of its own, all side by side. */
  private batch(o: any) {
    const { gpu } = this, most = o._maxInstanceCount as number, info = o._instanceInfo as { visible: boolean; active: boolean; geometryIndex: number }[]; if (this.slot < 0 || this.n !== most) { if (this.slot >= 0) gpu.unslot(this.slot, this.n); this.n = most; this.slot = gpu.slot(most); this.balls = new Float32Array(most * 4); this.mv = -1 }
    const M = o._matricesTexture, C = o._colorsTexture, each = o.each as (Copy | undefined)[] | undefined, e = o.matrixWorld.elements, w = this.was, still = e[0] === w[0] && e[5] === w[5] && e[10] === w[10] && e[12] === w[3] && e[13] === w[7] && e[14] === w[11] && e[1] === w[4] && e[4] === w[1]; if (this.mv === M.version && this.cv === (C?.version ?? 0) && this.gn === info.length && still && !each) return
    this.mv = M.version; this.cv = C?.version ?? 0; this.gn = info.length; w.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]); const src = M.image.data as Float32Array, col = C?.image.data as Float32Array | undefined, d = gpu.things, one = isOne(e), balls = this.balls!
    for (let i = 0; i < info.length; i++) {
      if (!info[i].active) continue; const s = i * 16; let q: ArrayLike<number> = src, k = s; if (!one) { q = times(e, src.subarray(s, s + 16), _w); k = 0 } const a = (this.slot + i) * OBJ
      d[a] = q[k]; d[a + 1] = q[k + 4]; d[a + 2] = q[k + 8]; d[a + 3] = q[k + 12]; d[a + 4] = q[k + 1]; d[a + 5] = q[k + 5]; d[a + 6] = q[k + 9]; d[a + 7] = q[k + 13]; d[a + 8] = q[k + 2]; d[a + 9] = q[k + 6]; d[a + 10] = q[k + 10]; d[a + 11] = q[k + 14]
      if (col) { const c = i * 4; d[a + 12] = col[c]; d[a + 13] = col[c + 1]; d[a + 14] = col[c + 2]; d[a + 15] = col[c + 3] } else d.fill(1, a + 12, a + 16); d.fill(0, a + 16, a + 27); d[a + 26] = i
      const own = each?.[i], P = own?.paint, T = P?.tint, F = P?.flash; if (own?.bones) d[a + 25] = own.bones; if (T) { d[a + 16] = T.x; d[a + 17] = T.y; d[a + 18] = T.z; d[a + 19] = T.w } if (F) { d[a + 20] = F.x; d[a + 21] = F.y; d[a + 22] = F.z; d[a + 23] = F.w } if (P?.fill) d[a + 24] = P.fill; d[a + 27] = P?.there ?? 1
      const g = o._geometryInfo[info[i].geometryIndex]; if (!g.boundingSphere) o.getBoundingSphereAt(info[i].geometryIndex, _s); const b = g.boundingSphere ?? _s, x = b.center.x, y = b.center.y, z = b.center.z
      balls[i * 4] = q[k] * x + q[k + 4] * y + q[k + 8] * z + q[k + 12]; balls[i * 4 + 1] = q[k + 1] * x + q[k + 5] * y + q[k + 9] * z + q[k + 13]; balls[i * 4 + 2] = q[k + 2] * x + q[k + 6] * y + q[k + 10] * z + q[k + 14]
      balls[i * 4 + 3] = b.radius * Math.sqrt(Math.max(q[k] ** 2 + q[k + 1] ** 2 + q[k + 2] ** 2, q[k + 4] ** 2 + q[k + 5] ** 2 + q[k + 6] ** 2, q[k + 8] ** 2 + q[k + 9] ** 2 + q[k + 10] ** 2)) + (own?.reach ?? 0)
    }
    gpu.touched(this.slot, info.length)
  }
  /** A ball round it in the world. Nothing for what must always be drawn. */
  bound(): Sphere | null {
    const o = this.o as any; if (!o.frustumCulled) return null; const g = o.geometry as BufferGeometry, b = this.ball
    if (o.isSkinnedMesh) { if (o.boundingSphere) return b.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.skeleton as Skeleton, one = s.bones[0]; b.copy(g.boundingSphere!); b.radius *= 1.6; return one ? b.applyMatrix4(o.bindMatrix).applyMatrix4(s.boneInverses[0]).applyMatrix4(one.matrixWorld) : b.applyMatrix4(o.matrixWorld) }
    if (o.isSprite) { b.center.set(0, 0, 0); b.radius = 0.7072 + Math.hypot(o.center.x - 0.5, o.center.y - 0.5); b.applyMatrix4(o.matrixWorld); if (!o.material.sizeAttenuation) b.radius = 1e9 /* it is as wide as it is far away */; return b }
    let s: Sphere | null = o.boundingSphere ?? null; if (!s && o.isInstancedMesh) { o.computeBoundingSphere(); s = o.boundingSphere } if (!s) { if (!g.boundingSphere) g.computeBoundingSphere(); s = g.boundingSphere } return b.copy(s!).applyMatrix4(o.matrixWorld)
  }
  /** Stops listening to the batch it stands for. */ off?: () => void
  drop() { this.off?.(); this.off = undefined; if (this.slot >= 0) this.gpu.unslot(this.slot, this.n); if (this.bones >= 0) { this.gpu.boneDone(this.bones, this.boneCount); const s = (this.o as any).skeleton; if (s?._on?.at === this.bones) s._on = undefined } this.slot = this.bones = -1; this.was.fill(NaN); this.recs = []; delete (this.o as any)._thing }
}
const _now: Stream[] = [], _pre = new Matrix4(), _w = new Float64Array(16), _i = new Float64Array(16), _s = new Sphere(), _c = new Vector3(), ONE = new Matrix4().elements, LONE = new InstancedBufferAttribute(new Float32Array(ONE), 16)
const isOne = (e: ArrayLike<number>) => { for (let i = 0; i < 16; i++) if (e[i] !== ONE[i]) return false; return true }
const same = (a: M4, b: M4) => { const x = a.elements, y = b.elements; for (let i = 0; i < 16; i++) if (x[i] !== y[i]) return false; return true }
/** a × b for matrices whose last row is 0 0 0 1. */
function times(a: ArrayLike<number>, b: ArrayLike<number>, to: Float64Array) { for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = c === 3 ? 1 : 0; to[c * 4] = a[0] * x + a[4] * y + a[8] * z + a[12] * w; to[c * 4 + 1] = a[1] * x + a[5] * y + a[9] * z + a[13] * w; to[c * 4 + 2] = a[2] * x + a[6] * y + a[10] * z + a[14] * w; to[c * 4 + 3] = w } return to }

/** The planes that bound what an eye sees. */
export class Sight {
  readonly p = new Float64Array(40); /** So many numbers of it count: four to a plane. */ private n = 24; /** Bits of the layers it sees. */ mask = 1; /** Whose eye it is, for things that want to know before they are drawn. */ eye?: Camera; readonly at = new Vector3(); readonly dir = new Vector3()
  /** From the matrix that takes the world to the screen (depth 0 to 1, either way round). */
  from(m: M4): this {
    const e = m.elements, p = this.p, row = (i: number) => [e[i], e[i + 4], e[i + 8], e[i + 12]], x = row(0), y = row(1), z = row(2), w = row(3)
    ;[[w, x, 1], [w, x, -1], [w, y, 1], [w, y, -1], [z, z, 0], [w, z, -1]].forEach(([a, b, s]: any, i) => { let l = 0; for (let k = 0; k < 4; k++) { p[i * 4 + k] = a[k] + b[k] * s; if (k < 3) l += p[i * 4 + k] ** 2 } l = Math.sqrt(l) || 1; if (l < 1e-9) l = 1; for (let k = 0; k < 4; k++) p[i * 4 + k] /= l }); this.n = 24; return this
  }
  /** Other sides than the four that from() found: at most eight planes that look inwards. */
  within(sides: number[]) { this.p.copyWithin(sides.length, 16, 24); this.p.set(sides); this.n = sides.length + 8 }
  sees(x: number, y: number, z: number, r: number) { const { p, n } = this; for (let i = 0; i < n; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true }
}
/** A geometry whose number of copies only the card knows: five whole numbers in a buffer of usage INDIRECT, as drawIndexedIndirect takes them, written by some Work. about: at most so many, for g.render.info. */
export type DrawnBy = BufferGeometry & { drawnBy?: { buffer: GPUBuffer; at: number; about: number } }
/** A geometry of many copies that says where in the world each of them lies: a ball round it (x, y, z, radius). Every eye and every shadow then draws only those it sees. */
export type Strewn = BufferGeometry & { balls?: Float32Array }
/** What only depth is drawn on. */
export const DEPTH: Canvas = { w: 1, h: 1, colors: [], fine: [], formats: [], depthFormat: 'depth32float', samples: 1 }
/** Where things are drawn: what the pictures of a target are made of. */
interface On { id: number; formats: GPUTextureFormat[]; depthFormat?: GPUTextureFormat; samples: number }

export class Drawer {
  /** Everything in the scene that can be drawn, as found by gather(). */ readonly things: Thing[] = []; readonly lights: Light[] = []
  private ons = new Map<string, On>(); private all = new Set<Thing>(); private turn = 0; private orders = new WeakMap<Pipe, number>()
  /** Things that have a simpler shape in shadows. */ shades?: Map<Mesh, BufferGeometry>
  /** How many things were in sight last. */ seen = 0; private root!: Object3D
  constructor(readonly gpu: Gpu) {}
  /** A new scene begins: everything in the one before is let go at once, not only when nobody has seen it for a while. What stays is found again. */
  leave() { for (const t of this.all) t.drop(); this.all.clear(); this.things.length = this.lights.length = this.list.length = 0; (this as any).root = undefined }
  /** Walks through a tree. late: all in it is drawn after what is solid. all: for making things ready, also what is hidden now but may show at any moment: levels of detail, and whatever says so itself (rests: true). */
  gather(root: Object3D, late = false, eye?: Camera, fresh = true, all = false) {
    if (fresh) { this.root = root; this.things.length = 0; this.lights.length = 0 } const { gpu, things, lights } = this, now = gpu.frame
    const walk = (o: Object3D) => {
      const x = o as any; if (!o.visible && !(all && (o === root || x.rests || (o.parent as any)?.isLOD))) return
      if (x.isMesh || x.isLine || x.isPoints || x.isSprite) { let t = x._thing as Thing | undefined; if (!t) { t = new Thing(o, gpu); Object.defineProperty(x, '_thing', { value: t, enumerable: false, configurable: true, writable: true }) } t.seen = now; t.late = late; this.all.add(t); things.push(t) }
      else if (x.isLight) lights.push(x); else if (x.isLOD && x.autoUpdate && eye) x.update(eye)
      const c = o.children; for (let i = 0; i < c.length; i++) walk(c[i])
    }
    walk(root); if (++this.turn % 150 === 0) for (const t of this.all) if (now - t.seen > 600) { t.drop(); this.all.delete(t) }
  }
  on(c: Canvas): On { const key = `${c.formats.join()}|${c.depthFormat}|${c.samples}|${this.gpu.turned}`; let o = this.ons.get(key); if (!o) this.ons.set(key, o = { id: this.ons.size + 1, formats: c.formats, depthFormat: c.depthFormat, samples: c.samples }); return o }

  /** What kind of wearer a thing is for a shader. */
  private wearer(t: Thing, shape: Shape): Wearer {
    const o = t.o as any, g = o.geometry as BufferGeometry, A = g.attributes, partly = o.paint?.there !== undefined, shaded = !o.isMesh || o.receiveShadow, key = `${shape.stamp}${o.instanceColor ? 'c' : ''}${partly ? 'p' : ''}${shaded ? '' : 's'}`; if (t.wearOf === key) return t.wear; t.wearOf = key; const c = A.color, copies = t.extra.length > 0
    const flags = { NORMAL: !!A.normal, UV: !!A.uv, COLOR: c ? c.itemSize === 4 ? 4 : 3 : 0, COLOR_TYPE: c?.itemSize === 4 ? 'vec4f' : 'vec3f', SKIN: !!o.isSkinnedMesh, MANY: !!(g as any).isInstancedBufferGeometry, COPIES: copies, COPY_COLOR: copies && !!o.instanceColor, SWAY: !!A.gSway, POINTS: !!o.isPoints, SPRITE: !!o.isSprite, BATCH: !!o.isBatchedMesh, PARTLY: partly, NO_SHADE: !shaded } as any
    return t.wear = { key: Object.values(flags).map(Number).join('') + (c ? c.itemSize : ''), flags }
  }
  private rec(t: Thing, m: Material, group: number, way: Way, on: On, cull?: GPUCullMode): Rec | undefined {
    const { gpu } = this, o = t.o as any, dress = gpu.wear(m); if (!dress) return; const low = way === 'shadow' ? this.shades?.get(o) : undefined, geo = low ?? o.geometry, shape = gpu.shapes.use(geo, !!o.isBatchedMesh); let r: Rec | undefined; for (const x of t.recs) if (x.m === m && x.group === group && x.way === way && x.on === on.id && x.swap === !!low && x.cull === cull) { r = x; break }
    // One of a kind that is drawn in batches is a batch of one, for the same shader: whoever takes it out of its batch (a chest that opens, a tile that turns red) sees no gap.
    if (o.isInstancedMesh) { shape.copied = true; this.copies(t, o) } else if (t.extra.length || shape.copied && !t.recs.length && o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !geo.isInstancedBufferGeometry) { const one = gpu.shapes.own('im', LONE).stream; if (t.extra[0] !== one) { t.extra = [one]; t.wearOf = '' } }
    const mirrored = insideOut(o), partly = o.paint?.there !== undefined, shaded = o.receiveShadow as boolean
    if (r && (r.pipe.made || !gpu.patient) && r.ds === dress.stamp && r.ss === shape.stamp && r.shape === shape && r.partly === partly && r.shaded === shaded && r.mirrored === mirrored && r.extra === t.extra && r.vb.length) return r
    const sign = `${dress.stamp} ${shape.stamp}`; if (t.bad?.get(m) === sign || empty(geo)) return; const streams = t.extra.length ? [...shape.streams, ...t.extra] : shape.streams; let w: Wearer, p: Program, layout: Layout
    try { w = this.wearer(t, shape); p = dress.program(w, way, on.samples); layout = layoutOf(streams, p.attrs, `"${o.name || m.name || m.type}"`, !!o.isPoints, !!o.isBatchedMesh) } catch (e) { (t.bad ??= new Map()).set(m, sign); report(e); return } // it stays unseen until it is mended; whatever else there is can be drawn
    const wire = (m as any).wireframe && o.isMesh ? gpu.shapes.wires(geo) : undefined
    const pipe = gpu.pipe(p, dress.layout, layout, dress.state(way, cull), wire || o.isLineSegments ? 'line-list' : o.isLine ? 'line-strip' : o.isPoints ? 'triangle-strip' : 'triangle-list', mirrored, on, way); if (!this.orders.has(pipe)) this.orders.set(pipe, ++made)
    // Its material was changed: it goes on as it was until the shader is there.
    if (r && !pipe.made && r.pipe.made && r.ds !== dress.stamp && r.shape === shape && r.ss === shape.stamp && r.extra === t.extra) { const was = dress.before(r.ds); if (was) { r.dress = was; return r } }
    if (r && !pipe.made && r.pipe.made && r.ds === dress.stamp && r.shape === shape && r.ss === shape.stamp && r.extra === t.extra) return r // only what it wears is new, such as holes: it goes on as it was until the shader is there
    const next: Rec = { m, group, way, on: on.id, dress, ds: dress.stamp, shape, ss: shape.stamp, extra: t.extra, mirrored, wear: w.key, pipe, vb: layout.from.map((i) => i < 0 ? null : streams[i].buffer), vs: layout.from.map((i) => i < 0 ? 0 : streams[i].start), order: this.orders.get(pipe)!, free: !!p.free, partly, shaded, wire, far: 0, of: t, swap: !!low, cull }
    if (r) t.recs[t.recs.indexOf(r)] = next; else t.recs.push(next); if (pipe.asked && !pipe.tried && !gpu.idle) this.tryOut(next, on); return next
  }
  /** The matrices and colours of the copies of an InstancedMesh, and what else it brings for each of them: mesh.perCopy = { aFade: attribute }. Meshes may share these lists. */
  private copies(t: Thing, o: InstancedMesh & { perCopy?: Record<string, InstancedBufferAttribute> }) {
    const S = this.gpu.shapes, now = _now, was = t.extra; now.length = 0; now.push(S.own('im', o.instanceMatrix).stream); if (o.instanceColor) now.push(S.own('instanceColor', o.instanceColor).stream); for (const k in o.perCopy) now.push(S.own(k, o.perCopy[k]).stream)
    let same = now.length === was.length; for (let i = 0; same && i < was.length; i++) same = now[i] === was[i]; if (same) return
    if (!was.length) { t.off?.(); const gone = () => { for (const a of [o.instanceMatrix, o.instanceColor, ...Object.values(o.perCopy ?? {})]) if (a) S.forget(a); t.extra = [] }; o.addEventListener('dispose', gone); t.off = () => o.removeEventListener('dispose', gone) } t.extra = [...now]; t.wearOf = ''
  }
  /** Asks for the shaders of all that is there, in sight or not; and for those of whoever may have their picture taken (sits: true), which is done in the sun, wherever the game is. */
  ready(solid: On, late: On, skin: On, shadows: GPUTextureFormat[]) {
    const dark = shadows.map((f) => this.on({ ...DEPTH, depthFormat: f }))
    for (const t of this.things) for (const [i, m] of (Array.isArray((t.o as any).material) ? (t.o as any).material : [(t.o as any).material]).entries()) { if (!m) continue; const g = Array.isArray((t.o as any).material) ? i : -1, after = t.late || m.transparent || !!m.userData.late; for (const c of sides(m, after ? 'late' : 'solid')) this.rec(t, m, g, after ? 'late' : 'solid', after ? late : solid, c); if (goes(t, m, 'skin')) this.rec(t, m, g, 'skin', skin); if (t.o.castShadow && goes(t, m, 'shadow')) for (const d of dark) this.rec(t, m, g, 'shadow', d); if (m.userData.glass) this.rec(t, m.userData.glass, g, 'shadow', this.on(DEPTH)); if (this.shapes.has(t.o)) this.rec(t, m, g, 'shadow', this.on(DEPTH)) }
    const { turns } = this.gpu; if (turns.SUN) return; turns.SUN = true; const sunny = this.on(solid as On & Canvas); for (const t of this.things) if ((t.o as any).sits) this.rec(t, (t.o as any).material, -1, 'solid', sunny); turns.SUN = false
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
    const list = this.list; list.length = 0; const { at, dir } = sight; this.seen = 0
    for (const t of this.things) {
      const o = t.o as any, ms = o.material; if (!(o.layers.mask & sight.mask) || way === 'shadow' && !all && !o.castShadow || want && !want(o) || empty(o.geometry)) continue
      if (o.isBatchedMesh) { if (goes(t, ms, way)) { const f = this.flock(t, o, sight, way); if (f.runs.length) { this.seen++; this.tell(o, way, sight); this.add(t, ms, -1, way, on, f.near) } } continue }
      const b = t.bound(); if (b && !sight.sees(b.center.x, b.center.y, b.center.z, b.radius)) continue; this.tell(o, way, sight); if (none(o)) continue; this.seen++
      const far = b ? (b.center.x - at.x) * dir.x + (b.center.y - at.y) * dir.y + (b.center.z - at.z) * dir.z - (way === 'late' ? 0 : b.radius) : 0
      if (Array.isArray(ms)) { const G = o.geometry.groups; for (let i = 0; i < G.length; i++) { const m = ms[G[i].materialIndex]; if (m) this.add(t, m, i, way, on, far) } } else if (ms) this.add(t, ms, -1, way, on, far)
    }
    if (this.news.length) this.touch(this.news.splice(0), on)
    if (way === 'late') list.sort((a, b) => a.of.o.renderOrder - b.of.o.renderOrder || b.far - a.far || a.of.born - b.of.born)
    else if (way === 'shadow') list.sort((a, b) => a.order - b.order)
    // near things first, so that they hide what is behind them; within a distance whatever shares its shader stays together
    else list.sort((a, b) => a.of.o.renderOrder - b.of.o.renderOrder || bucket(a.far) - bucket(b.far) || a.order - b.order || a.dress.stamp - b.dress.stamp)
    return list
  }
  private add(t: Thing, m: Material, group: number, way: Way, on: On, far: number) {
    if (goes(t, m, way)) for (const c of sides(m, way)) { const r = this.rec(t, m, group, way, on, c); if (!r) return; t.freshen() /* before the pass begins: if the buffer of all things has to grow, the pass must get the new one */; r.far = far; this.list.push(r); if (!r.pipe.used && r.pipe.made) this.news.push(r) }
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
    for (const r of list) { if (!r.pipe.made || r.pipe.used || r.vb.some((b) => b && gone.has(b)) || r.shape.index && gone.has(r.shape.index) /* it has other copies by now, or is no longer there: the next one that wears the shader tries it */) continue; r.dress.again() /* one of its pictures may have been packed since */; if (r.ds !== r.dress.stamp || !gpu.fresh(r.pipe)) continue; const e = device.createCommandEncoder({ label: 'first use' }), pass = e.beginRenderPass(gpu.scrap(on)); this.draw(pass, [r], NOWHERE, gpu.group0({}, false, r.way), 0, true); pass.end(); device.queue.submit([e.finish()]) } Object.assign(count, was)
  }
  /** Whoever wants to know learns that a thing is about to be drawn. */
  private tell(o: any, way: Way, sight: Sight) { if (o.onBeforeRender !== NOTHING && o.onBeforeRender !== SORTING && way !== 'shadow') guard(`onBeforeRender of "${o.name || o.type}"`, () => o.onBeforeRender(this.gpu, this.root, sight.eye, o.geometry, o.material, null)) }
  private keys = new Float64Array(0); private count = new Int32Array(0)
  /** Finds the copies of a batch that an eye sees and writes down their numbers: those of one shape side by side, for one draw call, the nearest first; or strictly from far to near where things are seen through each other. */
  private flock(t: Thing, o: BatchedMesh, sight: Sight, way: Way): Flock {
    const { gpu } = this, f = t.flock, back = way === 'late'; if (f.frame === gpu.frame && f.sight === sight && f.back === back) return f; t.freshen(); f.frame = gpu.frame; f.sight = sight; f.back = back; f.runs.length = 0
    const x = o as any, info = x._instanceInfo as { visible: boolean; active: boolean; geometryIndex: number }[], B = t.balls!, cull = x.perObjectFrustumCulled, { at, dir } = sight, { runs } = f, most = x._geometryInfo.length; if (this.keys.length < info.length) this.keys = new Float64Array(info.length * 2); if (this.count.length < most) this.count = new Int32Array(most * 2); const K = this.keys, C = this.count; let n = 0, near = Infinity
    for (let i = 0; i < info.length; i++) { const q = info[i]; if (!q.active || !q.visible) continue; const a = i * 4; if (cull && !sight.sees(B[a], B[a + 1], B[a + 2], B[a + 3])) continue; const far = way === 'shadow' ? 0 : Math.max(0, (B[a] - at.x) * dir.x + (B[a + 1] - at.y) * dir.y + (B[a + 2] - at.z) * dir.z - B[a + 3]); if (far < near) near = far; K[n++] = Math.floor(far * 8) * MANY + i }
    f.near = near; if (!n) return f; if (way !== 'shadow') K.subarray(0, n).sort(); let first = gpu.copyRoom(n); const list = gpu.copies, shape = (j: number) => info[K[j] % MANY].geometryIndex
    if (back) { for (let j = n - 1, was = -1; j >= 0; j--) { const g = shape(j); list[first] = t.slot + K[j] % MANY; if (g === was) runs[runs.length - 1]++; else runs.push(was = g, first, 1); first++ } return f }
    for (let j = 0; j < n; j++) { const g = shape(j); if (!C[g]++) runs.push(g, 0, 0) }
    for (let j = 0; j < runs.length; j += 3) { const g = runs[j]; runs[j + 1] = first; runs[j + 2] = C[g]; first += C[g]; C[g] = runs[j + 1] }
    for (let j = 0; j < n; j++) list[C[shape(j)]++] = t.slot + K[j] % MANY
    for (let j = 0; j < runs.length; j += 3) C[runs[j]] = 0; return f
  }
  /** Records them. few: only a triangle of each. */
  draw(pass: GPURenderPassEncoder, list: Rec[], sight: Sight, group0: GPUBindGroup, eye: number, few = false) {
    const { gpu } = this, count = gpu.count; let pipe: GPURenderPipeline | null = null, dress: GPUBindGroup | null = null, ix: GPUBuffer | undefined; const vb: (GPUBuffer | null)[] = [], vo: number[] = []; pass.setBindGroup(0, group0, [eye]); if (gpu.common) pass.setBindGroup(2, gpu.common.use(this.root))
    for (const r of list) {
      const p = r.pipe.made; if (!p) { if (!r.pipe.dead && r.way === 'solid') count.waits++; continue } const t = r.of, o = t.o as any; t.freshen(); if (p !== pipe) { pass.setPipeline(pipe = p); if (r.dress.m.stencilWrite) pass.setStencilReference(r.dress.m.stencilRef) } if (!r.free && r.dress.group !== dress) pass.setBindGroup(1, dress = r.dress.group)
      for (let i = 0; i < r.vb.length; i++) { const b = r.vb[i]; if (b === null) { const batch = o.isBatchedMesh, at = batch ? 0 : t.slot * 4, c = batch ? gpu.copiesOn : gpu.shapes.counter(gpu.things.length / OBJ); if (vb[i] !== c || vo[i] !== at) pass.setVertexBuffer(i, vb[i] = c, vo[i] = at, batch ? c.size : 4) } else if (vb[i] !== b || vo[i] !== r.vs[i]) pass.setVertexBuffer(i, vb[i] = b, vo[i] = r.vs[i]) }
      const s = r.shape, index = r.wire?.buffer ?? s.index; if (index && index !== ix) pass.setIndexBuffer(ix = index, r.wire ? 'uint32' : s.indexFormat)
      if (few) { if (index) pass.drawIndexed(Math.min(3, r.wire ? r.wire.count : s.count)); else pass.draw(o.isPoints ? 4 : Math.min(3, s.count)); continue }
      if (o.isBatchedMesh) { const { runs } = this.flock(t, o, sight, r.way); for (let j = 0; j < runs.length; j += 3) { const q = o._geometryInfo[runs[j]], n = runs[j + 2]; if (index) pass.drawIndexed(q.count, n, q.start, 0, runs[j + 1]); else pass.draw(q.count, n, q.start, runs[j + 1]); count.triangles += q.count / 3 * n; count.pieces++ } if (runs.length) count.calls++ /* its pieces share everything, so that each costs next to nothing more */; continue }
      const by = (o.geometry as DrawnBy).drawnBy; if (by && index) { pass.drawIndexedIndirect(by.buffer, by.at); count.calls++; count.triangles += s.count / 3 * by.about; continue }
      const g = o.geometry as BufferGeometry, R = r.swap ? null : g.drawRange, G = r.group >= 0 ? g.groups[r.group] : undefined, k = r.wire ? 2 : 1, total = r.wire ? r.wire.count : s.count; let from = (R?.start ?? 0) * k, to = Math.min(total, R ? (R.start + R.count) * k : total); if (G) { from = Math.max(from, G.start * k); to = Math.min(to, (G.start + G.count) * k) } const n = to - from; if (n <= 0) continue
      const many = o.isInstancedMesh ? o.count : (g as any).isInstancedBufferGeometry ? manyOf(g as any) : 1; if (many <= 0) continue; const first = r.vb.includes(null) || many > 1 || (g as any).isInstancedBufferGeometry ? 0 : t.slot
      const balls = (g as Strewn).balls; if (balls && index) { // neighbours in the list are neighbours in the world, so they come in a few runs; a small gap is drawn along
        for (let i = 0, a = -1, b = 0; i <= many; i++) {
          const k = i * 4, seen = i < many && sight.sees(balls[k], balls[k + 1], balls[k + 2], balls[k + 3])
          if (a >= 0 && (i === many || seen && i - b > 8)) { pass.drawIndexed(n, b - a + 1, from, 0, a); count.calls++; count.triangles += n / 3 * (b - a + 1); a = -1 } if (seen) { if (a < 0) a = i; b = i }
        }
        continue
      }
      if (o.isPoints) pass.draw(4, n, 0, from); else if (index) pass.drawIndexed(n, many, from, 0, first); else pass.draw(n, many, from, first); count.calls++; count.triangles += o.isMesh ? n / 3 * many : 0
    }
    count.things += list.length
  }
}
/** Do its front sides turn the other way round, as in a mirror? A skin goes where its bones are: a left hand may be a right one whose bones are mirrored. */
const insideOut = (o: any) => !o.isInstancedMesh && !o.isBatchedMesh && (o.isSkinnedMesh ? (o.bindMode === 'attached' ? o.bindMatrix : o.matrixWorld).determinant() * o.skeleton.bones[0].matrixWorld.determinant() * o.skeleton.boneInverses[0].determinant() : o.matrixWorld.determinant()) < 0
/** Is it drawn this way? What one looks through throws a shadow if its mesh was told to (g.add() and models leave glass without); the panes of something solid let the light in. */
const goes = (t: Thing, m: Material, way: Way) => { const late = t.late || m.transparent || !!m.userData.late; return m.visible && (way === 'shadow' ? !late || !!m.userData.casts || !t.late && t.o.castShadow && !Array.isArray((t.o as any).material) : way === 'skin' ? late && !!m.userData.skin : late === (way === 'late')) }
/** What one looks through from both sides is drawn twice if it writes depth, as three.js does it: first its far side, then its near one. So both are seen, and in the right order. */
const TWICE: (GPUCullMode | undefined)[] = ['front', 'back'], ONCE: typeof TWICE = [undefined], sides = (m: Material, way: Way) => way === 'late' && m.side === DoubleSide && m.transparent && writes(m) && !m.forceSinglePass && !(m as any).isShader ? TWICE : ONCE
/** Does it hide what is drawn behind it later? The materials of three.js do until somebody says depthWrite: false; glows and dust do not. */
export const writes = (m: Material) => m.depthWrite && m.depthTest
/** More copies than one batch can have. */
const MANY = 2 ** 21
const NOWHERE = new Sight()
const NOTHING = Object3D.prototype.onBeforeRender, /** What three.js does there for its own renderer. */ SORTING = BatchedMesh.prototype.onBeforeRender
const empty = (g: BufferGeometry) => { for (const _ in g.attributes) return false; return true }
/** Is there nothing of it to draw just now? */
const none = (o: any) => { const g = o.geometry; return g.drawRange.count === 0 || g.instanceCount === 0 || o.isInstancedMesh && o.count === 0 }
const bucket = (far: number) => far <= 1 ? 0 : Math.ceil(Math.log2(far) * 1.5)
const manyOf = (g: BufferGeometry & { instanceCount: number }) => { let n = g.instanceCount; if (n === Infinity || n === undefined) { n = Infinity; for (const a of Object.values(g.attributes) as any[]) if (a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer) n = Math.min(n, a.count); if (n === Infinity) n = 1 } return n }
export type { EyeValues }
export { Vector4, _c }
