// Builds what stands still: blocks and shapes of a few materials. All that shares a material is joined into one mesh, so a yard full of
// walls costs a handful of draws, and every block has an exact body of its own to stand on, run along and hang from.
import { boxGeometry, THREE, type Entity, type Game, type MaterialOptions } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** What the yard is made of, and how a step on it sounds. Yellow takes hands, blue is run on, red pushes back; the rest keeps the colour it has by itself. */
export const MAT = {
  rubble: { base: 'stone_wall', sound: 'stone' }, stone: { base: 'sandstone_blocks', sound: 'stone' }, plaster: { base: 'plaster_white', color: '#fff0d2', sound: 'stone' }, oak: { base: 'planks_oak', sound: 'wood' },
  run: { base: 'stucco', color: '#2f86dd', tile: 1.4, rough: 0.9, sound: 'dirt' }, hands: { base: 'stucco', color: '#ffc020', tile: 1.4, rough: 0.6, sound: 'wood' }, push: { base: 'stucco', color: '#e23c28', tile: 1.4, rough: 0.7, sound: 'wood' }, chalk: { color: '#f6f3ea', rough: 1, sound: 'grass' }, hedge: { base: 'hedge', sound: 'leaves' },
} satisfies Record<string, MaterialOptions & { sound: string }>
export type Mat = keyof typeof MAT
export const matOf = (m: Mat): MaterialOptions => { const { sound: _, ...o } = MAT[m] as MaterialOptions & { sound: string }; return o }

export type V3 = readonly [number, number, number]
export interface BlockOptions { /** Turned to the left, and tipped so that its far end (+Z) is lower. */ turn?: number; tip?: number; /** Metres its edges are rounded: 0.02 if not said. Weak phones leave out what is less than 0.05. */ round?: number; /** Only to be seen. */ air?: boolean }
interface Heap { shapes: THREE.BufferGeometry[]; bodies: { handle: number }[] }
type Surface = Mat | THREE.Material
/** A copy of a shape with plain numbers, every corner by itself, and only what is asked for. */
function plain(s: THREE.BufferGeometry, parts: readonly string[]) {
  const f = s.index ? s.toNonIndexed() : s, out = new THREE.BufferGeometry(); for (const n of parts) { const a = f.attributes[n]; if (f !== s && a.array instanceof Float32Array) { out.setAttribute(n, a); continue /* it is a list of its own already */ } const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) v[i * a.itemSize + k] = a.getComponent(i, k); out.setAttribute(n, new THREE.BufferAttribute(v, a.itemSize)) } return out
}
export class Mason {
  private heaps = new Map<Surface, Heap>()
  constructor(readonly g: Game) {}
  /** A block, by its middle and its size. */
  block(mat: Mat, [x, y, z]: V3, [w, h, d]: V3, o: BlockOptions = {}) {
    const fine = o.round ?? 0.02, round = fine < 0.05 && this.g.render.quality.name === 'low' ? 0 : fine, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tip ?? 0, o.turn ?? 0, 0, 'YXZ')), R = this.g.physics.R, heap = this.heap(mat)
    heap.shapes.push(boxGeometry(w, h, d, round, this.g.mat(matOf(mat)).userData.tile).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(1, 1, 1))))
    if (!o.air) heap.bodies.push(this.g.physics.addWorld(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(turn))); return this
  }
  /** An outline of x and y, pulled out to a depth along z: ramps, gables. It stands with its middle at a place, turned to the left. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], deep: number, [x, y, z]: V3, turn = 0, o: { air?: boolean } = {}) {
    const tile = this.g.mat(matOf(mat)).userData.tile ?? 2, geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b))), { depth: deep, bevelEnabled: false }), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile)
    return this.shape(mat, geo.translate(0, 0, -deep / 2).rotateY(turn).translate(x, y, z), o)
  }
  /** A shape of your own, in the places of the world. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o: { air?: boolean } = {}) {
    const heap = this.heap(mat), R = this.g.physics.R, p = geo.attributes.position; heap.shapes.push(geo)
    if (!o.air) heap.bodies.push(this.g.physics.addWorld(R.ColliderDesc.trimesh(new Float32Array(p.array), geo.index ? new Uint32Array(geo.index.array) : Uint32Array.from({ length: p.count }, (_, k) => k), R.TriMeshFlags.FIX_INTERNAL_EDGES))); return this
  }
  /** A library model that is only seen from afar: its simplest version, joined with others of its kit. A box stands for it. */
  model(name: string, x: number, z: number, yaw = 0) {
    const { root, meta } = this.g.assets.model(name), at = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, this.g.groundAt(x, z), z), [w, h, d] = meta.size ?? [1, 1, 1], R = this.g.physics.R; root.updateWorldMatrix(true, true)
    root.traverse((o) => { const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; if (m.isMesh && /_lod2$/.test(m.name)) this.heap(m.material).shapes.push(plain(m.geometry, ['position', 'normal', 'uv', ...(m.material.vertexColors ? ['color'] : [])]).applyMatrix4(m.matrixWorld).applyMatrix4(at)) })
    this.g.physics.addWorld(R.ColliderDesc.cuboid(w * 0.42, h * 0.4, d * 0.42).setTranslation(x, at.elements[13] + h * 0.4, z).setRotation(new THREE.Quaternion().setFromRotationMatrix(at))); return this
  }
  private heap(mat: Surface) { let h = this.heaps.get(mat); if (!h) this.heaps.set(mat, h = { shapes: [], bodies: [] }); return h }
  /** Joins what lies ready: one thing for each material, which knows how it sounds. */
  done(): Entity[] {
    const made = [...this.heaps].map(([mat, { shapes, bodies }]) => {
      const own = typeof mat === 'string', parts = ['position', 'normal', 'uv', ...(!own && mat.vertexColors ? ['color'] : [])]
      const e = this.g.mesh(mergeGeometries(shapes.map((s) => plain(s, parts))), { pos: [0, 0, 0], mat: own ? matOf(mat) : mat, body: 'none', shadow: own, data: own ? { surface: MAT[mat].sound } : {} }); for (const b of bodies) this.g.physics.owners.set(b.handle, e); return e
    }); this.heaps.clear(); return made
  }
}
