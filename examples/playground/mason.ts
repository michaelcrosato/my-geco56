// Builds what stands still: blocks, round towers, walls with windows in them, all out of a few surfaces. Whatever has the same surface is one
// draw for the whole garden, for the colours lie in the corners of the shapes; it is cut into squares, of which nobody draws those out of
// sight. Every block has an exact body of its own to stand on, run along and hang from.
import { boxGeometry, Rng, smooth, THREE, type Entity, type Game } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

interface Look { /** A surface of the library: ./geco find --kind material stone */ base: string; color: string; /** How much lighter than its picture. */ light?: number; /** Metres of one repeat. */ tile: number; /** How a step on it sounds. */ sound: string; /** Old walls are darker and greener at their foot, and no two stones alike. */ old?: boolean }
/** What the yard is made of. Yellow takes hands, blue is run on, red pushes back: nothing else has these colours. */
export const MAT = {
  stone: { base: 'stone_blocks', color: '#fff0d6', light: 1.22, tile: 3.2, sound: 'stone', old: true }, rubble: { base: 'stone_wall', color: '#fff4e2', light: 1.12, tile: 2.6, sound: 'stone', old: true }, paving: { base: 'sandstone_blocks', color: '#fff3dc', tile: 3, sound: 'stone' },
  oak: { base: 'planks_oak', color: '#ffffff', tile: 2, sound: 'wood' }, slate: { base: 'roof_dark', color: '#c3a4d8', tile: 2.4, sound: 'stone' }, tiles: { base: 'roof_dark', color: '#ff9364', light: 2.5, tile: 2.6, sound: 'stone' }, hedge: { base: 'hedge', color: '#ffffff', tile: 2, sound: 'leaves' },
  trim: { base: 'stucco', color: '#f3e8d0', tile: 1.4, sound: 'stone' }, plaster: { base: 'stucco', color: '#ffeccb', tile: 1.4, sound: 'stone' }, dark: { base: 'stucco', color: '#2c2723', tile: 1.4, sound: 'stone' }, chalk: { base: 'stucco', color: '#f6f3ea', tile: 1.4, sound: 'grass' }, cloth: { base: 'stucco', color: '#7d5bb5', tile: 1.4, sound: 'cloth' }, glass: { base: 'stucco', color: '#53697a', tile: 1.4, sound: 'glass' }, leaf: { base: 'stucco', color: '#6f9468', tile: 1.4, sound: 'wood' },
  run: { base: 'stucco', color: '#2f86dd', tile: 1.4, sound: 'dirt' }, hands: { base: 'stucco', color: '#ffc020', tile: 1.4, sound: 'wood' }, push: { base: 'stucco', color: '#e23c28', tile: 1.4, sound: 'wood' },
} satisfies Record<string, Look>
export type Mat = keyof typeof MAT

export type V3 = readonly [number, number, number]
export interface BlockOptions { /** Turned to the left, and tipped so that its far end (+Z) is lower. */ turn?: number; tip?: number; /** Metres its edges are rounded: 0.02 if not said. Weak phones leave out what is less than 0.05. */ round?: number; /** Only to be seen. */ air?: boolean; /** Only to stand on and run into: for what is drawn as another shape. */ bare?: boolean }
/** Metres of a square that is drawn as a whole. */ const SQUARE = 22
const all = (v: THREE.BufferGeometry) => new Float32Array(v.attributes.position.array), _c = new THREE.Color()

/** Tells a batch how much is there of each of its shapes, but only while one of them comes or goes: else it would be looked at anew for every picture. */
export function thinning(g: Game, all: THREE.BatchedMesh, looks: readonly ({ paint: { there: number } } | undefined)[]) {
  const own = Object.assign(all as THREE.Object3D, { paint: { there: 1 }, each: undefined as unknown }); let left = 3; all.userData.looks = looks
  g.frame(() => { left = looks.some((l) => l && l.paint.there < 1) ? 3 : left - 1; own.each = left > 0 ? looks : undefined })
}

export class Mason {
  private heaps = new Map<string, Map<string, THREE.BufferGeometry[]>>(); private owners = new Map<string, Entity>(); private dice = new Rng('stones'); private lids: { paint: { there: number } }[] = []; private lid = -1
  /** Weak phones get rounder things with fewer corners. */ private readonly low: boolean
  constructor(readonly g: Game) { this.low = g.render.quality.name === 'low' }
  /** A block, by its middle and its size. */
  block(mat: Mat, [x, y, z]: V3, [w, h, d]: V3, o: BlockOptions = {}) {
    const fine = o.round ?? 0.02, round = fine < 0.05 && this.low ? 0 : fine, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tip ?? 0, o.turn ?? 0, 0, 'YXZ')), R = this.g.physics.R
    if (!o.bare) this.heap(mat, boxGeometry(w, h, d, round, MAT[mat].tile).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(1, 1, 1))))
    if (!o.air) this.body(mat, R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(turn)); return this
  }
  /** Something round that stands upright, by the middle of its foot: a tower, or with another radius at its top a roof. */
  drum(mat: Mat, [x, y, z]: V3, r: number, h: number, o: { top?: number; sides?: number; air?: boolean } = {}) {
    const top = o.top ?? r, geo = new THREE.CylinderGeometry(Math.max(top, 0.01), Math.max(r, 0.01), h, Math.min(o.sides ?? 28, this.low ? 18 : 99)), { uv, normal } = geo.attributes, { tile } = MAT[mat], round = Math.max(1, Math.round(2 * Math.PI * Math.max(r, top) / tile)), R = this.g.physics.R
    for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getY(i)) > 0.99) uv.setXY(i, uv.getX(i) * 2 * r / tile, uv.getY(i) * 2 * r / tile); else uv.setXY(i, uv.getX(i) * round, uv.getY(i) * Math.hypot(h, r - top) / tile)
    this.heap(mat, geo.translate(x, y + h / 2, z)); if (!o.air) this.body(mat, top === r ? R.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z) : R.ColliderDesc.convexHull(all(geo))!); return this
  }
  /** A flat ring, or a piece of one, by the middle of its foot: the ledge of a tower, a balcony. From one radius to another, so high, from one direction to another as yaw goes. */
  ring(mat: Mat, [x, y, z]: V3, [r0, r1]: readonly [number, number | ((u: number) => number)], h: number, [from, to]: readonly [number, number] = [0, 2 * Math.PI], o: { air?: boolean } = {}) {
    const whole = to - from > 6.28, n = Math.max(typeof r1 === 'number' ? 3 : 14, Math.round((to - from) * (this.low ? 3.5 : 6))), arc = (far: number | ((u: number) => number), back = false) => Array.from({ length: n + (whole ? 0 : 1) }, (_, k) => { const u = (back ? n - k : k) / n, a = from + (to - from) * u, r = typeof far === 'number' ? far : far(u); return new THREE.Vector2(Math.sin(a) * r, -Math.cos(a) * r) }), s = new THREE.Shape(whole ? arc(r1) : [...arc(r1), ...arc(r0, true)]); if (whole) s.holes.push(new THREE.Path(arc(r0, true)))
    return this.shape(mat, this.pull(mat, s, h).rotateX(-Math.PI / 2).translate(x, y, z), o)
  }
  /** An outline of x and y, pulled out to a depth along z: ramps, gables, walls with holes in them. It stands with its middle at a place, turned to the left. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], deep: number, [x, y, z]: V3, turn = 0, o: { air?: boolean; holes?: readonly (readonly (readonly [number, number])[])[] } = {}) {
    const line = (l: readonly (readonly [number, number])[]) => l.map(([a, b]) => new THREE.Vector2(a, b)), s = new THREE.Shape(line(outline)); for (const h of o.holes ?? []) s.holes.push(new THREE.Path(line(h)))
    return this.shape(mat, this.pull(mat, s, deep).translate(0, 0, -deep / 2).rotateY(turn).translate(x, y, z), o)
  }
  private pull(mat: Mat, s: THREE.Shape, deep: number) { const geo = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }), { uv } = geo.attributes, { tile } = MAT[mat]; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile); return geo }
  /** A shape of your own, in the places of the world. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o: { air?: boolean } = {}) {
    const R = this.g.physics.R; this.heap(mat, geo); if (!o.air) this.body(mat, R.ColliderDesc.trimesh(all(geo), geo.index ? new Uint32Array(geo.index.array) : Uint32Array.from({ length: geo.attributes.position.count }, (_, k) => k), R.TriMeshFlags.FIX_INTERNAL_EDGES)); return this
  }
  /** What build() makes can thin out: a roof over whoever comes in. Cameras look past it. there: how much of it is to be seen, 0 to 1. */
  over(build: () => void) { const look = { paint: { there: 1 } }; this.lid = this.lids.push(look) - 1; build(); this.lid = -1; return look.paint }
  /** Solid, and it sounds like that. */
  private body(mat: Mat, desc: Parameters<Game['physics']['addWorld']>[0]) {
    const { sound } = MAT[mat], soft = this.lid >= 0, key = `${sound}${soft}`; let e = this.owners.get(key); if (!e) this.owners.set(key, e = Object.defineProperty(this.g.add(new THREE.Object3D(), { name: sound, data: { surface: sound } }), '_soft', { value: soft })); this.g.physics.owners.set(this.g.physics.addWorld(desc).handle, e)
  }
  /** Puts a shape to those of its surface and its square: every corner by itself, in the colour of its stone, darker and greener where that has long stood in the grass. */
  private heap(mat: Mat, geo: THREE.BufferGeometry) {
    const { base, color, light = 1, old }: Look = MAT[mat], f = geo.clone(), { x, z } = new THREE.Box3().setFromBufferAttribute(f.attributes.position as THREE.BufferAttribute).getCenter(new THREE.Vector3()), n = f.attributes.position.count, tint = new Float32Array(n * 3), own = light * (1 + (this.dice.next() - 0.5) * (old ? 0.12 : 0.05)); _c.set(color)
    for (let i = 0; i < n; i++) { const y = f.attributes.position.getY(i), k = old ? 1 - 0.34 * smooth(1.5, -0.3, y) : 1; tint[i * 3] = _c.r * own * k; tint[i * 3 + 1] = _c.g * own * (0.25 + 0.75 * k); tint[i * 3 + 2] = _c.b * own * k * (0.3 + 0.7 * k) }
    for (const name of Object.keys(f.attributes)) if (!['position', 'normal', 'uv'].includes(name)) f.deleteAttribute(name); f.setAttribute('color', new THREE.BufferAttribute(tint, 3))
    if (!f.index) f.setIndex(Array.from({ length: n }, (_, k) => k)); let h = this.heaps.get(base); if (!h) this.heaps.set(base, h = new Map()); const key = this.lid >= 0 ? `lid ${this.lid}` : `${Math.floor(x / SQUARE)}|${Math.floor(z / SQUARE)}`, l = h.get(key); if (l) l.push(f); else h.set(key, [f])
  }
  /** Draws what lies ready. */
  done() {
    for (const [base, squares] of this.heaps) {
      const mat = this.g.mat({ base }).clone(), shapes = [...squares.values()].map((l) => mergeGeometries(l)), all = new THREE.BatchedMesh(shapes.length, shapes.reduce((n, s) => n + s.attributes.position.count, 0), shapes.reduce((n, s) => n + s.index!.count, 0), mat)
      mat.vertexColors = true; for (const s of shapes) all.addInstance(all.addGeometry(s)); const each = [...squares.keys()].map((k) => k.startsWith('lid') ? this.lids[+k.slice(4)] : undefined); if (each.some(Boolean)) thinning(this.g, all, each); all.castShadow = all.receiveShadow = true; all.name = base; this.g.scene.add(all)
    } this.heaps.clear()
  }
}
