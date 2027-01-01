// Draws many different things that may move in very few calls: one batched mesh for each material, whatever the shapes.
// Doors, platforms, traps, bridges and whole houses live here; everything that never moves in a level is in mesh.ts.
import { BatchedMesh, Matrix4, Object3D, type BufferGeometry, type Material, type MeshStandardMaterial } from 'three'
import type { Lamp } from '../../render/renderer'
import type { Game, Plugin } from '../../game'
import { Entity, type EntityOptions } from '../../core/entity'
import { partsOf, type Part } from '../../render/batch'
import type { Eye } from '../../render/eyes'
import { grow, into } from '../../render/late'
import { kin, METAL, plain, tone } from './mesh'
import { darkness } from './surface'

interface Group { mesh: BatchedMesh; geos: Map<BufferGeometry, number>; verts: number; idx: number; count: number; maxV: number; maxI: number; maxN: number }
interface PoolItem { group: Group; id: number; geos: number[]; lod: number }
export interface PoolSlot { items: PoolItem[]; x: number; y: number; z: number; r: number; far: number; shown: boolean; at: Float32Array }
const ZERO = new Matrix4().makeScale(0, 0, 0)
export class Pool {
  private groups = new Map<string, Group>(); private kinds = new Map<string, { lods: BufferGeometry[]; mat: Material; shadow: boolean }[]>(); private slots: PoolSlot[] = []; private turn = 0
  constructor(readonly g: Game) {}
  /** Adds a thing. The key names its shape, so that copies share memory; make is asked only once for each key. */
  add(key: string, make: () => Object3D | Part[], m: Matrix4, o: { far?: number; shadow?: boolean } = {}): PoolSlot {
    let k = this.kinds.get(key); if (!k) { const house = key.startsWith('model:') && /\bbuilding\b/.test(String((this.g.assets.meta('model', key.slice(6)) as { tags?: string } | undefined)?.tags ?? '')), r = make(), parts = Array.isArray(r) ? r : partsOf(r, o.shadow !== false); this.kinds.set(key, k = parts.map((p) => { const mat = (Array.isArray(p.material) ? p.material[0] : p.material) as Material, lib = !!(mat as any).map; return { lods: p.lods.map((x) => { const y = plain(x, p.local); if (lib) tone(y, true); return y }), mat: lib ? this.tinted(mat, house && !!(mat as any).emissiveMap) : mat, shadow: o.shadow !== false && p.shadow !== false } })) }
    const slot: PoolSlot = { items: [], x: 0, y: 0, z: 0, r: 0, far: o.far ?? 400, shown: true, at: new Float32Array(16).fill(NaN) }
    for (const s of k) { const G = this.group(s.mat, s.shadow), geos = s.lods.map((x) => this.shape(G, x)); if (G.count >= G.maxN) { G.maxN *= 2; G.mesh.setInstanceCount(G.maxN) } G.count++; slot.items.push({ group: G, id: G.mesh.addInstance(geos[0]), geos, lod: 0 }); s.lods[0].boundingSphere ?? s.lods[0].computeBoundingSphere(); slot.r = Math.max(slot.r, s.lods[0].boundingSphere!.radius + s.lods[0].boundingSphere!.center.length()) }
    this.slots.push(slot); this.move(slot, m); return slot
  }
  private kin = new Map<string, Material>()
  /** Windows of whole houses, and how brightly they shine at night. */ private readonly panes: { m: MeshStandardMaterial; glow: number }[] = []
  /** One material for all copies of it, with colours at the corners. night: what shines in it are windows, which are lit from dusk on. */
  private tinted(m: Material, night: boolean): Material { const k = `${kin(m)}|${m.side}|${night}`; let x = this.kin.get(k); if (!x) { x = m.clone(); (x as any).vertexColors = true; if (night) this.panes.push({ m: x as MeshStandardMaterial, glow: (x as MeshStandardMaterial).emissiveIntensity }); if ((x as any).metalnessMap) (x as any).metalness = Math.min((x as any).metalness, METAL); this.kin.set(k, x) } return x }
  private group(mat: Material, shadow: boolean): Group {
    const id = `${mat.uuid}|${shadow}`; let G = this.groups.get(id); if (G) return G; const mesh = new BatchedMesh(16, 4096, 12288, mat); mesh.name = `pool:${mat.name}`; mesh.frustumCulled = false; mesh.castShadow = shadow && !mat.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.noCollide = true; this.g.scene.add(mesh)
    this.groups.set(id, G = { mesh, geos: new Map(), verts: 0, idx: 0, count: 0, maxV: 4096, maxI: 12288, maxN: 16 }); return G
  }
  private shape(G: Group, x: BufferGeometry): number {
    const old = G.geos.get(x); if (old !== undefined) return old; const v = x.attributes.position.count, i = x.index!.count; if (G.verts + v > G.maxV || G.idx + i > G.maxI) { G.maxV = Math.max(G.maxV * 2, G.verts + v); G.maxI = Math.max(G.maxI * 2, G.idx + i); grow(G.mesh, G.maxV, G.maxI) }
    G.verts += v; G.idx += i; const id = into(G.mesh, x); G.geos.set(x, id); return id
  }
  move(s: PoolSlot, m: Matrix4, visible = true) { const w = visible ? m : ZERO, e = w.elements, a = s.at; let same = true; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - e[i]) > 1e-6 || a[i] !== a[i]) { same = false; a[i] = e[i] } if (same) return; for (const i of s.items) i.group.mesh.setMatrixAt(i.id, w); if (visible) { s.x = e[12]; s.y = e[13]; s.z = e[14] } }
  remove(s: PoolSlot) { const at = this.slots.indexOf(s); if (at < 0) return; this.slots.splice(at, 1); for (const i of s.items) { i.group.mesh.deleteInstance(i.id); i.group.count-- } s.items = [] }
  /** Simpler shapes further away from every eye. */
  frame(eyes: readonly Eye[], zoom: number, now = false) {
    const n = this.slots.length, every = now ? 1 : 5; if (!n) return; this.turn++; if (this.panes.length) { const dark = darkness(this.g); for (const { m, glow } of this.panes) m.emissiveIntensity = glow * dark }
    for (let k = this.turn % every; k < n; k += every) { const s = this.slots[k]; let d = Infinity; for (const { at, zoom } of eyes) d = Math.min(d, (Math.hypot(s.x - at.x, s.y - at.y, s.z - at.z) - s.r) / zoom); const shown = d < Math.min(s.far, Math.max(40, s.r * 150)) * zoom, lod = d < s.r * 12 * zoom ? 0 : d < s.r * 30 * zoom ? 1 : 2; if (shown !== s.shown) { s.shown = shown; for (const i of s.items) i.group.mesh.setVisibleAt(i.id, shown) } for (const i of s.items) { const l = Math.min(lod, i.geos.length - 1); if (l !== i.lod) { i.lod = l; i.group.mesh.setGeometryIdAt(i.id, i.geos[l]) } } }
  }
  dispose() { for (const G of this.groups.values()) { G.mesh.removeFromParent(); G.mesh.dispose() } this.groups.clear(); this.kinds.clear(); this.slots = [] }
}
let pool: Pool | undefined
/** The pool of the scene that runs now. */
export const poolOf = (g: Game): Pool => pool?.g === g ? pool : pool = new Pool(g)
const endPool = () => { pool?.dispose(); pool = undefined }
/** Shows every eye what stands in it, once the rooms (../level.ts) have said what each of them sees. */
export const poolPlugin: Plugin = {
  name: 'pool', order: 0, frame(g) { if (pool?.g === g) pool.frame(g.render.eyes.list, g.render.quality.view, g.render.jumped) }, draw(g) { if (g.render.jumped) this.frame!(g, 0, g.alpha) }, sceneEnd() { endPool() },
}
/** Parts of one entity that move by themselves: their meshes are drawn by the pool, their empty objects only say where. */
export class Rig {
  private slots: { slot: PoolSlot; ob: Object3D }[] = []
  constructor(private g: Game, key: string, private root: Object3D, parts: Object3D[], far = 220) { root.updateMatrixWorld(true); parts.forEach((ob, i) => { this.slots.push({ slot: poolOf(g).add(`${key}#${i}`, () => partsOf(ob), ob.matrixWorld, { far }), ob }); for (const c of [...ob.children]) ob.remove(c) }) }
  place() { this.root.updateMatrixWorld(true); const on = this.root.visible, P = poolOf(this.g); for (const s of this.slots) P.move(s.slot, s.ob.matrixWorld, on && s.ob.visible) }
  dispose() { for (const s of this.slots) poolOf(this.g).remove(s.slot); this.slots = [] }
}
/** An entity that is one thing in the pool. Reading its object takes it out, so it can be changed freely. */
export class Drawn extends Entity {
  /** The light of it, if it is a lamp. */ lamp?: Lamp
  private slot?: PoolSlot; private shown = true; private lent = false
  constructor(g: Game, o: EntityOptions, key: string, private readonly make: () => Object3D, far = 400, shadow = true) { super(g, o, new Object3D()); this._ob.position.copy(this.pos); this._ob.quaternion.copy(this.quat); this._ob.scale.copy(this.scale); this._ob.updateMatrix(); this.slot = poolOf(g).add(key, make, this._ob.matrix, { far, shadow }); this._aside() }
  get object(): Object3D { if (this.slot) { poolOf(this.g).remove(this.slot); this.slot = undefined; this._back(); for (const c of [...this.make().children]) { c.traverse((x) => { x.castShadow = x.receiveShadow = true }); this._ob.add(c) } this._whole() } return this._ob }
  _place(alpha: number) { super._place(alpha); if (this.slot && (this._moved || this.lent || this.shown !== this._ob.visible)) { this.lent = false; this._ob.updateMatrix(); this._ob.matrixWorld.copy(this._ob.matrix); poolOf(this.g).move(this.slot, this._ob.matrix, this.shown = this._ob.visible) } }
  /** @internal */ _alone() { return this.slot ? this.make() : undefined } /** @internal */ _lend(to: Matrix4) { if (this.slot) { this.lent = true; poolOf(this.g).move(this.slot, to) } }
  /** @internal */ _dispose() { if (this.slot) { poolOf(this.g).remove(this.slot); this.slot = undefined } }
}
