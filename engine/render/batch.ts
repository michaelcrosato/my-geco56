// Draws many copies of a model in a few draw calls: one instanced mesh per model part and patch of ground,
// with simpler geometry further away.
import { InstancedBufferAttribute, InstancedMesh, Material, Matrix4, Mesh, Object3D, Sphere, Vector3, DynamicDrawUsage, StaticDrawUsage, type BufferGeometry } from 'three'
import type { Game, Plugin } from '../game'
import { Veil, crownOf, fading, type Crown, type Left } from './veil'

export interface Part { lods: BufferGeometry[]; /** How far each simpler version is from the first, in metres. */ off?: number[]; material: Material | Material[]; local: Matrix4; shadow: boolean }
/** One copy in a batch. */
export interface Slot { cell: Cell | null; index: number; matrix: Matrix4; /** How much of its crown is left while it makes way for the camera. */ left?: Left }
const WHOLE: Left = { k: 1, foot: 1 }, CELL = 36, _m = new Matrix4(), _v = new Vector3()

class Cell {
  slots: Slot[] = []; meshes: InstancedMesh[] = []; cap = 0; dirty = true; center = new Vector3(); radius = 1; level = 0; shown = true; /** In its first frame it is there even if it is empty: so the shaders of fading crowns are ready before anybody needs them. */ fresh = true
  constructor(readonly kind: Kind, readonly key: string, readonly moving: boolean, /** Holds the trees whose crowns make way. */ readonly aside = false) {}
  grow() {
    this.cap = Math.max(4, this.cap * 2, this.slots.length); for (const m of this.meshes) { m.removeFromParent(); m.dispose() }
    if (this.aside) this.fade = new InstancedBufferAttribute(new Float32Array(this.cap * 2), 2)
    this.meshes = this.kind.parts.map((p) => {
      const m = new InstancedMesh(this.geo(p), p.material as Material, this.cap); if (this.fade) { (m as Mesh).material = Array.isArray(p.material) ? p.material.map(fading) : fading(p.material); Object.assign(m, { perCopy: { aFade: this.fade } }) }
      m.instanceMatrix.setUsage(this.moving ? DynamicDrawUsage : StaticDrawUsage); m.castShadow = p.shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = !this.moving; m.name = 'batch:' + this.kind.name; m.userData.noCollide = true
      this.kind.batcher.root.add(m); return m
    })
    this.dirty = true
  }
  /** The geometry for the present level. */
  geo(p: Part) { return p.lods[Math.min(this.level, p.lods.length - 1)] }
  private fade?: InstancedBufferAttribute
  write() {
    this.dirty = false
    if (!this.slots.length && !this.meshes.length) return
    if (this.slots.length > this.cap) this.grow(), this.dirty = false
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity); let big = 0
    this.kind.parts.forEach((p, k) => {
      const m = this.meshes[k]; m.count = this.slots.length
      this.slots.forEach((s, i) => { _m.multiplyMatrices(s.matrix, p.local); _m.toArray(m.instanceMatrix.array as any, i * 16) }); m.instanceMatrix.needsUpdate = true
    })
    if (this.fade) { this.slots.forEach((s, i) => { const e = s.matrix.elements; Veil.mark(s.left ?? WHOLE, this.kind.crown!, e[13], Math.hypot(e[4], e[5], e[6]), this.fade!.array, i * 2) }); this.fade.needsUpdate = true }
    for (const s of this.slots) { _v.setFromMatrixPosition(s.matrix); lo.min(_v); hi.max(_v); big = Math.max(big, this.kind.radius * s.matrix.getMaxScaleOnAxis()) }
    if (this.slots.length) { this.center.copy(lo).add(hi).multiplyScalar(0.5); this.radius = hi.distanceTo(lo) / 2 + big } else this.radius = 0
    for (const m of this.meshes) m.boundingSphere = new Sphere(this.center.clone(), this.radius)
  }
}
class Kind {
  cells = new Map<string, Cell>(); radius = 1; off: number[] = []; /** Of trees: the crown that makes way when it hides the player. */ crown: Crown | null
  constructor(readonly batcher: Batcher, readonly name: string, readonly parts: Part[], readonly far: number, tree: boolean) {
    this.crown = tree ? crownOf(parts.map((p) => ({ geo: p.lods[0], local: p.local, material: p.material }))) : null
    for (const p of parts) { const g = p.lods[0]; g.computeBoundingSphere(); this.radius = Math.max(this.radius, (g.boundingSphere!.center.length() + g.boundingSphere!.radius) * p.local.getMaxScaleOnAxis()); p.off?.forEach((e, i) => { this.off[i] = Math.max(this.off[i] ?? 0, e) }) }
  }
}
export class Batcher {
  readonly root = new Object3D()
  private kinds = new Map<string, Kind>(); private turn = 0; private veil: Veil
  constructor(readonly g: Game) { this.root.name = 'batches'; this.root.matrixAutoUpdate = false; this.veil = new Veil(g) }
  /** Adds a copy. key names the kind; parts() is only called the first time. far is how many metres away it may still be seen. The crown of a tree fades when it hides the player. */
  add(key: string, parts: () => Part[], matrix: Matrix4, moving = false, far = 400, tree = false): Slot {
    let k = this.kinds.get(key); if (!k) { this.kinds.set(key, k = new Kind(this, key, parts(), far, tree)); if (k.crown) { const c = new Cell(k, 'aside', true, true); k.cells.set(c.key, c); c.grow() } }
    const slot: Slot = { cell: null, index: 0, matrix: matrix.clone() }; this.put(k, slot, moving); return slot
  }
  private put(k: Kind, s: Slot, moving: boolean) {
    _v.setFromMatrixPosition(s.matrix); const aside = s.left !== undefined, id = aside ? 'aside' : moving ? 'moving' : `${Math.floor(_v.x / CELL)},${Math.floor(_v.z / CELL)}`
    let c = k.cells.get(id); if (!c) k.cells.set(id, c = new Cell(k, id, moving || aside, aside))
    s.cell = c; s.index = c.slots.length; c.slots.push(s); c.dirty = true
  }
  move(s: Slot, matrix: Matrix4) {
    const c = s.cell; if (!c) return
    if (s.matrix.equals(matrix)) return
    s.matrix.copy(matrix)
    if (!c.moving) { this.remove(s); this.put(c.kind, s, true); return }
    c.dirty = true
  }
  remove(s: Slot) { const c = s.cell; if (!c) return; const last = c.slots.pop()!; if (last !== s) { c.slots[s.index] = last; last.index = s.index } s.cell = null; c.dirty = true }
  /** @internal What has not been in a picture yet: g.prepare() gets it ready. */
  unseen(): Object3D[] { const l: Object3D[] = []; for (const k of this.kinds.values()) for (const c of k.cells.values()) if (c.fresh) { c.write(); l.push(...c.meshes) } return l }
  /** Crowns in the way go, others come back. */
  private yield(dt: number) {
    let looked = false; for (const k of this.kinds.values()) if (k.crown) {
      if (!looked) { looked = true; this.veil.look(this.g.render.rigs.map((r) => r.three)) }
      for (const c of [...k.cells.values()]) if (c.slots.length && (c.aside || this.veil.near(c.center.x, c.center.y, c.center.z, c.radius))) for (const s of [...c.slots]) {
        const away = this.veil.hides(s.matrix.elements, 0, k.crown); if (!away && !s.left) continue
        const left = s.left ?? { k: 1, foot: 1 }, moved = this.veil.step(left, away, dt); if (!away && left.k >= 1 && left.foot >= 1) { this.remove(s); s.left = undefined; this.put(k, s, false) } else { s.left = left; if (!c.aside) { this.remove(s); this.put(k, s, false) } else if (moved) c.dirty = true }
      }
    }
  }
  /** @internal */ frame(dt = 0) {
    const q = this.g.render.quality, eye = this.g.render.rigs[0].three.position; this.turn++; this.yield(dt)
    for (const k of this.kinds.values()) for (const c of k.cells.values()) {
      if (c.dirty) c.write()
      if (c.fresh) { c.fresh = false; continue } if (c.moving && !c.aside || (this.turn + c.kind.name.length) % 6 !== 0) continue
      const d = Math.max(0, c.center.distanceTo(eye) - c.radius), size = k.radius, zoom = 60 / Math.max(10, this.g.render.rigs[0].three.fov), across = size * this.g.render.height * zoom * 0.87 / Math.max(0.1, d) // its radius on the screen
      const shown = c.slots.length > 0 && d < k.far * Math.max(1, zoom) && across > (q.view < 1 ? 2.4 : 1.4)
      if (shown !== c.shown) { c.shown = shown; for (const m of c.meshes) m.visible = shown }
      // a simpler version is drawn when it is less than about a pixel off; without that number the size decides
      const pixel = 1.2 * d / (Math.max(400, this.g.render.canvas.height) * zoom * 0.87 * q.view), lv = k.off.length ? (k.off[2] && k.off[2] < pixel ? 2 : k.off[1] < pixel ? 1 : 0) : d < size * 14 * q.view * zoom ? 0 : d < size * 38 * q.view * zoom ? 1 : 2
      if (lv !== c.level) { c.level = lv; c.meshes.forEach((m, i) => { const p = k.parts[i]; m.geometry = c.geo(p) }) }
      const cast = d < this.g.render.sun.far + 10; c.meshes.forEach((m, i) => { m.castShadow = cast && k.parts[i].shadow })
    }
  }
  clear() { for (const k of this.kinds.values()) for (const c of k.cells.values()) for (const m of c.meshes) m.dispose(); this.kinds.clear(); this.root.clear() }
}
/** Splits a model into drawable parts. Meshes named *_lod1, *_lod2 are the simpler versions of the mesh before them. */
export function partsOf(root: Object3D, shadow = true): Part[] {
  const parts: Part[] = [], byName = new Map<string, Part>(); root.updateMatrixWorld(true); const inv = new Matrix4().copy(root.matrixWorld).invert()
  root.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh) return
    const lod = /^(.*)_lod(\d)$/.exec(m.name)
    if (lod) { const p = byName.get(lod[1]); if (p) { p.lods[+lod[2]] = m.geometry; if (m.userData.off) (p.off ??= [])[+lod[2]] = m.userData.off } return }
    const part: Part = { lods: [m.geometry], material: m.material, local: new Matrix4().multiplyMatrices(inv, m.matrixWorld), shadow: shadow && m.castShadow !== false }
    parts.push(part); byName.set(m.name, part)
  })
  for (const p of parts) p.lods = p.lods.filter(Boolean)
  return parts
}
declare module '../game' { interface Game { /** Draws many copies cheaply. g.prop and g.scatter use it. */ batches: Batcher } }
export const batchPlugin: Plugin = {
  name: 'batches', order: 55, install(g) { g.batches = new Batcher(g) }, sceneStart(g) { g.scene.add(g.batches.root) }, frame(g, dt) { g.batches.frame(dt) }, sceneEnd(g) { g.batches.clear() },
}
