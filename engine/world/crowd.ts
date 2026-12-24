// Draws thousands of copies of a few hundred shapes: every frame it sorts what each camera can see by distance into
// one instanced draw per shape and level of detail. A forest costs some thirty draw calls, however many trees it has.
import { BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, Sphere, Vector3, type Frustum, type Material, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { GLOBALS } from '../render/chunks'
import { Veil, crownOf, fading, type Crown, type Left } from '../render/veil'

export interface CrowdPart { geo: BufferGeometry; material: Material; depth?: Material; local?: Matrix4 }
export interface CrowdKind {
  /** Parts for each level of detail, nearest first. */ lods: CrowdPart[][]
  /** Radius of a ball around one copy at scale 1. */ radius: number
  shadow?: boolean; /** Metres at which it disappears. */ far?: number; /** Moves the switch between levels: 2 keeps detail twice as far. */ detail?: number
  /** Each copy has its own tint. */ tinted?: boolean; /** false: never makes way for the camera, as rocks do not. */ yields?: boolean
  /** The last level is a flat picture, seen from this many metres (at scale 1) on. */ flat?: number
}
/** One copy. */
export interface CrowdItem { group: Group; index: number; alive: boolean }
const CELL = 24, MAKEWAY = 48, _s = new Sphere(), WAY = new Map<CrowdItem, 1 | 2>()

class Group {
  n = 0; mat = new Float32Array(16 * 64); tint?: Float32Array; rad = new Float32Array(64); items: CrowdItem[] = []
  cells: { from: number; to: number; x: number; y: number; z: number; r: number }[] = []; sorted = false
  meshes: InstancedMesh[][] = []; /** Copies that only cast shadows: those whose shade can fall into the sharp map near the camera, and simpler ones for the rest. */ shade: InstancedMesh[][] = []; size = 0; low = -1
  /** Where its crown is, and the copies whose crowns are on their way out: how much is left of each. */ crown: Crown | null; readonly out = new Map<CrowdItem, Left>(); turning = false; private veiled: InstancedMesh[][] = []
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
    order.forEach((o, i) => { mat.set(this.mat.subarray(o * 16, o * 16 + 16), i * 16); rad[i] = this.rad[o]; tint?.set(this.tint!.subarray(o * 3, o * 3 + 3), i * 3); this.items.push(items[o]); items[o].index = i; if (keys[o] !== last) { last = keys[o]; this.cells.push({ from: i, to: i, x: 0, y: 0, z: 0, r: 0 }) } this.cells[this.cells.length - 1].to = i + 1 })
    this.mat = mat; this.rad = rad; this.tint = tint; this.sorted = true
    for (const c of this.cells) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = c.from; i < c.to; i++) { const k = i * 16 + 12, r = rad[i]; x0 = Math.min(x0, mat[k] - r); x1 = Math.max(x1, mat[k] + r); y0 = Math.min(y0, mat[k + 1] - r); y1 = Math.max(y1, mat[k + 1] + r * 2); z0 = Math.min(z0, mat[k + 2] - r); z1 = Math.max(z1, mat[k + 2] + r) } c.x = (x0 + x1) / 2; c.y = (y0 + y1) / 2; c.z = (z0 + z1) / 2; c.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 }
  }
  /** Makes the drawn meshes, big enough for every copy. */
  build(shadows: number) {
    this.drop(); this.size = Math.max(4, this.mat.length / 16); this.low = shadows
    const make = (p: CrowdPart, layer: number) => {
      const m = new InstancedMesh(p.geo, p.material, 0); m.instanceMatrix = new InstancedBufferAttribute(new Float32Array(this.size * 16), 16); m.instanceMatrix.setUsage(DynamicDrawUsage); if (this.tint && layer === 0) { m.instanceColor = new InstancedBufferAttribute(new Float32Array(this.size * 3), 3); m.instanceColor.setUsage(DynamicDrawUsage) }
      m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'crowd:' + this.name; m.userData.noCollide = m.userData.noRoof = true; if (p.depth) m.customDepthMaterial = p.depth
      if (layer) { m.layers.set(1); m.castShadow = true } else m.receiveShadow = true; m.visible = false; this.crowd.root.add(m); return m
    }
    this.meshes = this.kind.lods.map((l) => l.map((p) => make(p, 0))); const top = this.kind.lods.length - (this.kind.flat ? 2 : 1); const small = this.kind.radius < 1.7 && this.crowd.g.render.quality.view < 1; /* on phones only trees and the like cast shadows */ this.shade = this.kind.shadow === false || small ? [] : [shadows, 2].map((l) => this.kind.lods[Math.min(top, l)].map((p) => make(p, 1)))
    for (const m of this.shade[1] ?? []) { let n = 0; m.onBeforeShadow = (_r, _o, _c, cam: any) => { n = m.count; if (cam === this.crowd.first) m.count = 0 }; m.onAfterShadow = () => { m.count = n } }
  }
  /** Meshes for the few whose crown makes way, with room for 48. */
  aside(l: number): InstancedMesh[] {
    return this.veiled[l] ??= this.kind.lods[l].map((p) => {
      const geo = new BufferGeometry(); for (const [n, a] of Object.entries(p.geo.attributes)) geo.setAttribute(n, a); geo.setIndex(p.geo.index); const f = new InstancedBufferAttribute(new Float32Array(MAKEWAY * 2), 2); f.setUsage(DynamicDrawUsage); geo.setAttribute('aFade', f)
      const m = new InstancedMesh(geo, fading(p.material, this.crowd.g.render.quality.msaa > 2), MAKEWAY); m.instanceMatrix = new InstancedBufferAttribute(new Float32Array(MAKEWAY * 16), 16); m.instanceMatrix.setUsage(DynamicDrawUsage); if (this.tint) { m.instanceColor = new InstancedBufferAttribute(new Float32Array(MAKEWAY * 3), 3); m.instanceColor.setUsage(DynamicDrawUsage) }
      m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = 'crowd:' + this.name; m.userData.noCollide = m.userData.noRoof = true; this.crowd.root.add(m); return m
    })
  }
  /** Is anything drawn aside at this level? */ shown(l: number) { return !!this.veiled[l]?.[0]?.visible }
  /** Moves the crowns on their way; true while any of them changes. */
  yield(v: Veil, dt: number): boolean {
    if (!this.crown || !this.n) return false; if (!this.sorted) this.sort(); let turning = false; const way = WAY; way.clear()
    for (const c of this.cells) if (v.near(c.x, c.y, c.z, c.r)) for (let i = c.from; i < c.to; i++) { const h = v.hides(this.mat, i * 16, this.crown); if (h) way.set(this.items[i], h) }
    for (const it of way.keys()) if (!this.out.has(it)) this.out.set(it, { k: 1, foot: 1 })
    for (const [it, left] of this.out) { if (it.alive && v.step(left, way.get(it) ?? 0, dt)) turning = true; if (!it.alive || left.k >= 1 && left.foot >= 1) this.out.delete(it), turning = true }
    return turning
  }
  drop() { for (const m of [...this.meshes.flat(), ...this.shade.flat(), ...this.veiled.flat()]) { m.removeFromParent(); m.dispose() } for (const l of this.veiled) for (const m of l ?? []) m.geometry.dispose(); this.meshes = []; this.shade = []; this.veiled = [] }
}

export class Crowd {
  readonly root = new Object3D()
  readonly groups = new Map<string, Group>()
  /** @internal camera of the sharp shadow map near the eye */ first: any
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
    if (L[31] !== cams.length + q.shadowFar) { L[31] = cams.length + q.shadowFar; moved = true }
    const s = GLOBALS.gSunDir.value, sun = s.x + s.z * 3 + s.y * 7; if (Math.abs(L[30] - sun) > 0.02) { L[30] = sun; moved = true }
    const shadow = (this.g.render.sun as any).shadow ?? {}; this.first = shadow.getCamera?.(0)
    if (!moved && !turning) return
    // The sharp map ends at a certain depth. What stands behind that still belongs in it when its shade falls towards the eye.
    const sharp = (shadow._cascadeData?.[0]?.y || 29) + 2, look = cams.map((c) => { const e = c.matrixWorld.elements; return { x: -e[8], y: -e[9], z: -e[10], back: 2 * Math.min(0, (s.x * e[8] + s.z * e[10]) / Math.max(s.y, 0.2)) } })
    // A copy that is out of sight still casts when its shade, as long as the sun is low, reaches into the picture.
    const run = Math.min(9, 1 / Math.max(s.y, 0.11)), sx = -s.x * run, sz = -s.z * run, falls = (x: number, y: number, z: number, r: number, high: number) => { for (let t = 0; t <= 1; t += 0.25) { _s.center.set(x + sx * high * t, y + r * 0.6 * (1 - t), z + sz * high * t); _s.radius = r + high * run * 0.13; for (let i = 0; i < cams.length; i++) if (frustums[i].intersectsSphere(_s)) return true } return false }
    this.stale = false; const least = q.name === 'low' ? 1 : 0, close0 = least ? 0.45 : 1 /* weak devices keep full detail only for what stands right here */, shadows = q.name === 'low' ? 2 : 1, dark = q.shadowFar + 6
    for (const g of this.groups.values()) {
      if (!moved && !g.turning) continue
      if (!g.n) { for (const l of g.meshes) for (const m of l) m.visible = false; for (const m of g.shade.flat()) m.visible = false; continue }
      if (!g.sorted) g.sort(); if (g.size < g.n || g.low !== shadows) g.build(shadows)
      const K = g.kind, thrift = !K.flat || q.name === 'high' ? 1 : least ? 0.55 : 0.68, flat0 = (K.flat ?? 1e9) * q.view * thrift, far = (K.far ?? Math.max(70, K.radius * 130)) * q.view * (least && !K.far ? 0.8 : 1), near = Math.max(9, K.radius * 8.5) * q.view * (K.detail ?? 1) * close0 * thrift, mid = K.flat ? flat0 * 0.52 : Math.max(24, K.radius * 25) * q.view * (K.detail ?? 1) * (least ? 0.5 : 1), nl = K.lods.length, count = [0, 0, 0, 0], top = cams.length, cast = [0, 0], away = g.out.size ? [0, 0, 0, 0] : null
      const src = g.mat, col = g.tint, shade = g.shade.length ? g.shade.map((l) => l[0].instanceMatrix.array as Float32Array) : null
      for (const c of g.cells) {
        let seen = false, close = 1e9; for (let i = 0; i < top; i++) { const p = cams[i].position, z = 60 / Math.max(12, cams[i].fov), d = Math.max(0, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - c.r) / z; if (d < close) close = d; if (d < far && !seen) { _s.center.set(c.x, c.y, c.z); _s.radius = c.r + 1; seen = frustums[i].intersectsSphere(_s) } }
        const dim = shade && close < dark && (seen || falls(c.x, c.y, c.z, c.r, c.r)); if (!seen && !dim) continue
        for (let i = c.from; i < c.to; i++) {
          const k = i * 16, x = src[k + 12], y = src[k + 13], z = src[k + 14], r = g.rad[i]; let d = 1e9, vis = false, deep = 1e9
          for (let v = 0; v < top; v++) { const p = cams[v].position, f = look[v], dx = x - p.x, dy = y - p.y, dz = z - p.z; deep = Math.min(deep, dx * f.x + dy * f.y + dz * f.z + r * f.back - r); const e = Math.sqrt(dx * dx + dy * dy + dz * dz) * cams[v].fov / 60; if (e < d) d = e; if (seen && !vis) { _s.center.set(x, y + r * 0.8, z); _s.radius = r * 1.5 + 0.6 + e * 0.02; vis = frustums[v].intersectsSphere(_s) } }
          const size = r / K.radius
          if (vis && d < far * (0.75 + 0.25 * size) && !(least && d > 90 && i & 1)) { let l = d < near * size ? 0 : d < mid * size ? 1 : d < flat0 * size ? 2 : 3; if (l >= nl) l = nl - 1
            const left = away ? g.out.get(g.items[i]) : undefined
            if (left !== undefined && away![l] < MAKEWAY) { const j = away![l]++, tall = Math.hypot(src[k + 4], src[k + 5], src[k + 6]); for (const m of g.aside(l)) { const a = m.instanceMatrix.array as Float32Array, f = m.geometry.attributes.aFade.array as Float32Array; for (let q = 0; q < 16; q++) a[j * 16 + q] = src[k + q]; Veil.mark(left, g.crown!, y, tall, f, j * 2); if (col) (m.instanceColor!.array as Float32Array).set([col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], j * 3) } }
            else { const j = count[l]++; for (const m of g.meshes[l]) { const a = m.instanceMatrix.array as Float32Array, o = j * 16; for (let q = 0; q < 16; q++) a[o + q] = src[k + q]; if (col) { const t = m.instanceColor!.array as Float32Array; t[j * 3] = col[i * 3]; t[j * 3 + 1] = col[i * 3 + 1]; t[j * 3 + 2] = col[i * 3 + 2] } } } }
          if (dim && d < dark + r && (vis || falls(x, y, z, r * 1.1, r * 1.7))) { const f = deep < sharp ? 0 : 1, o = cast[f]++ * 16, a = shade![f]; for (let q = 0; q < 16; q++) a[o + q] = src[k + q] }
        }
      }
      g.meshes.forEach((l, i) => l.forEach((m) => { m.count = count[i]; m.visible = count[i] > 0; if (count[i]) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, count[i] * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, count[i] * 3); m.instanceColor.needsUpdate = true } } }))
      for (let l = 0; l < nl; l++) if (away?.[l] || g.shown(l)) for (const m of g.aside(l)) { const n = m.count = away?.[l] ?? 0; m.visible = n > 0; if (n) for (const a of [m.instanceMatrix, m.instanceColor, m.geometry.attributes.aFade as InstancedBufferAttribute]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true } }
      g.shade.forEach((l, f) => l.forEach((m, i) => { m.count = cast[f]; m.visible = cast[f] > 0; if (!cast[f]) return; if (i) (m.instanceMatrix.array as Float32Array).set(shade![f].subarray(0, cast[f] * 16)); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, cast[f] * 16); m.instanceMatrix.needsUpdate = true }))
    }
  }
  clear() { for (const g of this.groups.values()) { g.drop(); for (const p of g.kind.lods.flat()) p.geo.dispose() } this.groups.clear(); this.stale = true }
}
