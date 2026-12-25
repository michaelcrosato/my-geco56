// Draws thousands of copies of a few hundred shapes: every frame it sorts what each camera can see by distance into
// one instanced draw per shape and level of detail. A forest costs some thirty draw calls, however many trees it has.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, Sphere, Vector3, type BufferGeometry, type Frustum, type Material, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { GLOBALS } from '../gpu/globals'
import { CASTS_FAR, CASTS_MID, CASTS_NEAR } from '../render/sun'
import { Veil, crownOf, fading, type Crown, type Left } from '../render/veil'

export interface CrowdPart { geo: BufferGeometry; material: Material; local?: Matrix4 }
export interface CrowdKind {
  /** Parts for each level of detail, nearest first. */ lods: CrowdPart[][]
  /** Radius of a ball around one copy at scale 1. */ radius: number
  shadow?: boolean; /** Metres at which it disappears. */ far?: number; /** Moves the switch between levels: 2 keeps detail twice as far. */ detail?: number
  /** Each copy has its own tint. */ tinted?: boolean; /** false: never makes way for the camera, as rocks do not. */ yields?: boolean
  /** The last level is a flat picture, seen from this many metres (at scale 1) on. */ flat?: number
}
/** One copy. */
export interface CrowdItem { group: Group; index: number; alive: boolean }
const CELL = 24, _s = new Sphere(), WAY = new Map<CrowdItem, 1 | 2>()
/** Copies of a group that stand near each other: which ones, a ball round them, and how far away it is. */
interface Patch { from: number; to: number; x: number; y: number; z: number; r: number; far: number }
/** What is in reach, in rings round the eye. */
const RINGS: Patch[][] = Array.from({ length: 40 }, () => [])

/** What is drawn of a group at one level of detail. The parts of a level stand in the same places, so they share one list of these. It grows with what is in sight: a large world has a hundred times as many copies. */
class Level {
  readonly meshes: InstancedMesh[]; n = 0; private room = 32; private at: InstancedBufferAttribute; private tint?: InstancedBufferAttribute; private fade?: InstancedBufferAttribute; private lists: InstancedBufferAttribute[] = []; private young = true
  /** shade: the layer of copies that only cast shadows (render/sun.ts). aside: for those whose crowns are on their way out. order: far levels are drawn after near ones, and after the ground. */
  constructor(readonly group: Group, parts: CrowdPart[], o: { shade?: number; aside?: boolean; order?: number } = {}) {
    const list = (k: number) => { const a = new InstancedBufferAttribute(new Float32Array(this.room * k), k); a.setUsage(DynamicDrawUsage); this.lists.push(a); return a }, { crowd, name } = group
    this.at = list(16); if (group.tint && !o.shade) this.tint = list(3); if (o.aside) this.fade = list(2)
    this.meshes = parts.map((p) => {
      const m = new InstancedMesh(p.geo, this.fade ? fading(p.material) : p.material, 0); m.instanceMatrix = this.at; Object.assign(m, { rests: true }); if (this.tint) m.instanceColor = this.tint; if (this.fade) Object.assign(m, { perCopy: { aFade: this.fade } })
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'crowd:' + name; m.renderOrder = o.order ?? 0; m.userData.noCollide = m.userData.noRoof = true; if (o.shade) { m.layers.set(o.shade); m.castShadow = true } else m.receiveShadow = true; crowd.root.add(m); return m
    })
  }
  /** One of the group's copies more. */
  add(i: number, left?: Left) {
    if (this.n === this.room) { this.room *= 2; for (const l of this.lists) { const was = l.array; l.array = new Float32Array(this.room * l.itemSize); l.array.set(was) } }
    const { mat, tint, crown } = this.group, a = this.at.array, o = this.n * 16, k = i * 16; for (let q = 0; q < 16; q++) a[o + q] = mat[k + q]
    if (this.tint) { const t = this.tint.array, c = this.n * 3; t[c] = tint![i * 3]; t[c + 1] = tint![i * 3 + 1]; t[c + 2] = tint![i * 3 + 2] }
    if (left) Veil.mark(left, crown!, mat[k + 13], Math.hypot(mat[k + 4], mat[k + 5], mat[k + 6]), this.fade!.array, this.n * 2); this.n++
  }
  /** Sends what has been added, and starts anew. The first time its meshes are there even if they are empty: so their shaders are ready before anybody needs them. */
  send() {
    const n = this.n; for (const m of this.meshes) { m.count = n; m.visible = n > 0 || this.young } this.n = 0; this.young = false; if (!n) return
    for (const a of this.lists) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
  drop() { for (const m of this.meshes) { m.removeFromParent(); m.dispose() } }
}

class Group {
  n = 0; mat = new Float32Array(16 * 64); tint?: Float32Array; rad = new Float32Array(64); items: CrowdItem[] = []
  cells: Patch[] = []; sorted = false
  /** Nearest first. */ private seen: Level[] = []; /** Copies that only cast shadows: those whose shade can fall into the sun's first map, into its second, and, in a simpler shape, into those behind. */ shade: Level[] = []; private aside: Level[] = []; low = -1
  /** Where its crown is, and the copies whose crowns are on their way out: how much is left of each. */ crown: Crown | null; readonly out = new Map<CrowdItem, Left>(); turning = false
  constructor(readonly crowd: Crowd, readonly name: string, readonly kind: CrowdKind) { this.crown = kind.yields === false ? null : crownOf(kind.lods[0]); if (kind.tinted) this.tint = new Float32Array(3 * 64) }
  push(m: Matrix4, tint?: [number, number, number]): CrowdItem {
    if (this.n * 16 === this.mat.length) { const g = (a: Float32Array) => { const b = new Float32Array(a.length * 2); b.set(a); return b }; this.mat = g(this.mat); this.rad = g(this.rad); if (this.tint) this.tint = g(this.tint) }
    const i = this.n++; m.toArray(this.mat, i * 16); this.rad[i] = this.kind.radius * m.getMaxScaleOnAxis(); if (this.tint) this.tint.set(tint ?? [1, 1, 1], i * 3)
    const it: CrowdItem = { group: this, index: i, alive: true }; this.items.push(it); this.sorted = false; return it
  }
  /** Copies that stand near each other go next to each other. */
  sort() {
    const n = this.n, key = (i: number) => (Math.floor(this.mat[i * 16 + 12] / CELL) + 512) * 1024 + Math.floor(this.mat[i * 16 + 14] / CELL) + 512, order = Array.from({ length: n }, (_, i) => i), keys = order.map(key); order.sort((a, b) => keys[a] - keys[b] || a - b)
    const mat = new Float32Array(this.mat.length), rad = new Float32Array(this.rad.length), tint = this.tint ? new Float32Array(this.tint.length) : undefined, items = this.items; this.items = []; this.cells = []; let last = NaN
    order.forEach((o, i) => { mat.set(this.mat.subarray(o * 16, o * 16 + 16), i * 16); rad[i] = this.rad[o]; tint?.set(this.tint!.subarray(o * 3, o * 3 + 3), i * 3); this.items.push(items[o]); items[o].index = i; if (keys[o] !== last) { last = keys[o]; this.cells.push({ from: i, to: i, x: 0, y: 0, z: 0, r: 0, far: 0 }) } this.cells[this.cells.length - 1].to = i + 1 })
    this.mat = mat; this.rad = rad; this.tint = tint; this.sorted = true
    for (const c of this.cells) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = c.from; i < c.to; i++) { const k = i * 16 + 12, r = rad[i]; x0 = Math.min(x0, mat[k] - r); x1 = Math.max(x1, mat[k] + r); y0 = Math.min(y0, mat[k + 1] - r); y1 = Math.max(y1, mat[k + 1] + r * 2); z0 = Math.min(z0, mat[k + 2] - r); z1 = Math.max(z1, mat[k + 2] + r) } c.x = (x0 + x1) / 2; c.y = (y0 + y1) / 2; c.z = (z0 + z1) / 2; c.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 }
  }
  /** Makes what is drawn. */
  build(shadows: number) {
    this.drop(); this.low = shadows; const K = this.kind, top = K.lods.length - (K.flat ? 2 : 1), small = K.radius < 1.7 && this.crowd.g.render.quality.view < 1 // on phones only trees and the like cast shadows
    this.seen = K.lods.map((l, i) => new Level(this, l, { order: i / 4 })); if (this.crown) K.lods.forEach((l, i) => { if (!i || l[0].material !== K.lods[0][0].material) this.away(i) }) // one for every shader that a crown needs on its way out: the flat picture has its own
    this.shade = K.shadow === false || small ? [] : [[shadows, CASTS_NEAR], [shadows, CASTS_MID], [2, CASTS_FAR]].map(([l, shade]) => new Level(this, K.lods[Math.min(top, l)], { shade }))
  }
  /** For the few whose crown makes way. */
  private away(l: number) { return this.aside[l] ??= new Level(this, this.kind.lods[l], { aside: true }) }
  /** Shows a copy at a level of detail. */
  show(i: number, l: number) { const left = this.out.size ? this.out.get(this.items[i]) : undefined; if (left) this.away(l).add(i, left); else this.seen[l].add(i) }
  send() { for (const l of this.seen) l.send(); for (const l of this.shade) l.send(); for (const l of this.aside) l?.send() }
  /** Moves the crowns on their way; true while any of them changes. */
  yield(v: Veil, dt: number): boolean {
    if (!this.crown || !this.n) return false; if (!this.sorted) this.sort(); let turning = false; const way = WAY; way.clear()
    for (const c of this.cells) if (v.near(c.x, c.y, c.z, c.r)) for (let i = c.from; i < c.to; i++) { const h = v.hides(this.mat, i * 16, this.crown); if (h) way.set(this.items[i], h) }
    for (const it of way.keys()) if (!this.out.has(it)) this.out.set(it, { k: 1, foot: 1 })
    for (const [it, left] of this.out) { if (it.alive && v.step(left, way.get(it) ?? 0, dt)) turning = true; if (!it.alive || left.k >= 1 && left.foot >= 1) this.out.delete(it), turning = true }
    return turning
  }
  drop() { for (const l of [...this.seen, ...this.shade, ...this.aside]) l?.drop(); this.seen = []; this.shade = []; this.aside = [] }
}

export class Crowd {
  readonly root = new Object3D()
  readonly groups = new Map<string, Group>()
  private last = new Float32Array(32); private stale = true; private veil: Veil
  constructor(readonly g: Game) { this.root.name = 'crowd'; this.root.matrixAutoUpdate = false; this.veil = new Veil(g) }
  /** Adds a copy. kind() is only called for a name that is new. */
  add(name: string, kind: () => CrowdKind, matrix: Matrix4, tint?: [number, number, number]): CrowdItem {
    let g = this.groups.get(name); if (!g) this.groups.set(name, g = new Group(this, name, kind())); this.stale = true; return g.push(matrix, tint)
  }
  remove(it: CrowdItem) {
    if (!it.alive) return; it.alive = false; const g = it.group, i = it.index, k = --g.n
    if (i !== k) { g.mat.copyWithin(i * 16, k * 16, k * 16 + 16); g.rad[i] = g.rad[k]; g.tint?.copyWithin(i * 3, k * 3, k * 3 + 3); g.items[i] = g.items[k]; g.items[i].index = i }
    g.items.length = k; g.sorted = false; this.stale = true
  }
  where(it: CrowdItem, out = new Vector3()) { const k = it.index * 16 + 12, m = it.group.mat; return out.set(m[k], m[k + 1], m[k + 2]) }
  /** Moves a copy to another height, after the ground under it changed. */
  lift(it: CrowdItem, y: number) { it.group.mat[it.index * 16 + 13] = y; it.group.sorted = false; this.stale = true }
  get count() { let n = 0; for (const g of this.groups.values()) n += g.n; return n }
  /** @internal sorts the copies for the cameras of this frame, when they moved enough to matter */
  frame(cams: PerspectiveCamera[], frustums: Frustum[], dt = 0) {
    const q = this.g.render.quality, L = this.last; let moved = this.stale, turning = false
    this.veil.look(cams); for (const g of this.groups.values()) if (g.turning = g.yield(this.veil, dt)) turning = true
    cams.forEach((c, i) => { const e = c.matrixWorld.elements, k = i * 7; const v = [e[12], e[13], e[14], e[8], e[9], e[10], c.fov * c.aspect]; if (moved || Math.abs(L[k] - v[0]) + Math.abs(L[k + 1] - v[1]) + Math.abs(L[k + 2] - v[2]) > 0.35 || Math.abs(L[k + 3] - v[3]) + Math.abs(L[k + 4] - v[4]) + Math.abs(L[k + 5] - v[5]) > 0.02 || Math.abs(L[k + 6] - v[6]) > 0.5) { moved = true; v.forEach((x, j) => { L[k + j] = x }) } })
    // Where the sun's first and second map end: they move with what the eye looks at.
    const { sun: S, rigs } = this.g.render, end = (i: number) => cams.reduce((m, c, k) => Math.max(m, S.end(i, c.near, S.far, rigs[k]?.focus)), 0), ends = [end(0), end(1)]; if (Math.abs(L[28] - ends[0]) > 1 || Math.abs(L[29] - ends[1]) > 1 || L[31] !== cams.length + S.far) { L[28] = ends[0]; L[29] = ends[1]; L[31] = cams.length + S.far; moved = true }
    const s = GLOBALS.gSunDir.value, sun = s.x + s.z * 3 + s.y * 7; if (Math.abs(L[30] - sun) > 0.02) { L[30] = sun; moved = true }
    if (!moved && !turning) return
    // A map ends at a certain depth. What stands behind that still belongs in it when its shade falls towards the eye, and what stands before it belongs in the next when it falls the other way.
    const near0 = L[28] + 2, near1 = L[29] < S.far ? L[29] + 2 : 1e9, behind = near1 * 0.9 - 4, look = cams.map((c) => { const e = c.matrixWorld.elements, slide = 2 * (s.x * e[8] + s.z * e[10]) / Math.max(s.y, 0.2); return { x: -e[8], y: -e[9], z: -e[10], back: Math.min(0, slide), on: Math.max(0, slide) } })
    // A copy that is out of sight still casts when its shade, as long as the sun is low, reaches into the picture.
    const run = Math.min(9, 1 / Math.max(s.y, 0.11)), sx = -s.x * run, sz = -s.z * run, falls = (x: number, y: number, z: number, r: number, high: number) => { for (let t = 0; t <= 1; t += 0.25) { _s.center.set(x + sx * high * t, y + r * 0.6 * (1 - t), z + sz * high * t); _s.radius = r + high * run * 0.13; for (let i = 0; i < cams.length; i++) if (frustums[i].intersectsSphere(_s)) return true } return false }
    this.stale = false; const least = q.name === 'low' ? 1 : 0, close0 = least ? 0.45 : 1 /* weak devices keep full detail only for what stands right here */, shadows = q.name === 'low' ? 2 : 1, dark = S.far + 6
    for (const g of this.groups.values()) {
      if (!moved && !g.turning) continue
      if (!g.n) { g.send(); continue } if (!g.sorted) g.sort(); if (g.low !== shadows) { g.build(shadows); this.stale = true } // once more in the next frame, without those that are empty
      const K = g.kind, thrift = !K.flat || q.name === 'high' ? 1 : least ? 0.55 : 0.68, flat0 = (K.flat ?? 1e9) * q.view * thrift, far = (K.far ?? Math.max(70, K.radius * 130)) * q.view * (least && !K.far ? 0.8 : 1), near = Math.max(9, K.radius * 8.5) * q.view * (K.detail ?? 1) * close0 * thrift, mid = K.flat ? flat0 * 0.52 : Math.max(24, K.radius * 25) * q.view * (K.detail ?? 1) * (least ? 0.5 : 1), last = K.lods.length - 1, top = cams.length, src = g.mat, shade = g.shade.length > 0
      // Most of a large world is out of reach. The rest is taken ring by ring: what near plants hide is never shaded.
      const reach = Math.max(far, shade ? dark : 0); for (const l of RINGS) l.length = 0
      for (const c of g.cells) {
        c.far = 1e9; for (let i = 0; i < top; i++) { const p = cams[i].position, dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z; c.far = Math.min(c.far, (Math.sqrt(dx * dx + dy * dy + dz * dz) - c.r) * Math.max(12, cams[i].fov) / 60) }
        if (c.far < reach) RINGS[Math.min(RINGS.length - 1, Math.max(0, Math.floor(c.far / CELL)))].push(c)
      }
      for (const l of RINGS) for (const c of l) {
        let seen = false; if (c.far < far) { _s.center.set(c.x, c.y, c.z); _s.radius = c.r + 1; for (let i = 0; i < top && !seen; i++) seen = frustums[i].intersectsSphere(_s) }
        const dim = shade && c.far < dark && (seen || falls(c.x, c.y, c.z, c.r, c.r)); if (!seen && !dim) continue
        for (let i = c.from; i < c.to; i++) {
          const k = i * 16, x = src[k + 12], y = src[k + 13], z = src[k + 14], r = g.rad[i]; let d = 1e9, vis = false, from = 1e9, to = -1e9
          for (let v = 0; v < top; v++) { const p = cams[v].position, f = look[v], dx = x - p.x, dy = y - p.y, dz = z - p.z, at = dx * f.x + dy * f.y + dz * f.z; from = Math.min(from, at + r * f.back - r); to = Math.max(to, at + r * f.on + r); const e = Math.sqrt(dx * dx + dy * dy + dz * dz) * cams[v].fov / 60; if (e < d) d = e; if (seen && !vis) { _s.center.set(x, y + r * 0.8, z); _s.radius = r * 1.5 + 0.6 + e * 0.02; vis = frustums[v].intersectsSphere(_s) } }
          const size = r / K.radius
          if (vis && d < far * (0.75 + 0.25 * size) && !(least && d > 90 && i & 1)) g.show(i, Math.min(last, d < near * size ? 0 : d < mid * size ? 1 : d < flat0 * size ? 2 : 3))
          if (dim && d < dark + r && (vis || falls(x, y, z, r * 1.1, r * 1.7))) { if (from < near1) g.shade[from < near0 ? 0 : 1].add(i); if (to > behind) g.shade[2].add(i) }
        }
      }
      g.send()
    }
  }
  clear() { for (const g of this.groups.values()) { g.drop(); for (const p of g.kind.lods.flat()) p.geo.dispose() } this.groups.clear(); this.stale = true }
}
