// Collects geometry room by room and draws all of it in a handful of calls: one batched mesh per surface.
import type { HoleTop } from './lattice'
import { BatchedMesh, Box3, BufferAttribute, BufferGeometry, Color, Euler, Material, Matrix4, Object3D, Quaternion, Sphere, Vector3 } from 'three'
import { listOf, orderOf } from '../../core/corners'
import type { Game } from '../../game'
import { boxGeometry } from '../props'
import { hook } from '../../gpu/shader'
import type { Eye } from '../../render/eyes'
import { partsOf, type Part } from '../../render/batch'
import { into, paintOf } from '../../render/late'
import type { Surf, Surfaces } from './surface'

export type P3 = [number, number, number]
const WHITE = new Color(1, 1, 1), _v = new Vector3(), _q = new Quaternion(), _e = new Euler(), _m = new Matrix4(), _one = new Vector3(1, 1, 1), _s = new Sphere(), _b = new Box3()

/** Triangles of one surface in one room. */
export class Sheet {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = []
  constructor(readonly tile: number) {}
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u / this.tile, v / this.tile); return this.pos.length / 3 - 1 }
  /** Four corners in order, seen from the front, with the place of each on the texture in metres. */
  quad(a: P3, b: P3, c: P3, d: P3, n: P3, uv: [number, number, number, number, number, number, number, number], nb: P3 = n) { const i = this.vert(...a, ...n, uv[0], uv[1]); this.vert(...b, ...nb, uv[2], uv[3]); this.vert(...c, ...nb, uv[4], uv[5]); this.vert(...d, ...n, uv[6], uv[7]); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
  /** A flat rectangle that faces up or down, its texture laid over the world. */
  slab(x0: number, z0: number, x1: number, z1: number, y: number, up: boolean) { if (up) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0]); else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1]) }
  /** Adds other geometry as it stands. */
  add(g: BufferGeometry, m: Matrix4) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, base = this.pos.length / 3, flip = m.determinant() < 0
    for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p as any, i).applyMatrix4(m); this.pos.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(n as any, i).transformDirection(m); this.nor.push(_v.x, _v.y, _v.z); this.uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0) }
    const c = g.index ? g.index.count : p.count, I = (i: number) => g.index ? g.index.getX(i) : i; for (let i = 0; i < c; i += 3) this.idx.push(base + I(i), base + I(i + (flip ? 2 : 1)), base + I(i + (flip ? 1 : 2)))
  }
  geometry() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2)); g.setIndex(this.idx); return g }
}
/** One drawable piece: its shapes from near to far, and what it is made of. */
interface Shape3 { lods: BufferGeometry[]; mat: Material }
export interface Still { shape: Shape3; m: Matrix4; room: number; top: boolean; far: number; fine: number; cast: boolean; tint?: Color; /** Taken away. */ gone?: boolean }
export interface PutOptions { /** Room it is hidden with. -1 is never hidden. */ room?: number; /** Belongs to the ceiling: hidden when the camera looks in from above. */ top?: boolean; /** Metres away it may still be seen. */ far?: number; /** How long it keeps its finest shape, 1 is normal. */ fine?: number; /** Casts a shadow in the sun. Small things do not. */ cast?: boolean; tint?: Color }

/** Everything in a level that never moves. */
export class Stills {
  private sheets = new Map<string, { s: Sheet; mat: Material; room: number; top: boolean; cast: boolean; tint?: Color; far: number }>(); private list: Still[] = []; private shapes = new Map<string, Shape3[]>(); private boxes = new Map<string, BufferGeometry>()
  readonly root = new Object3D(); private drawn: { mesh: BatchedMesh; items: { id: number; still: Still; geo: number[]; lod: number; r: number; x: number; y: number; z: number; shown: boolean }[]; top: boolean }[] = []; private turn = 0
  /** Windows and signs of towns, which shine at night. */ readonly lit: any[] = []
  /** Triangles in the nearest shapes of everything. */ tris = 0; /** Is there a sun that throws shadows? */ sun = true
  constructor(readonly g: Game, readonly surfaces: Surfaces, private readonly name = 'level') { this.root.name = name; this.root.matrixAutoUpdate = false }
  /** The sheet that gathers a surface in a room. */
  sheet(s: Surf, room: number, top = false, cast = true, far = 400): Sheet { const [mat, tint] = this.surfaces.split(s); return this.sheetOf(mat, this.surfaces.tile(s), room, top, cast, tint, far) }
  sheetOf(mat: Material, tile: number, room: number, top = false, cast = true, tint?: Color, far = 400): Sheet { const key = `${mat.uuid}|${tile}|${room}|${top}|${cast}|${far}|${tint ? tint.getHexString() + tint.r.toFixed(2) : ''}`; let x = this.sheets.get(key); if (!x) this.sheets.set(key, x = { s: new Sheet(tile), mat, room, top, cast, tint, far }); return x.s }
  /** A box with bevelled edges, centred on x, y, z. */
  box(s: Surf, w: number, h: number, d: number, x: number, y: number, z: number, o: PutOptions & { yaw?: number; round?: number; pitch?: number; roll?: number } = {}) {
    const r = o.round ?? Math.min(0.035, Math.min(w, h, d) * 0.16), tile = this.surfaces.tile(s), key = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)},${tile}`; let g = this.boxes.get(key); if (!g) this.boxes.set(key, g = boxGeometry(w, h, d, r, tile))
    return this.geometry(s, g, this.matrix(x, y, z, o.yaw ?? 0, o.pitch ?? 0, o.roll ?? 0), o, 'box' + key)
  }
  matrix(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, scale = 1) { return new Matrix4().compose(new Vector3(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), scale === 1 ? _one : new Vector3(scale, scale, scale)) }
  /** The same with a scale of its own for every axis. */
  matrix3(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) { return new Matrix4().compose(new Vector3(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0, 'YXZ')), new Vector3(sx, sy, sz)) }
  /** Any geometry with a surface. The key lets copies share memory. */
  geometry(s: Surf | Material, g: BufferGeometry, m: Matrix4, o: PutOptions = {}, key = g.uuid) { const [mat, tint] = s instanceof Material ? [s, undefined] : this.surfaces.split(s), k = `${key}|${mat.uuid}`; let sh = this.shapes.get(k); if (!sh) this.shapes.set(k, sh = [{ lods: [plain(g)], mat }]); return this.put(sh, m, tint && !o.tint ? { ...o, tint } : o) }
  /** A library model. */
  model(name: string, m: Matrix4, o: PutOptions = {}, skip?: RegExp) { const key = skip ? name + skip : name; let sh = this.shapes.get(key); if (!sh) { const root = this.g.assets.model(name, 'level').root; if (skip) root.traverse((x) => { if (skip.test(x.name)) x.userData.skipped = true }); this.shapes.set(key, sh = this.split(partsOf(skip ? without(root) : root))) } return this.put(sh, m, o) }
  /** A model made in code, or any three.js object. */
  object(key: string, make: () => Object3D, m: Matrix4, o: PutOptions = {}) { let sh = this.shapes.get(key); if (!sh) this.shapes.set(key, sh = this.split(partsOf(make()))); return this.put(sh, m, o) }
  private split(parts: Part[]): Shape3[] { return parts.map((p) => ({ lods: p.lods.map((g) => plain(g, p.local)), mat: (Array.isArray(p.material) ? p.material[0] : p.material) as Material })) }
  private put(shapes: Shape3[], m: Matrix4, o: PutOptions): Still[] { const l = shapes.map((shape): Still => ({ shape, m: m.clone(), room: o.room ?? -1, top: !!o.top, far: o.far ?? 200, fine: o.fine ?? 1, cast: o.cast ?? (o.far ?? 200) >= 60, tint: o.tint })); this.list.push(...l); return l }
  /** @internal How many there are so far, those put in between two such numbers, and the same once more in another place. */
  get count() { return this.list.length }
  between(a: number, b: number) { return this.list.slice(a, b) }
  copy(l: Still[], by: Matrix4, room: number): Still[] { const out = l.map((s) => ({ ...s, m: s.m.clone().premultiply(by), room })); this.list.push(...out); return out }
  /** Draws them again after hide(). */
  show(l: Still[]) { for (const s of l) if (s.gone) { s.gone = false; this.list.push(s) } }
  /** Draws them no more: somebody took them. */
  hide(l: Still[]) { const gone = new Set(l); for (const s of l) s.gone = true; this.list = this.list.filter((s) => !gone.has(s)); for (const d of this.drawn) for (const it of d.items) if (gone.has(it.still) && it.shown) { it.shown = false; d.mesh.setVisibleAt(it.id, false) } }

  /** Builds the batched meshes. Nothing can be added after this. */
  finish() {
    for (const { s, mat, room, top, cast, tint, far } of this.sheets.values()) if (s.idx.length) this.list.push({ shape: { lods: [s.geometry()], mat }, m: new Matrix4(), room, top, far, fine: 1, cast, tint })
    const groups = new Map<string, Still[]>(); for (const s of this.list) { const k = `${kin(s.shape.mat)}|${s.top}|${s.cast && this.sun}`, l = groups.get(k); l ? l.push(s) : groups.set(k, [s]) }
    for (const list of groups.values()) {
      let mat = family(list.map((s) => s.shape.mat)); if (this.sun && (mat as any).emissiveMap) { mat = mat.clone(); mat.userData.glow = (mat as any).emissiveIntensity; this.lit.push(mat) } const geos = new Map<BufferGeometry, number>(); let nv = 0, ni = 0; for (const s of list) for (const g of s.shape.lods) if (!geos.has(g)) { tone(g, (mat as any).vertexColors); geos.set(g, -1); nv += g.attributes.position.count; ni += g.index!.count }
      const mesh = new BatchedMesh(list.length, nv, ni, mat); for (const g of geos.keys()) geos.set(g, into(mesh, g)); mesh.name = `${this.name}:${mat.name}`; mesh.castShadow = this.sun && list[0].cast && !mat.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.userData.noCollide = true
      const hued = list.some((s) => s.tint), items = list.map((still) => {
        const id = mesh.addInstance(geos.get(still.shape.lods[0])!), g = still.shape.lods[0]; mesh.setMatrixAt(id, still.m); if (hued) mesh.setColorAt(id, still.tint ?? WHITE); g.boundingSphere ?? g.computeBoundingSphere(); _s.copy(g.boundingSphere!).applyMatrix4(still.m); this.tris += g.index!.count / 3
        return { id, still, geo: still.shape.lods.map((x) => geos.get(x)!), lod: 0, r: _s.radius, x: _s.center.x, y: _s.center.y, z: _s.center.z, shown: true }
      })
      this.root.add(mesh); this.drawn.push({ mesh, items, top: list[0].top })
    }
    this.sheets.clear(); this.list = []; return this
  }
  /** Shows what can be seen: rooms in view, small things only when near, simpler shapes further away. */
  frame(eyes: readonly Eye[], above: boolean, seen: Uint8Array | null, now = false) {
    this.turn++; const every = now ? 1 : seen ? 3 : 6, zoom = this.g.render.quality.view, low = this.g.render.quality.name === 'low'
    for (const d of this.drawn) {
      d.mesh.visible = !(d.top && above); if (!d.mesh.visible) continue
      const n = d.items.length; for (let k = this.turn % every; k < n; k += every) {
        const it = d.items[k], room = it.still.room; let dist = Infinity; for (const { at, zoom } of eyes) dist = Math.min(dist, (Math.hypot(it.x - at.x, it.y - at.y, it.z - at.z) - it.r) / zoom); const shown = !it.still.gone && (room < 0 || !seen || seen[room] === 1) && dist < Math.min(it.still.far, Math.max(low ? it.still.far >= 70 ? 15 : 8 : 18 /* lamps and signs are looked for */, it.r * (low ? 30 : 130))) * zoom
        if (shown !== it.shown) { it.shown = shown; d.mesh.setVisibleAt(it.id, shown) }
        if (it.geo.length > 1) { const z = zoom * it.still.fine * (low ? 0.4 : 1), lod = Math.min(it.geo.length - 1, dist < Math.min(it.r * 14, 24 + it.r * 2.6) * z && !(low && it.still.shape.lods[0].index!.count > 9000) ? 0 : dist < Math.min(it.r * 34, 48 + it.r * 6.5) * z ? 1 : 2); if (lod !== it.lod) { it.lod = lod; d.mesh.setGeometryIdAt(it.id, it.geo[lod]) } }
      }
    }
  }
  /** Does somebody look in from above? Then what belongs to the roof makes way. */
  open(above: boolean) { for (const d of this.drawn) if (d.top) d.mesh.visible = !above }
  /** Do they throw shadows themselves? What goes with the roof never does. */
  cast(on: boolean) { for (const d of this.drawn) if (!(d.mesh.material as Material).transparent) d.mesh.castShadow = on && !d.top }
  /** Backs of walls are drawn too, so that what is cut through looks filled. */
  bare() { for (const d of this.drawn) if (!d.top) { const m = d.mesh.material as Material; if (m.side !== 2 && !m.transparent) { const c = m.clone(); c.userData = m.userData; c.side = 2; d.mesh.material = hook(c, BARE) } } }
  /** Shows everything, whatever the camera sees, while a picture for reflections is taken. What it gives back hides the ceilings again. */
  all() { const hid = this.drawn.filter((d) => !d.mesh.visible); for (const d of this.drawn) { d.mesh.visible = true; for (const it of d.items) if (!it.shown && !it.still.gone) { it.shown = true; d.mesh.setVisibleAt(it.id, true) } } return () => { for (const d of hid) d.mesh.visible = false } }
  dispose() { this.root.removeFromParent(); for (const d of this.drawn) d.mesh.dispose(); this.drawn = []; for (const g of this.boxes.values()) g.dispose() }
  get calls() { return this.drawn.length }
}
const BARE = { name: 'cut open', flags: { LV_BARE: 1 } }
/** Pure metal shows nothing but what it mirrors, and rooms are dark: gold would look like coal. */
export const METAL = 0.7
const names = new WeakMap<Material, string>(), families = new Map<string, Material>()
/** What a material looks like, whatever copy of it a model came with. Colours at the corners and visible backs do not count: one can stand in for the other. */
export function kin(m: Material): string {
  let k = names.get(m); if (k) return k; const a = m as any; k = [m.name, m.type, a.map?.uuid, a.normalMap?.uuid, a.emissiveMap?.uuid, a.color?.getHex(), a.emissive?.getHex(), a.emissiveIntensity, a.roughness, a.metalness, a.normalScale?.x, m.transparent, m.opacity, m.alphaTest, m.depthWrite, ...(a.hooks ?? []).map(hookId)].join(); names.set(m, k); return k
}
const hookIds = new WeakMap<object, number>(); let hooks = 0
/** Materials that wear the same hooks have the same shader and share its values. */
const hookId = (h: object) => { let n = hookIds.get(h); if (!n) hookIds.set(h, n = ++hooks); return `h${n}` }
/** One material for all of them. */
export function family(l: Material[]): Material {
  const first = l[0] as any, tinted = l.some((m: any) => m.vertexColors), both = l.some((m) => m.side === 2), fits = (m: any) => !!m.vertexColors === tinted && (m.side === 2) === both; const own = l.find(fits), bare = first.metalness > METAL && first.metalnessMap && !first.hooks; if (own && !bare) return own; const key = `${kin(first)}|${tinted}|${both}`; let m = families.get(key); if (!m) { m = first.clone() as Material; (m as any).vertexColors = tinted; if (both) m.side = 2; if (bare) (m as any).metalness = METAL; families.set(key, m) } return m
}
/** Gives a shape white corners, or takes its colours away, to suit the material. */
export function tone(g: BufferGeometry, tinted: boolean) { if (tinted && !g.attributes.color) g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); else if (!tinted && g.attributes.color) g.deleteAttribute('color') }
/** A copy of a model without the parts marked to be left out. */
function without(root: Object3D): Object3D { const c = root.clone(true), out: Object3D[] = [], walk = (a: Object3D, b: Object3D) => { if (a.userData.skipped) { out.push(b); return } a.children.forEach((x, i) => walk(x, b.children[i])) }; walk(root, c); for (const o of out) o.removeFromParent(); return c }
/** The same shape with plain numbers and only what every surface needs, so that all shapes fit into one batch. */
export function plain(g: BufferGeometry, local?: Matrix4): BufferGeometry {
  const out = new BufferGeometry(), n = g.attributes.position.count, flip = !!local && local.determinant() < 0
  for (const name of ['position', 'normal', 'uv', 'color', 'gMat', 'gFit']) {
    const a = g.attributes[name]; if (!a) { if (name === 'uv' && !g.attributes.gMat) out.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2)); continue }
    const size = name === 'color' ? 3 : a.itemSize, same = paintOf(g, name, size), place = name === 'position' || name === 'normal'; if (same && !place) { out.setAttribute(name, same); continue }
    out.setAttribute(name, new BufferAttribute(listOf(a, size), size))
  }
  const idx = orderOf(g); if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
  out.setIndex(new BufferAttribute(idx, 1)); if (local) out.applyMatrix4(local); if (!out.attributes.normal) out.computeVertexNormals(); return out
}
void _m; void _b
const _mid = (a: number, b: number) => (a + b) / 2
/** The upper edge of an opening from left to right. */
export function curve(h: { s0: number; s1: number; y0: number; y1: number; top: HoleTop; line?: [number, number][] }): [number, number][] {
  if (h.line) return h.line; const w = h.s1 - h.s0, c = _mid(h.s0, h.s1), out: [number, number][] = []
  if (h.top === 'flat') return [[h.s0, h.y1], [h.s1, h.y1]]
  if (h.top === 'cut') { const k = Math.min(w * 0.2, 0.45); return [[h.s0, h.y1 - k], [h.s0 + k, h.y1], [h.s1 - k, h.y1], [h.s1, h.y1 - k]] }
  if (h.top === 'arch') { const rise = Math.min(w / 2, (h.y1 - h.y0) * 0.45); for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14); out.push([c + Math.cos(a) * w / 2, h.y1 - rise + Math.sin(a) * rise]) } return out }
  const rise = Math.min(w * 0.8, (h.y1 - h.y0) * 0.5), R = (rise * rise + w * w / 4) / w; for (let i = 0; i <= 8; i++) { const x = i / 8 * w / 2; out.push([h.s0 + x, h.y1 - rise + Math.sqrt(Math.max(0, R * R - (R - x) ** 2))]) } for (let i = 7; i >= 0; i--) out.push([2 * c - out[i][0], out[i][1]]); return out
}
