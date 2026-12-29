// What grows and lies about in a landscape, thousands of copies of a few hundred shapes. A forest costs some thirty draw calls, however many trees it has: see render/stand.ts.
import { Matrix4, Object3D, Vector3, type BufferGeometry, type Material, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { offAt, Stand } from '../render/stand'
import { Veil } from '../render/veil'
import { develop } from './far'

export interface CrowdPart { geo: BufferGeometry; material: Material; local?: Matrix4; /** Can it be drawn yet? */ ready?: () => boolean }
export interface CrowdKind {
  /** Parts for each level of detail, nearest first. */ lods: CrowdPart[][]
  /** Radius of a ball around one copy at scale 1. */ radius: number
  shadow?: boolean; /** Metres at which it disappears. */ far?: number; /** Moves the switch between levels: 2 keeps detail twice as far. */ detail?: number
  /** Each copy has its own tint. */ tinted?: boolean; /** false: never makes way for the camera, as rocks do not. */ yields?: boolean
  /** The last level is a flat picture, seen from this many metres (at scale 1) on; and the one before it from so many, if not about half as many. */ flat?: number; mid?: number
}
/** One copy. */
export interface CrowdItem { group: Group; index: number; alive: boolean }

class Group {
  readonly stand: Stand; /** From so many metres on it is not drawn on a good computer. */ private far = 0
  constructor(readonly crowd: Crowd, readonly name: string, readonly kind: CrowdKind) {
    // From where on a level will do: so far away its mistakes are smaller than a pixel. A smaller picture needs less, a long lens more, and weak devices are content with two pixels: Sight.loose says so.
    const K = kind, r = K.radius, k = K.detail ?? 1, near = Math.max(9, r * 8.5) * k, mid = K.mid ?? K.flat ? K.mid ?? K.flat! * 0.52 : Math.max(24, r * 25) * k, at = [0, near, mid, K.flat ?? 0], last = K.lods.length - 1, q = crowd.g.render.quality, small = r < 1.7 && q.view < 1 // on phones only trees and the like cast shadows
    this.stand = new Stand(crowd.g, crowd.root, 'crowd:' + name, K.lods.map((pieces, l) => ({ off: offAt(K.flat && l === last ? K.flat : at[l]), pieces, flat: !!K.flat && l === last })), { yields: K.yields !== false, shadow: K.shadow !== false && !small }); Object.assign(this.stand.copies, { below: 12, dim: q.name === 'low' ? 2 : 1 }); this.far = K.flat && crowd.horizon ? crowd.horizon.value.y / q.view : K.far ?? Math.max(70, r * 130)
  }
  /** How far it is seen with this quality. */ reach(q: { name: string; view: number }) { this.stand.copies.far = this.far * q.view * (q.name === 'low' && !this.kind.far ? 0.8 : 1) }
  get n() { return this.stand.count } /** Matrices of all copies. */ get mat() { return this.stand.mat } get crown() { return this.stand.crown }
}

export class Crowd {
  readonly root = new Object3D(); /** @internal Of a land of kilometres: how far off trees begin to shrink into the colour of the woods, and where they are gone. */ horizon?: { value: { x: number; y: number } }
  readonly groups = new Map<string, Group>()
  private veil: Veil
  constructor(readonly g: Game) { this.root.name = 'crowd'; this.root.matrixAutoUpdate = false; this.veil = new Veil(g) }
  /** Adds a copy. kind() is only called for a name that is new. */
  add(name: string, kind: () => CrowdKind, matrix: Matrix4, tint?: [number, number, number]): CrowdItem {
    let g = this.groups.get(name); if (!g) this.groups.set(name, g = new Group(this, name, kind())); return { group: g, index: g.stand.add(matrix, g.kind.tinted ? tint : undefined), alive: true }
  }
  remove(it: CrowdItem) { if (!it.alive) return; it.alive = false; it.group.stand.remove(it.index) }
  where(it: CrowdItem, out = new Vector3()) { const k = it.index * 16 + 12, m = it.group.stand.mat; return out.set(m[k], m[k + 1], m[k + 2]) }
  /** Moves a copy to another height, after the ground under it changed. */
  lift(it: CrowdItem, y: number) { const { stand: s } = it.group; _m.fromArray(s.mat, it.index * 16); _m.elements[13] = y; s.set(it.index, _m) }
  get count() { let n = 0; for (const g of this.groups.values()) n += g.n; return n }
  /** @internal crowns that hide the player go, others come back */
  frame(cams: PerspectiveCamera[], dt = 0) { develop(this.g); this.veil.look(cams); const { quality } = this.g.render; for (const g of this.groups.values()) { g.reach(quality); g.stand.yield(this.veil, dt) } }
  clear() { for (const g of this.groups.values()) { g.stand.end(); for (const p of g.kind.lods.flat()) p.geo.dispose() } this.groups.clear() }
}
const _m = new Matrix4()
