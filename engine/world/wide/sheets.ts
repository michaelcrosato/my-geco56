// What the graphics card keeps of a land of kilometres: a stack of pictures, one layer for each piece that some eye needs. Close by these are fine pieces, far off coarse ones; a map (tWhere) tells every
// shader which layer is the finest at a place. Before a finer piece takes over it looks exactly like the coarser one it lies on, and a piece that comes late fades in: so nothing ever pops, and there is no seam.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector3, Vector4, type Material } from 'three'
import type { Strewn } from '../../gpu/draw'
import type { Sheet } from '../../gpu/pictures'
import type { Shader } from '../../gpu/shader'
import type { Flags, Uniforms } from '../../gpu/wgsl'
import { face } from '../../render/pipeline'
import { slopes, type Box, type Wide } from '../wide'
import { BLOCKS, CELLS, DOTS, LAYERS, PAD, SIDE, SPAN, type Tile } from './tile'

/** Squares along a side of what is drawn in one go. */
const Q = 8, /** So many pieces get their colours in one recording. */ BRUSHES = 8
/** For each quality: how many layers there are, and how many sides of a piece away its double takes over. */
const SIZES: Record<string, [number, number]> = { low: [160, 1.3], medium: [224, 1.7], high: [256, 2], ultra: [256, 2.3] }
interface Layer { key: number; level: number; i: number; j: number; at: number; turn: number; born: number; /** Has it its colours, and may it be seen? */ dyed: boolean; there: boolean; spans: Float32Array; lo: number; hi: number }

export class Sheets {
  readonly flags: Flags = { WIDE: 1 }; readonly uniforms: Uniforms; mesh?: Mesh; /** Seen from above: see Ground. */ readonly colours: Sheet
  private heights: Sheet; private normals: Sheet; private masks: Sheet; private where: Sheet; private readonly n: number; private map: Uint8Array<ArrayBuffer>; private on = new Map<number, Layer>(); private free: number[]; private eyes = [0, 1, 2, 3].map(() => new Vector4(0, 1e5, 0, 1)); private many = 1; private reach: number
  private key = ''; private wanted: { level: number; i: number; j: number; far: number }[] = []; private brushes: Shader[] = []; private patches!: InstancedBufferAttribute; private which!: InstancedBufferAttribute; private geo!: InstancedBufferGeometry; private born = -100
  /** How many sides of a piece away the next coarser one has taken over. */ get sides() { return this.reach }
  constructor(readonly land: Wide) {
    const { g, reach, top } = land, P = g.render.gpu.pictures, [layers, sides] = SIZES[g.render.quality.name], n = this.n = 1 << top, side = CELLS + 1; this.reach = sides
    this.heights = P.sheet('heights of the land', side, side, 'r32float', { layers, hard: true }); this.normals = P.sheet('slopes of the land', side, side, 'rgba16float', { layers }); this.masks = P.sheet('masks of the land', side, side, 'rgba8unorm', { layers })
    this.colours = P.sheet('land from above', DOTS, DOTS, 'rgba8unorm-srgb', { layers, mips: g.render.gpu.card.kind === 'webgpu' ? 3 : 1, aniso: 4 }); this.where = P.sheet('pieces of the land', n, n, 'rgba8uint', { hard: true }); this.map = new Uint8Array(n * n * 4); this.free = Array.from({ length: layers }, (_, i) => layers - 1 - i)
    this.uniforms = { tHeight: { value: this.heights }, tNormal: { value: this.normals }, tMask: { value: this.masks }, tWhere: { value: this.where }, /** Half its side, pieces along it, and how far off, in sides of a piece, the next coarser one has taken over. */ uRoot: { value: new Vector4(reach, n, sides, 0) }, uEyes: { value: this.eyes }, uLod: { value: new Vector4(48, 36, 0, 0) }, uGridAt: { value: new Vector2() } }
    // After a loss of the card everything is sent once more, the coarse ones first as always.
    this.where.again = () => { for (const l of this.on.values()) { l.turn = -1; l.dyed = false } this.send(); this.whole() }
  }
  /** Brings the brushes with which a piece gets its colours: each has values of its own. */
  dress(make: (uniforms: Uniforms) => Shader) { for (let i = 0; i < BRUSHES; i++) this.brushes.push(make({ uTile: { value: new Vector4() } })) }
  build(material: Material) {
    const p = new Float32Array((Q + 1) * (Q + 1) * 3), idx: number[] = [], most = 6144; for (let j = 0, k = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) { p[k++] = i; p[k++] = 0; p[k++] = j } for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
    const geo = this.geo = new InstancedBufferGeometry(), list = () => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); return a }; geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setIndex(idx); geo.setAttribute('iPatch', this.patches = list()); geo.setAttribute('iTile', this.which = list()); geo.instanceCount = 0; Object.assign(geo, { balls: new Float32Array(most * 4), rise: new Float32Array(most * 4) } satisfies Partial<Strewn>)
    const m = this.mesh = new Mesh(geo, material); m.name = 'terrain'; m.frustumCulled = m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = this.land.g.render.quality.name !== 'low'; m.userData.noCollide = m.userData.noRoof = true; m.renderOrder = 800 /* see Terrain.build() */; return m
  }
  get triangles() { return (this.geo?.instanceCount ?? 0) * Q * Q * 2 }

  // ---- which pieces ----
  /** Something has changed the land in a box. */
  worn([x0, z0, x1, z1]: Box) { const R = this.land.reach; for (const l of this.on.values()) { const s = CELLS << l.level, x = l.i * s - R, z = l.j * s - R; if (x0 <= x + s && x1 >= x && z0 <= z + s && z1 >= z) { l.turn = -1; this.missing = 1 } } }
  /** How far a piece is from the nearest eye, in sides of its own. */
  private far(level: number, i: number, j: number) {
    const s = CELLS << level, R = this.land.reach, x = i * s - R, z = j * s - R, l = this.on.get(this.land.key(level, i, j)), hi = l?.hi ?? 600; let far = Infinity
    for (let q = 0; q < this.many; q++) { const e = this.eyes[q], dx = e.x < x ? x - e.x : e.x > x + s ? e.x - x - s : 0, dz = e.z < z ? z - e.z : e.z > z + s ? e.z - z - s : 0, dy = Math.max(0, e.y - hi); far = Math.min(far, Math.sqrt(dx * dx + dy * dy + dz * dz) * e.w) } return far / s
  }
  /** What the eyes need: coarse ones first, near ones before far ones. */
  private choose() {
    const { land: { top }, reach } = this, all = this.wanted; all.length = 0; let last = [{ level: top, i: 0, j: 0, far: 0 }]
    while (last.length) { all.push(...last); const next: typeof last = []; for (const p of last) if (p.level) for (let c = 0; c < 4; c++) { const i = p.i * 2 + (c & 1), j = p.j * 2 + (c >> 1), far = this.far(p.level - 1, i, j); if (far < reach) next.push({ level: p.level - 1, i, j, far }) } last = next.sort((a, b) => a.far - b.far) }
  }
  /** Lays pieces on the card, for so many milliseconds. Gives how many are still missing. */
  private send(ms = Infinity): number {
    const { land, on, free } = this, until = performance.now() + ms; let left = 0
    for (const w of this.wanted) {
      const key = land.key(w.level, w.i, w.j); let l = on.get(key); if (l && l.turn >= 0) continue; if (ms < Infinity && !land.ask(w.level, w.i, w.j) || performance.now() >= until) { left++; continue } if (!l) {
        if (!free.length) this.drop(1); const at = free.pop(); if (at === undefined) { left++; continue }
        on.set(key, l = { key, level: w.level, i: w.i, j: w.j, at, turn: -1, born: -100, dyed: false, there: false, spans: new Float32Array(BLOCKS * SPAN), lo: 0, hi: 0 }); if (this.born < 0) this.enter(l)
      } this.pour(l, land.piece(w.level, w.i, w.j))
    } return left
  }
  /** Lets go of pieces that no eye is near any more. slack: how much farther off than needed. */
  private drop(slack: number) { for (const l of [...this.on.values()].sort((a, b) => a.level - b.level)) if (l.level < this.land.top && this.far(l.level, l.i, l.j) > this.reach * slack) { this.on.delete(l.key); this.free.push(l.at); if (l.there) this.leave(l); this.key = '' } }
  private pour(l: Layer, t: Tile) {
    const { queue } = this.land.g.render.gpu.device, side = CELLS + 1, from = PAD * SIDE + PAD, put = (s: Sheet, data: ArrayBufferView, each: number, own = false) => queue.writeTexture({ texture: s.tex, origin: [0, 0, l.at] }, data as ArrayBufferView<ArrayBuffer>, own ? { bytesPerRow: side * each } : { offset: from * each, bytesPerRow: SIDE * each }, [side, side])
    put(this.heights, t.h, 4); put(this.masks, t.mask, 4); put(this.normals, slopes(t, SLOPES), 8, true); t.spans(l.spans); const o = LAYERS[3] * SPAN; l.lo = l.spans[o]; l.hi = l.spans[o + 1]; l.turn = t.turn; l.dyed = false; this.key = ''
  }
  /** Writes into the map which layer is the finest at each place of a piece, or that its double is again. */
  private enter(l: Layer) { l.there = true; this.key = ''; this.mark(l, (o) => this.map[o + 1] >= l.level || !this.map[o + 2], l) }
  private leave(l: Layer) { let up: Layer | undefined; for (let k = 1; !up && l.level + k <= this.land.top; k++) { up = this.on.get(this.land.key(l.level + k, l.i >> k, l.j >> k)); if (!up?.there) up = undefined } if (up) this.mark(l, (o) => this.map[o] === l.at && this.map[o + 1] === l.level, up) }
  private mark(l: Layer, is: (o: number) => boolean, now: Layer) {
    const w = 1 << l.level, x = l.i * w, z = l.j * w, { n, map } = this; for (let j = z; j < z + w; j++) for (let i = x, o = (j * n + i) * 4; i < x + w; i++, o += 4) if (is(o)) { map[o] = now.at; map[o + 1] = now.level; map[o + 2] = 1 }
    this.land.g.render.gpu.device.queue.writeTexture({ texture: this.where.tex, origin: [x, z] }, map, { offset: (z * n + x) * 4, bytesPerRow: n * 4 }, [w, w])
  }
  /** Gives pieces their colours, as many as there are brushes. True when all have them. */
  private dye(): boolean {
    const { render } = this.land.g, all = [...this.on.values()].filter((l) => !l.dyed).sort((a, b) => b.level - a.level); if (!all.length) return true; const { pipeline } = render; if (!pipeline.there(...this.brushes.map((x) => [x, face(this.colours)] as [Shader, ReturnType<typeof face>]))) return false
    pipeline.together(() => all.slice(0, BRUSHES).forEach((l, i) => { const s = CELLS << l.level; (this.brushes[i].uniforms.uTile.value as Vector4).set(l.i * s, l.j * s, l.level, l.at); pipeline.paint(this.brushes[i], this.colours, { side: l.at }) }))
    for (const l of all.slice(0, BRUSHES)) { render.gpu.pictures.halve(this.colours.tex, undefined, undefined, true, l.at); l.dyed = true; if (!l.there) { l.born = this.land.g.time; this.enter(l) } } return all.length <= BRUSHES
  }
  /** Gives all of them their colours, as soon as the shader for that is there: nobody is shown the land before. */
  private whole() { this.land.g.render.soon(this.brushes.map((x) => [x, face(this.colours)]), () => { while (!this.dye()) { /* a handful in each recording */ } }) }
  /** What everybody sees from now on. */
  /** How many pieces the eyes need, and how many of these are there. */ get done(): [number, number] { return [this.wanted.length, this.wanted.length - this.missing] }
  frame(eyes: Vector3[], fine: number, /** Milliseconds for what is missing. */ ms = BUDGET) {
    const { land, land: { g } } = this; if (!this.mesh || g.render.off) return; const { rigs } = g.render, E = this.eyes; this.many = Math.max(1, Math.min(4, eyes.length)); this.reach = this.uniforms.uRoot.value.z = SIZES[g.render.quality.name][1] / Math.sqrt(this.many) ** 0.8; let key = `${fine}`
    for (let i = 0; i < 4; i++) { const e = eyes[Math.min(i, eyes.length - 1)], cam = rigs[Math.min(i, rigs.length - 1)]?.three; E[i].set(e.x, e.y, e.z, cam ? Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.57735 * 1.04) : 1); if (i < this.many) key += `,${Math.round(e.x / 3)},${Math.round(e.y / 3)},${Math.round(e.z / 3)},${E[i].w.toFixed(1)}` }
    this.uniforms.uLod.value.set(fine, fine / 2 + Q * Math.SQRT2 + 3, 0, 0); const moved = key !== this.was, now = ms === Infinity; if (moved) { this.was = key; this.choose(); this.drop(1.2) } if (moved || this.missing) this.missing = this.send(ms)
    if (now || this.born < 0 && !this.missing) this.whole(); else if (this.born >= 0) this.dye(); if (!this.missing && this.born < 0) this.born = g.time
    if (key + this.on.size !== this.key) { this.key = key + this.on.size; this.lay(fine) }
  }
  private was = ''; private missing = 0
  /** Which squares are drawn, how coarse, and from which piece. */
  private lay(fine: number) {
    const { land: { reach: R, top }, on, geo, many, eyes } = this, a = this.patches.array as Float32Array, w = this.which.array as Float32Array, { balls: B, rise } = geo as Strewn, most = a.length / 4; let n = 0
    const near = (x: number, z: number, s: number, hi: number, r: number) => { const side = Q * s; for (let q = 0; q < many; q++) { const e = eyes[q], ex = e.x + R, ez = e.z + R, dx = ex < x ? x - ex : ex > x + side ? ex - x - side : 0, dz = ez < z ? z - ez : ez > z + side ? ez - z - side : 0, dy = Math.max(0, e.y - hi); if ((dx * dx + dy * dy + dz * dz) * e.w * e.w < (r + 3) * (r + 3)) return true } return false }
    const pick = (x: number, z: number, s: number, l: Layer) => {
      const side = Q * s, size = CELLS << l.level, m = Math.min(3, Math.max(0, Math.log2(s) - l.level)), b = 8 >> m, wide = size / b, o = (LAYERS[m] + Math.min(b - 1, Math.floor((z - l.j * size) / wide)) * b + Math.min(b - 1, Math.floor((x - l.i * size) / wide))) * SPAN, S = l.spans, up = l.level < top ? on.get(this.land.key(l.level + 1, l.i >> 1, l.j >> 1)) : undefined
      if (s > 1 && (near(x, z, s, S[o + 1], fine * s / 2) || side > size)) { const h = side / 2; for (let c = 0; c < 4; c++) { const X = x + (c & 1) * h, Z = z + (c >> 1) * h; let f = l; for (let k = l.level - 1; k >= 0 && CELLS << k >= h; k--) { const q = on.get(this.land.key(k, Math.floor(X / (CELLS << k)), Math.floor(Z / (CELLS << k)))); if (!q?.there) break; f = q } pick(X, Z, s / 2, f) } return }
      if (n === most) return; let lo = S[o], hi = S[o + 1]; if (up) { lo = Math.min(lo, up.lo > lo ? lo : lo - (hi - lo) * 0.5 - s); hi += (hi - lo) * 0.25 + s } const k = n * 4; B![k] = x + side / 2 - R; B![k + 1] = (lo + hi) / 2; B![k + 2] = z + side / 2 - R; B![k + 3] = Math.hypot(side, side, hi - lo) / 2; for (let c = 0; c < 4; c++) rise![k + c] = S[o + 2 + c]
      a[k] = x; a[k + 1] = z; a[k + 2] = s; a[k + 3] = l.level; w[k] = l.at; w[k + 1] = up ? up.at : -1; w[k + 2] = l.born; w[k + 3] = 0; n++
    }
    const root = on.get(this.land.key(top, 0, 0)); if (root) { const s = (CELLS << top) / Q / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) pick(i * s * Q, j * s * Q, s, root) }
    geo.instanceCount = n; for (const l of [this.patches, this.which]) { l.clearUpdateRanges(); l.addUpdateRange(0, n * 4); l.needsUpdate = true }
  }
  dispose() { this.geo?.dispose(); for (const s of [this.heights, this.normals, this.masks, this.colours, this.where]) s.dispose(); for (const x of this.brushes) x.dispose() }
}
/** Milliseconds a picture may spend on new pieces. */ export const BUDGET = 2
const SLOPES = new Uint16Array((CELLS + 1) ** 2 * 4)
