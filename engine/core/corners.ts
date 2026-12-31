// The corners of shapes. three.js asks for each of them through a handful of calls, and scenes are built from hundreds of thousands, just when a game starts and the browser has not translated any of these calls yet.
// Here are the same sums, to the last digit, straight from the lists in which the corners lie. What lies there in another way than as plain numbers is still left to three.js. Comes before anything that makes a shape.
import { BatchedMesh, Box3, BufferAttribute, BufferGeometry, SkinnedMesh, Sphere, Vector3, type InterleavedBuffer, type InterleavedBufferAttribute, type Matrix3, type Matrix4 } from 'three'

export type Any = BufferAttribute | InterleavedBufferAttribute
/** The list of an attribute that holds plain numbers, three or more for each corner. */
const plain = (a: any): Float32Array | undefined => { if (!a || a.isInterleavedBufferAttribute || !(a.itemSize > 2)) return; const l = a.array; return l instanceof Float32Array ? l : undefined }
/** The list that says which corners make triangles. */
const order = (a: BufferAttribute | null): Uint16Array | Uint32Array | undefined => { const l = a?.itemSize === 1 && !(a as any).isInterleavedBufferAttribute ? a.array : undefined; return l instanceof Uint16Array || l instanceof Uint32Array ? l : undefined }

/** The numbers of an attribute, from a corner on, in one kind of list, whatever it keeps them in. p: where the first is; span: how far it is from one corner to the next; by: what they have to be divided by, and then none is below -1. */
export function numbers(a: Any, from: number, count: number): { S: Float32Array; p: number; span: number; by: number } | undefined {
  const x = a as any, data = x.isInterleavedBufferAttribute ? x.data as InterleavedBuffer : undefined, T = data ? data.array : x.array, span = data ? data.stride : a.itemSize, p = from * span + (data ? x.offset : 0); if (T instanceof Float32Array) return { S: T, p, span, by: 0 }
  const by = x.isFloat16BufferAttribute ? 0 : T instanceof Uint16Array ? 65535 : T instanceof Int16Array ? 32767 : T instanceof Uint8Array ? 255 : T instanceof Int8Array ? 127 : 0; if (!by) return
  const n = a.itemSize, S = new Float32Array(count * n); if (n === span) S.set(T.subarray(p, p + count * n)); else if (n === 3) for (let i = 0, o = 0, q = p; i < count; i++, q += span, o += 3) { S[o] = T[q]; S[o + 1] = T[q + 1]; S[o + 2] = T[q + 2] } else for (let i = 0, o = 0, q = p; i < count; i++, q += span) for (let c = 0; c < n; c++) S[o++] = T[q + c] // what lies between is somebody else's
  return { S, p: 0, span: n, by: a.normalized ? by : 0 }
}
/** The numbers of an attribute as a plain list of its own, so many of them for each corner. */
export function listOf(a: Any, size = a.itemSize): Float32Array {
  const n = a.count, out = new Float32Array(n * size), r = numbers(a, 0, n); if (!r) { for (let i = 0, o = 0; i < n; i++) for (let c = 0; c < size; c++) out[o++] = a.getComponent(i, c); return out }
  const { S, span, by } = r; let p = r.p
  if (span === size) { const l = S.subarray(p, p + n * size); if (by) for (let i = 0; i < l.length; i++) out[i] = Math.max(l[i] / by, -1); else out.set(l) }
  else for (let i = 0, o = 0; i < n; i++, p += span) for (let c = 0; c < size; c++) out[o++] = by ? Math.max(S[p + c] / by, -1) : S[p + c]
  return out
}
/** Which corners make the triangles of a shape, as a list of its own. */
export function orderOf(g: BufferGeometry): Uint32Array { const ix = g.index, n = ix ? ix.count : g.attributes.position.count, out = new Uint32Array(n), l = order(ix); if (l) out.set(l.length > n ? l.subarray(0, n) : l); else for (let i = 0; i < n; i++) out[i] = ix ? ix.getX(i) : i; return out }

const attribute = BufferAttribute.prototype, geometry = BufferGeometry.prototype, batch = BatchedMesh.prototype, { applyMatrix4, applyNormalMatrix, transformDirection } = attribute, { computeBoundingSphere, computeVertexNormals, normalizeNormals, toNonIndexed } = geometry, { setFromBufferAttribute } = Box3.prototype, { getBoundingBoxAt, getBoundingSphereAt } = batch
/** Turns directions; each is one long afterwards. */
function turn(l: Float32Array, n: number, s: number, xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number) {
  for (let i = 0, p = 0; i < n; i++, p += s) { const a = l[p], b = l[p + 1], c = l[p + 2], x = xx * a + xy * b + xz * c, y = yx * a + yy * b + yz * c, z = zx * a + zy * b + zz * c, k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); l[p] = x * k; l[p + 1] = y * k; l[p + 2] = z * k }
}
/** How far the furthest corner is from a place, squared. */
function reach(l: Float32Array, n: number, s: number, c: Vector3, ix?: Uint16Array | Uint32Array, from = 0) { const { x, y, z } = c; let far = 0; for (let i = 0; i < n; i++) { const p = (ix ? ix[from + i] : from + i) * s, dx = x - l[p], dy = y - l[p + 1], dz = z - l[p + 2]; far = Math.max(far, dx * dx + dy * dy + dz * dz) } return far }
function round(b: Box3, l: Float32Array, n: number, s: number, ix?: Uint16Array | Uint32Array, from = 0): Box3 {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < n; i++) { const p = (ix ? ix[from + i] : from + i) * s, x = l[p], y = l[p + 1], z = l[p + 2]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z) }
  b.min.set(x0, y0, z0); b.max.set(x1, y1, z1); return b
}
/** What a shape takes from its corners, one for each of the numbers in ix. span: how far it is from one corner to the next; at: where the first is. */
function picked<T extends Float32Array>(l: T, ix: Uint16Array | Uint32Array, s: number, span: number, at: number): T {
  const n = ix.length, out = new (l.constructor as any)(n * s) as T
  if (s === 3) for (let i = 0, o = 0; i < n; i++, o += 3) { const p = ix[i] * span + at; out[o] = l[p]; out[o + 1] = l[p + 1]; out[o + 2] = l[p + 2] }
  else for (let i = 0, o = 0; i < n; i++) for (let p = ix[i] * span + at, c = 0; c < s; c++) out[o++] = l[p++]
  return out
}

attribute.applyMatrix4 = function (this: BufferAttribute, m: Matrix4) {
  const l = plain(this); if (!l) return applyMatrix4.call(this, m) as any
  const [a, b, c, d, e, f, g, h, i, j, k, q, r, t, u, v] = m.elements, s = this.itemSize
  for (let o = 0, p = 0, n = this.count; o < n; o++, p += s) { const x = l[p], y = l[p + 1], z = l[p + 2], w = 1 / (d * x + h * y + q * z + v); l[p] = (a * x + e * y + i * z + r) * w; l[p + 1] = (b * x + f * y + j * z + t) * w; l[p + 2] = (c * x + g * y + k * z + u) * w }
  return this
}
attribute.applyNormalMatrix = function (this: BufferAttribute, m: Matrix3) { const l = plain(this), e = m.elements; if (!l) return applyNormalMatrix.call(this, m) as any; turn(l, this.count, this.itemSize, e[0], e[3], e[6], e[1], e[4], e[7], e[2], e[5], e[8]); return this }
attribute.transformDirection = function (this: BufferAttribute, m: Matrix4) { const l = plain(this), e = m.elements; if (!l) return transformDirection.call(this, m) as any; turn(l, this.count, this.itemSize, e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]); return this }
Box3.prototype.setFromBufferAttribute = function (this: Box3, a: any) { const l = plain(a); return l ? round(this, l, a.count, a.itemSize) : setFromBufferAttribute.call(this, a) as any }
const _b = new Box3()
geometry.computeBoundingSphere = function (this: BufferGeometry) {
  const a = this.attributes.position, l = this.morphAttributes.position ? undefined : plain(a); if (!l) return computeBoundingSphere.call(this)
  const b = this.boundingSphere ??= new Sphere(); round(_b, l, a.count, a.itemSize).getCenter(b.center); b.radius = Math.sqrt(reach(l, a.count, a.itemSize, b.center)); if (b.radius !== b.radius) computeBoundingSphere.call(this) /* it says what is wrong */
}
geometry.normalizeNormals = function (this: BufferGeometry) { const a = this.attributes.normal, l = plain(a); if (!l) return normalizeNormals.call(this); turn(l, a.count, a.itemSize, 1, 0, 0, 0, 1, 0, 0, 0, 1) }
geometry.computeVertexNormals = function (this: BufferGeometry) {
  const P = this.attributes.position, p = plain(P), ix = this.index, I = order(ix), old = this.attributes.normal, n = ix ? ix.count : P?.count; if (!p || ix && !I || n % 3 || old && !plain(old)) return computeVertexNormals.call(this)
  let N = old as BufferAttribute; if (!N || N.count !== P.count) this.setAttribute('normal', N = new BufferAttribute(new Float32Array(P.count * 3), 3)); const l = plain(N)!, s = P.itemSize, t = N.itemSize; if (N === old) for (let i = 0, o = 0; i < N.count; i++, o += t) l[o] = l[o + 1] = l[o + 2] = 0
  for (let i = 0; i < n; i += 3) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2, u = a * s, v = b * s, w = c * s, bx = p[v], by = p[v + 1], bz = p[v + 2], cx = p[w] - bx, cy = p[w + 1] - by, cz = p[w + 2] - bz, ax = p[u] - bx, ay = p[u + 1] - by, az = p[u + 2] - bz, x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax
    const d = a * t, e = b * t, f = c * t; l[d] += x; l[d + 1] += y; l[d + 2] += z; l[e] += x; l[e + 1] += y; l[e + 2] += z; l[f] += x; l[f + 1] += y; l[f + 2] += z
  }
  this.normalizeNormals(); N.needsUpdate = true
}
geometry.toNonIndexed = function (this: BufferGeometry) {
  const I = order(this.index), all = Object.entries(this.attributes) as [string, any][]; if (!I || Object.keys(this.morphAttributes).length || all.some(([, a]) => !ArrayBuffer.isView((a.data ?? a).array))) return toNonIndexed.call(this)
  const out = new BufferGeometry(); for (const [name, a] of all) out.setAttribute(name, new BufferAttribute(a.isInterleavedBufferAttribute ? picked(a.data.array, I, a.itemSize, a.data.stride, a.offset) : picked(a.array, I, a.itemSize, a.itemSize, 0), a.itemSize, a.normalized))
  out.morphTargetsRelative = this.morphTargetsRelative; for (const g of this.groups) out.addGroup(g.start, g.count, g.materialIndex); return out
}
/** The corners of one shape in a batch. */
const part = (m: any, id: number) => { const i = m._geometryInfo[id], { position } = m.geometry.attributes, l = plain(position), ix = m.geometry.index, I = order(ix); return i && l && (!ix || I) ? { i, l, s: position.itemSize as number, I } : undefined }
batch.getBoundingBoxAt = function (this: BatchedMesh, id: number, to: Box3) { const k = part(this, id); if (k && !k.i.boundingBox) k.i.boundingBox = round(new Box3(), k.l, k.i.count, k.s, k.I, k.i.start); return getBoundingBoxAt.call(this, id, to) }
batch.getBoundingSphereAt = function (this: BatchedMesh, id: number, to: Sphere) { const k = part(this, id); if (k && !k.i.boundingSphere) { const b = new Sphere(); this.getBoundingBoxAt(id, _b); _b.getCenter(b.center); b.radius = Math.sqrt(reach(k.l, k.i.count, k.s, b.center, k.I, k.i.start)); k.i.boundingSphere = b } return getBoundingSphereAt.call(this, id, to) }

/** Where the corners of a mesh with bones lie in the pose it is in, three numbers each: good until somebody asks again. Nothing where three.js has to do it: shapes that change by themselves, and rare kinds of lists. */
let lies = new Float64Array(0)
function posed(m: SkinnedMesh): Float64Array | undefined {
  const { geometry: g, skeleton: K } = m, { position: P, skinIndex: I, skinWeight: W } = g.attributes as Record<string, Any>; if (!K || !P || !I || !W || I.itemSize !== 4 || W.itemSize !== 4 || g.morphAttributes.position && m.morphTargetInfluences) return
  const n = P.count, p = numbers(P, 0, n), q = numbers(I, 0, n), w = numbers(W, 0, n); if (!p || !q || !w || P.itemSize < 3) return
  const B = m.bindMatrix.elements, V = m.bindMatrixInverse.elements, back = K.boneInverses.map((x) => x.elements), now = K.bones.map((x) => x.matrixWorld.elements); if (lies.length < n * 3) lies = new Float64Array(n * 3)
  const num = (r: { S: Float32Array; by: number }, k: number) => r.by ? Math.max(r.S[k] / r.by, -1) : r.S[k]
  for (let i = 0, a = p.p, b = q.p, c = w.p, o = 0; i < n; i++, a += p.span, b += q.span, c += w.span, o += 3) {
    const x = num(p, a), y = num(p, a + 1), z = num(p, a + 2), X = B[0] * x + B[4] * y + B[8] * z + B[12], Y = B[1] * x + B[5] * y + B[9] * z + B[13], Z = B[2] * x + B[6] * y + B[10] * z + B[14], O = B[3] * x + B[7] * y + B[11] * z + B[15]; let tx = 0, ty = 0, tz = 0
    for (let k = 0; k < 4; k++) {
      const much = num(w, c + k); if (much === 0) continue; const j = num(q, b + k), e = back[j], f = now[j]; if (!e || !f) return
      const ex = e[0] * X + e[4] * Y + e[8] * Z + e[12] * O, ey = e[1] * X + e[5] * Y + e[9] * Z + e[13] * O, ez = e[2] * X + e[6] * Y + e[10] * Z + e[14] * O, eo = e[3] * X + e[7] * Y + e[11] * Z + e[15] * O
      tx += (f[0] * ex + f[4] * ey + f[8] * ez + f[12] * eo) * much; ty += (f[1] * ex + f[5] * ey + f[9] * ez + f[13] * eo) * much; tz += (f[2] * ex + f[6] * ey + f[10] * ez + f[14] * eo) * much
    }
    const d = 1 / (V[3] * tx + V[7] * ty + V[11] * tz + V[15]); lies[o] = (V[0] * tx + V[4] * ty + V[8] * tz + V[12]) * d; lies[o + 1] = (V[1] * tx + V[5] * ty + V[9] * tz + V[13]) * d; lies[o + 2] = (V[2] * tx + V[6] * ty + V[10] * tz + V[14]) * d
  } return lies
}
const boned = SkinnedMesh.prototype, { computeBoundingBox: boxOf, computeBoundingSphere: ballOf } = boned
boned.computeBoundingBox = function (this: SkinnedMesh) {
  const l = posed(this); if (!l) return boxOf.call(this); const b = this.boundingBox ??= new Box3(), n = this.geometry.attributes.position.count * 3; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < n; i += 3) { const x = l[i], y = l[i + 1], z = l[i + 2]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z) } b.min.set(x0, y0, z0); b.max.set(x1, y1, z1)
}
boned.computeBoundingSphere = function (this: SkinnedMesh) {
  const l = posed(this); if (!l) return ballOf.call(this); const b = this.boundingSphere ??= new Sphere(), n = this.geometry.attributes.position.count * 3; b.makeEmpty(); for (let i = 0; i < n; i += 3) b.expandByPoint(_v.set(l[i], l[i + 1], l[i + 2]))
}
const _v = new Vector3()
