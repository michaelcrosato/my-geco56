// Draws many copies of a model in a few draw calls, however far apart they stand and whether they move or not: g.prop, g.box and all others set down one by one.
import { Matrix4, Mesh, Object3D, type BufferGeometry, type Material } from 'three'
import type { Game, Plugin } from '../game'
import { offAt, Stand, type Look } from './stand'
import { Veil, type Left } from './veil'

export interface Part { lods: BufferGeometry[]; /** How far each simpler version is from the first, in metres. */ off?: number[]; material: Material | Material[]; local: Matrix4; shadow: boolean }
/** How far things are drawn if nobody says so. In a land of kilometres one goes by what stands on the horizon: a lighthouse is there as long as it can be made out, and the card leaves out whatever is smaller than a pixel. */
export const farIn = (g: Game) => g.land?.soil.wide ? Infinity : 400
/** One copy in a batch. */
export class Slot {
  /** How often somebody has put it somewhere else. */ turn = 0
  constructor(/** Nothing once it is taken out. */ public stand: Stand | null, readonly index: number, readonly matrix: Matrix4) {}
  /** How much of its crown is left while it makes way for the camera. */ get left(): Left | undefined { return this.stand?.out.get(this.index) }
}
export class Batcher {
  readonly root = new Object3D()
  private stands = new Map<string, Stand>(); private veil: Veil; private news: Stand[] = []
  constructor(readonly g: Game) { this.root.name = 'batches'; this.root.matrixAutoUpdate = false; this.veil = new Veil(g) }
  /** Adds a copy. key names the kind; parts() is only called the first time. far is how many metres away it may still be seen. The crown of a tree fades when it hides the player. moves: it will not stay where it is, so it is no roof either. */
  add(key: string, parts: () => Part[], matrix: Matrix4, far = farIn(this.g), tree = false, moves = false): Slot {
    if (moves) key += ' that moves'; let s = this.stands.get(key); if (!s) { this.stands.set(key, s = this.stand(key, parts(), far, tree, !moves)); this.news.push(s) } return new Slot(s, s.add(matrix), matrix.clone())
  }
  private stand(key: string, parts: Part[], far: number, tree: boolean, roof: boolean): Stand {
    let r = 0.5; for (const p of parts) { const g = p.lods[0]; if (!g.boundingSphere) g.computeBoundingSphere(); r = Math.max(r, (g.boundingSphere!.center.length() + g.boundingSphere!.radius) * p.local.getMaxScaleOnAxis()) }
    // Where nobody says how far the simpler versions are off, their size decides. What is said of them says nothing of the pictures that lie on them, which slip: so they come later, unless they are leaves.
    const last = Math.max(...parts.map((p) => p.lods.length)), cut = (m: Material | Material[]) => [m].flat().some((x) => x.alphaTest > 0), off = (p: Part, l: number) => l ? p.off ? (p.off[l] ?? 0) * (cut(p.material) ? 1 : 3) : offAt(r * (l > 1 ? 38 : 14)) : 0
    const looks: Look[] = Array.from({ length: last }, (_, l) => ({ off: Math.max(...parts.map((p) => off(p, l))), pieces: parts.map((p) => ({ geo: p.lods[Math.min(l, p.lods.length - 1)], off: off(p, l), material: p.material, local: p.local, shadow: p.shadow })) }))
    return new Stand(this.g, this.root, 'batch:' + key, looks, { yields: tree, roof, far })
  }
  move(s: Slot, matrix: Matrix4) { if (!s.stand || s.matrix.equals(matrix)) return; s.matrix.copy(matrix); s.turn++; s.stand.set(s.index, matrix) }
  remove(s: Slot) { s.stand?.remove(s.index); s.stand = null }
  /** @internal What has not been in a picture yet: g.prepare() gets it ready. */
  unseen(): Object3D[] { return this.news.flatMap((s) => s.meshes) }
  /** @internal Crowns in the way go, others come back. */
  frame(dt = 0) { this.news.length = 0; let looked = false; for (const s of this.stands.values()) if (s.crown && s.count) { if (!looked) { looked = true; this.veil.look() } s.yield(this.veil, dt) } }
  clear() { for (const s of this.stands.values()) s.end(); this.stands.clear(); this.news.length = 0; this.root.clear() }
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
