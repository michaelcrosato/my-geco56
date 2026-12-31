// Many copies of one model, each with a place, a size and a colour of its own: trees, rocks, props. Whoever scatters them (world/crowd.ts) or sets them down one by one (batch.ts) gives their places; which of them are in
// sight, and how finely each is drawn, is found out in gpu/copies.ts. Trees give up their crowns here where these stand in the way of a camera (veil.ts): meanwhile they are drawn apart, and only their shadow stays.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, type Material, type Object3D } from 'three'
import { listOf } from '../core/corners'
import type { Game } from '../game'
import { Copies, type Form } from '../gpu/copies'
import { Veil, crownOf, fading, type Crown, type Left } from './veil'

/** What of a model has one material. off: where it is off by something else than the rest of its look. */
export interface Piece { geo: BufferGeometry; off?: number; /** Can it be drawn yet? */ ready?: () => boolean; material: Material | Material[]; local?: Matrix4; /** false: it throws no shadow. */ shadow?: boolean }
/** The model for copies that look smaller: it is so many metres off from the first, for a copy of size 1. flat: a picture that turns to the eye. */
export interface Look { off: number; pieces: Piece[]; flat?: boolean }
/** How many metres a shape may be off where it is so far away, seen through a lens of 60 degrees in a picture 1080 pixels high: one pixel. */
export const offAt = (metres: number) => metres * 2 * Math.tan(Math.PI / 6) / 1080

const WAY = new Map<number, 1 | 2>(), _m = new Matrix4(), _p = new Matrix4()
export class Stand {
  readonly copies: Copies; /** Matrices of all copies. */ mat = new Float32Array(16 * 16); /** How many there are. */ count = 0; private spare: number[] = []; private top = 0; /** What draws them, in the scene. */ readonly meshes: Object3D[] = []; private made: BufferGeometry[] = []
  /** Where its crown is, and those whose crowns are on their way out: how much is left of each. */ readonly crown: Crown | null; readonly out = new Map<number, Left>(); /** What draws these: with the full model, and as flat pictures. */ readonly aside: { meshes: InstancedMesh[]; at: InstancedBufferAttribute; fade: InstancedBufferAttribute; local: (Matrix4 | undefined)[] }[] = []; private flat = Infinity
  constructor(readonly g: Game, private root: Object3D, readonly name: string, readonly looks: Look[], o: { /** Its crown makes way for the camera. */ yields?: boolean; shadow?: boolean; /** Keeps rain and snow off what is below. */ roof?: boolean; /** From so many metres on it is not drawn. */ far?: number } = {}) {
    this.copies = new Copies(g.render.gpu); this.copies.far = o.far ?? Infinity; const rows: { key: string; piece: Piece; forms: Form[] }[] = []
    looks.forEach((l, k) => { const had = new Set<string>(), wait = l.pieces.flatMap((p) => p.ready ?? []), ready = wait.length ? () => wait.every((f) => f()) : undefined /* until all of it is there the model stays as it is nearer by, with all its parts */; l.pieces.flatMap(apart).forEach((p, i) => { const m = p.material as Material, key = `${i}|${m.uuid}`; had.add(key); let r = rows.find((x) => x.key === key); if (!r) rows.push(r = { key, piece: p, forms: k ? [{ geo: null, off: 0 }] : [] }); r.forms.push({ geo: this.bake(p), off: p.off ?? l.off, flat: l.flat, ready }) }); for (const r of rows) if (!had.has(r.key)) r.forms.push({ geo: null, off: l.off, ready }) })
    for (const r of rows) { const m = this.copies.show(r.piece.material as Material, r.forms); m.name = name; m.castShadow = o.shadow !== false && r.piece.shadow !== false; m.receiveShadow = m.userData.noCollide = true; m.userData.noRoof = !o.roof; root.add(m); this.meshes.push(m) }
    const ball = this.copies.ball; ball.makeEmpty(); for (const r of rows) for (const f of r.forms) if (f.geo && !f.flat) { if (!f.geo.boundingSphere) f.geo.computeBoundingSphere(); if (!f.geo.boundingBox) f.geo.computeBoundingBox(); ball.isEmpty() ? ball.copy(f.geo.boundingSphere!) : ball.union(f.geo.boundingSphere!); this.copies.box.union(f.geo.boundingBox!) } this.copies.box.expandByScalar(ball.radius * 0.06) // the wind moves it
    this.crown = o.yields ? crownOf(looks[0].pieces) : null; if (this.crown) { this.away(looks[0]); const l = looks.find((x) => x.flat); if (l) { this.flat = l.off; this.away(l) } }
  }
  /** A shape where its piece has it in the model. */
  private bake({ geo, local }: Piece) { if (!local || local.equals(_m.identity())) return geo; const c = new BufferGeometry(); c.name = geo.name; for (const [k, a] of Object.entries(geo.attributes)) c.setAttribute(k, k === 'position' || k === 'normal' || k === 'tangent' ? plain(a as BufferAttribute) : a); c.index = geo.index; if (local.determinant() < 0 && geo.index) { const x = geo.index.array.slice(); for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t } c.index = new BufferAttribute(x, 1) } c.applyMatrix4(local); this.made.push(c); return c }
  private away(l: Look) {
    const list = (k: number) => new InstancedBufferAttribute(new Float32Array(8 * k), k).setUsage(DynamicDrawUsage), at = list(16), fade = list(2), pieces = l.pieces.flatMap(apart)
    this.aside.push({ at, fade, local: pieces.map((p) => p.local), meshes: pieces.map((p) => { const m = new InstancedMesh(this.bake(p), fading(p.material as Material), 0); m.instanceMatrix = at; Object.assign(m, { rests: true, visible: false, perCopy: { aFade: fade } }); m.frustumCulled = m.matrixAutoUpdate = false; m.name = this.name; m.receiveShadow = true; m.userData.noCollide = m.userData.noRoof = true; this.root.add(m); this.meshes.push(m); return m }) })
  }
  add(m: Matrix4, tint?: [number, number, number]): number {
    const i = this.spare.pop() ?? this.top++; if (i * 16 === this.mat.length) { const b = new Float32Array(this.mat.length * 2); b.set(this.mat); this.mat = b; this.copies.reserve(b.length / 16) } this.count++; this.set(i, m); if (tint) this.copies.color(i, ...tint); return i
  }
  set(i: number, m: Matrix4) { m.toArray(this.mat, i * 16); this.copies.set(i, this.mat, i * 16); if (this.out.has(i)) this.draw() }
  remove(i: number) { this.copies.drop(i); this.copies.color(i, 1, 1, 1); this.spare.push(i); this.count--; if (this.out.delete(i)) this.draw() }
  private odd = false
  /** Crowns in the way go, others come back. */
  yield(v: Veil, dt: number) {
    const c = this.crown; if (!c || !this.count || dt > 0 && !v.cut && !this.out.size && (this.odd = !this.odd) /* where none is on its way every second look will do, but not right after a cut */) return; WAY.clear(); this.copies.around((x, y, z, r) => v.near(x, y, z, r), (i) => { const h = v.hides(this.mat, i * 16, c); if (h) WAY.set(i, h) }); let moved = false
    for (const i of WAY.keys()) if (!this.out.has(i)) { this.out.set(i, { k: 1, foot: 1 }); this.copies.hush(i, true); moved = true }
    for (const [i, left] of this.out) { if (v.step(left, WAY.get(i) ?? 0, dt)) moved = true; if (left.k >= 1 && left.foot >= 1) { this.out.delete(i); this.copies.hush(i, false); moved = true } } if (moved || this.out.size && this.aside.length > 1) this.draw()
  }
  /** Sends those whose crowns are on their way. */
  private draw() {
    const { mat } = this, eyes = this.g.render.eyes.list, near = this.flat / offAt(1); this.aside.forEach((a, k) => {
      let n = 0; for (const [i, left] of this.out) {
        const o = i * 16, size = Math.hypot(mat[o], mat[o + 1], mat[o + 2]); let far = Infinity; for (const { at, three, coarse } of eyes) far = Math.min(far, Math.hypot(mat[o + 12] - at.x, mat[o + 13] - at.y, mat[o + 14] - at.z) * Math.tan(three.fov * Math.PI / 360) * 1.732 * coarse); if (this.aside.length > 1 && +(far > near * size) !== k) continue
        if (n * 16 === a.at.array.length) for (const l of [a.at, a.fade]) { const b = new Float32Array(l.array.length * 2); b.set(l.array); l.array = b; (l as { count: number }).count = b.length / l.itemSize } a.at.array.set(mat.subarray(o, o + 16), n * 16); Veil.mark(left, this.crown!, mat[o + 13], Math.hypot(mat[o + 4], mat[o + 5], mat[o + 6]), a.fade.array, n * 2); n++
      } for (const m of a.meshes) { m.count = n; m.visible = n > 0 } a.at.needsUpdate = a.fade.needsUpdate = true
    })
  }
  end() { for (const m of this.meshes) { m.removeFromParent(); (m as InstancedMesh).dispose?.() } this.copies.end(); for (const x of this.made) x.dispose(); this.out.clear() }
}
/** For what stands draw in: neither it nor anything in it is ever put anywhere else, so nobody has to walk through hundreds of them in every picture to see that. */
export const still = (root: Object3D) => { root.matrixAutoUpdate = false; root.updateMatrixWorld = () => {} }
/** Of a piece with several materials one for each. */
function apart(p: Piece): Piece[] {
  if (!Array.isArray(p.material)) return [p]; const { geo, material } = p; return geo.groups.flatMap((q) => { const m = material[q.materialIndex ?? 0]; if (!m) return []; const c = new BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) c.setAttribute(k, a); const ix = geo.index, n = Math.min(q.count, (ix ? ix.count : geo.attributes.position.count) - q.start); c.setIndex(new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => ix ? ix.getX(q.start + i) : q.start + i), 1)); return [{ ...p, geo: c, material: m }] })
}
/** The same numbers as a list that can be turned and moved. */
const plain = (a: BufferAttribute) => new BufferAttribute(listOf(a), a.itemSize)
