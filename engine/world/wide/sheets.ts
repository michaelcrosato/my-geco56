// What the graphics card keeps of a land of kilometres: a stack of pictures, one layer for each piece that some eye needs. Close by these are fine pieces, far off coarse ones; a map (pieceCell() in terrain.ts) tells every
// shader which layer is the finest at a place. Before a finer piece takes over it looks exactly like the coarser one it lies on, and a piece that comes late fades in: so nothing ever pops, and there is no seam.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector3, Vector4, type Material } from 'three'
import type { Strewn } from '../../gpu/draw'
import type { Sheet } from '../../gpu/pictures'
import type { Shader } from '../../gpu/shader'
import type { Flags, Uniforms } from '../../gpu/wgsl'
import { face } from '../../render/pipeline'
import { slopes, type Box, type Wide } from '../wide'
import { BEAT, BLOCKS, CELLS, DOTS, LAYERS, PAD, ROUND, SIDE, SPAN, type Tile } from './tile'

/** Squares along a side of what is drawn in one go. */
const Q = 8, /** So many pieces get their colours in one recording. */ BRUSHES = 8
/** For each quality: how many layers there are, and how many sides of a piece away its double takes over. */
const SIZES: Record<string, [number, number]> = { low: [160, 1.3], medium: [224, 1.7], high: [256, 2], ultra: [256, 2.3] }
interface Layer { key: number; level: number; i: number; j: number; at: number; turn: number; born: number; /** Has it its colours, may it be seen, and is it still fading in? */ dyed: boolean; there: boolean; young: boolean; spans: Float32Array; lo: number; hi: number }

export class Sheets {
  readonly flags: Flags = { WIDE: 1 }; readonly uniforms: Uniforms; mesh?: Mesh; /** Seen from above: see Ground. */ colours!: Sheet
  private heights: Sheet; private normals: Sheet; private masks: Sheet; private readonly n: number; /** For each cell of the map: the layer of the finest piece there, its level, whether there is one, and since when. */ private map: Uint16Array; /** The same as the card has it. */ private codes: Float32Array<ArrayBuffer>; private first: number; private on = new Map<number, Layer>(); private free: number[]; private eyes = [0, 1, 2, 3].map(() => new Vector4(0, 1e5, 0, 1)); private many = 1; private reach: number
  private key = ''; private wanted: { level: number; i: number; j: number; far: number }[] = []; private brushes: Shader[] = []; private patches!: InstancedBufferAttribute; private which!: InstancedBufferAttribute; private geo!: InstancedBufferGeometry; private born = -100
  /** How many sides of a piece away the next coarser one has taken over, for one eye. */ get sides() { return SIZES[this.land.g.render.quality.name][1] }
  constructor(readonly land: Wide) {
    const { g, reach, top } = land, P = g.render.gpu.pictures, [much, sides] = SIZES[g.render.quality.name], n = this.n = 1 << top, side = CELLS + 1, more = (n / CELLS) ** 2, layers = this.first = Math.min(much, 256 - more); this.reach = sides
    this.heights = P.sheet('heights of the land', side, side, 'r32float', { layers: layers + more, hard: true }); this.normals = P.sheet('slopes of the land', side, side, 'rgba16float', { layers }); this.masks = P.sheet('masks of the land', side, side, 'rgba8unorm', { layers })
    this.map = new Uint16Array(n * n * 4); this.codes = new Float32Array(n * n); this.free = Array.from({ length: layers }, (_, i) => layers - 1 - i)
    this.uniforms = { tHeight: { value: this.heights }, tNormal: { value: this.normals }, tMask: { value: this.masks }, /** Half its side, cells of the map along it, how far off, in sides of a piece, the next coarser one has taken over, and the first layer of the map. */ uRoot: { value: new Vector4(reach, n, sides, layers) }, uEyes: { value: this.eyes }, uLod: { value: new Vector4(48, 36, 0, 0) }, uGridAt: { value: new Vector2() } }
    // After a loss of the card everything is sent once more, the coarse ones first as always.
    this.heights.again = () => { for (const l of this.on.values()) { l.turn = -1; l.dyed = false } this.chart(0, 0, n); this.send() }
  }
  /** Makes the stack for the colours. Call it when there is all that they are painted from: after a loss of the card everything is painted again in the order in which it was made. */
  above(): Sheet { const { render: { gpu } } = this.land.g, s = this.colours = gpu.pictures.sheet('land from above', DOTS, DOTS, 'rgba8unorm-srgb', { layers: this.first, mips: gpu.card.kind === 'webgpu' ? 3 : 1, aniso: 4 }); s.again = () => this.whole(); return s }
  /** Brings the brushes with which a piece gets its colours: each has values of its own. */
  dress(make: (uniforms: Uniforms) => Shader) { for (let i = 0; i < BRUSHES; i++) this.brushes.push(make({ uTile: { value: new Vector4() } })) }
  build(material: Material) {
    const p = new Float32Array((Q + 1) * (Q + 1) * 3), idx: number[] = [], most = 6144; for (let j = 0, k = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) { p[k++] = i; p[k++] = 0; p[k++] = j } for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
    const geo = this.geo = new InstancedBufferGeometry(), list = () => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); return a }; geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setIndex(idx); geo.setAttribute('iPatch', this.patches = list()); geo.setAttribute('iTile', this.which = list()); geo.instanceCount = 0; Object.assign(geo, { balls: new Float32Array(most * 4), rise: new Float32Array(most * 4) } satisfies Partial<Strewn>)
    const m = this.mesh = new Mesh(geo, material); m.name = 'terrain'; m.frustumCulled = m.matrixAutoUpdate = false; m.receiveShadow = true; m.userData.noCollide = m.userData.noRoof = true; m.renderOrder = 800 /* see Terrain.build() */; return m
  }
  get triangles() { return (this.geo?.instanceCount ?? 0) * Q * Q * 2 }

  // ---- which pieces ----
  /** Something has changed the land in a box. */
  worn([x0, z0, x1, z1]: Box) { const R = this.land.reach; for (const l of this.on.values()) { const s = CELLS << l.level, x = l.i * s - R, z = l.j * s - R; if (x0 <= x + s && x1 >= x && z0 <= z + s && z1 >= z) { l.turn = -1; this.missing = 1 } } }
  /** Those of some levels are out of date: they stay until there are new ones. */ old(level: number, below: number) { for (const l of this.on.values()) if (l.level >= level && l.level < below) { l.turn = -1; this.missing = 1 } }
  /** Do all that is seen of these levels have what they were made with last, colours too? */ fresh(level: number, below: number) { return this.wanted.every((w) => { const l = w.level >= level && w.level < below && this.on.get(this.land.key(w.level, w.i, w.j)); return !l || l.turn >= 0 && l.dyed }) }
  private peaks = new Map<number, number>()
  /** About how high the land rises within a piece that is not there yet. */
  private peak(level: number, i: number, j: number) { const k = this.land.key(level, i, j); let y = this.peaks.get(k); if (y === undefined) { const s = CELLS << level, R = this.land.reach; this.peaks.set(k, y = this.land.plan?.peak(i * s - R, j * s - R, s) ?? 600) } return y }
  /** How far a piece is from the nearest eye, in sides of its own. */
  private far(level: number, i: number, j: number) {
    const s = CELLS << level, R = this.land.reach, x = i * s - R, z = j * s - R, l = this.on.get(this.land.key(level, i, j)), hi = l?.hi ?? this.peak(level, i, j); let far = Infinity
    for (let q = 0; q < this.many; q++) { const e = this.eyes[q], dx = e.x < x ? x - e.x : e.x > x + s ? e.x - x - s : 0, dz = e.z < z ? z - e.z : e.z > z + s ? e.z - z - s : 0, dy = Math.max(0, e.y - hi); far = Math.min(far, Math.sqrt(dx * dx + dy * dy + dz * dz) * e.w) } return far / s
  }
  /** What the eyes need: coarse ones first, near ones before far ones. Beside each lies nothing that is more than one step coarser. */
  private choose() {
    const { land: { top }, reach } = this, all = this.wanted, rows: Map<number, { level: number; i: number; j: number; far: number }>[] = []; all.length = 0; let last = [{ level: top, i: 0, j: 0, far: 0 }]; for (let l = 0; l <= top; l++) rows.push(new Map())
    while (last.length) { const next: typeof last = []; for (const p of last) { rows[p.level].set(p.j * 1024 + p.i, p); if (p.level) for (let c = 0; c < 4; c++) { const i = p.i * 2 + (c & 1), j = p.j * 2 + (c >> 1), far = this.far(p.level - 1, i, j); if (far < reach) next.push({ level: p.level - 1, i, j, far }) } } last = next }
    for (let l = 0; l < top; l++) for (const p of rows[l].values()) for (const [i, j] of this.around(l, p.i, p.j)) if (!rows[l + 1].has(j * 1024 + i)) rows[l + 1].set(j * 1024 + i, { level: l + 1, i, j, far: this.far(l + 1, i, j) })
    for (let l = top; l >= 0; l--) all.push(...[...rows[l].values()].sort((a, b) => a.far - b.far)); if (all.length > this.first - 4) all.length = this.first - 4 // through a long lens one would want more than there is room for: the farthest fine ones are left out
  }
  /** The next coarser pieces below a piece and beside it. */
  private around(level: number, i: number, j: number): [number, number][] { const n = (this.n >> level) - 1, out: [number, number][] = []; for (let c = 0; c < 4; c++) { const a = Math.min(n, Math.max(0, i + (c & 1) * 2 - 1)) >> 1, b = Math.min(n, Math.max(0, j + (c >> 1) * 2 - 1)) >> 1; if (!out.some((q) => q[0] === a && q[1] === b)) out.push([a, b]) } return out }
  /** May it be seen? Only on and beside coarser ones that are there and have faded in. */
  private stands(l: Layer) { return this.born < 0 || l.level === this.land.top || this.around(l.level, l.i, l.j).every(([i, j]) => { const u = this.on.get(this.land.key(l.level + 1, i, j)); return u?.there && !u.young }) }
  /** Lays pieces on the card, for so many milliseconds. Gives how many are still missing. */
  private send(ms = Infinity): number {
    const { land, on, free } = this, until = performance.now() + ms; let left = 0
    for (const w of this.wanted) {
      const key = land.key(w.level, w.i, w.j); let l = on.get(key); if (l && l.turn >= 0) continue; if (ms < Infinity && !land.ask(w.level, w.i, w.j) || performance.now() >= until) { left++; continue } if (!l) {
        if (!free.length) this.drop(1); if (!free.length) this.drop(0, new Set(this.wanted.map((q) => land.key(q.level, q.i, q.j)))); const at = free.pop(); if (at === undefined) { left++; continue }
        on.set(key, l = { key, level: w.level, i: w.i, j: w.j, at, turn: -1, born: -100, dyed: false, there: false, young: false, spans: new Float32Array(BLOCKS * SPAN), lo: 0, hi: 0 }); if (this.born < 0) this.enter(l)
      } this.pour(l, land.piece(w.level, w.i, w.j))
    } return left
  }
  /** Lets go of pieces that no eye is near any more. slack: how much farther off than needed. keep: of all but these. */
  private drop(slack: number, keep?: Set<number>) { for (const l of [...this.on.values()].sort((a, b) => a.level - b.level)) if (l.level < this.land.top && (keep ? !keep.has(l.key) : this.far(l.level, l.i, l.j) > this.reach * slack)) { this.on.delete(l.key); this.free.push(l.at); if (l.there) this.leave(l); this.key = '' } }
  private pour(l: Layer, t: Tile) {
    const { queue } = this.land.g.render.gpu.device, side = CELLS + 1, from = PAD * SIDE + PAD, put = (s: Sheet, data: ArrayBufferView, each: number, own = false) => queue.writeTexture({ texture: s.tex, origin: [0, 0, l.at] }, data as ArrayBufferView<ArrayBuffer>, own ? { bytesPerRow: side * each } : { offset: from * each, bytesPerRow: SIDE * each }, [side, side])
    put(this.heights, t.h, 4); put(this.masks, t.mask, 4); put(this.normals, slopes(t, SLOPES), 8, true); t.spans(l.spans); const o = LAYERS[3] * SPAN; l.lo = l.spans[o]; l.hi = l.spans[o + 1]; l.turn = t.turn; l.dyed = false; this.key = ''
  }
  /** Writes into the map which layer is the finest at each place of a piece, or that its double is again. */
  private enter(l: Layer) { l.there = true; this.key = ''; this.mark(l, (o) => this.map[o + 1] >= l.level || !this.map[o + 2], l) }
  private leave(l: Layer) { let up: Layer | undefined; for (let k = 1; !up && l.level + k <= this.land.top; k++) { up = this.on.get(this.land.key(l.level + k, l.i >> k, l.j >> k)); if (!up?.there) up = undefined } if (up) this.mark(l, (o) => this.map[o] === l.at && this.map[o + 1] === l.level, up) }
  private mark(l: Layer, is: (o: number) => boolean, now: Layer) {
    const w = 1 << l.level, x = l.i * w, z = l.j * w, { n, map } = this; for (let j = z; j < z + w; j++) for (let i = x, o = (j * n + i) * 4; i < x + w; i++, o += 4) if (is(o)) { map[o] = now.at; map[o + 1] = now.level; map[o + 2] = 1; map[o + 3] = now.young ? Math.floor(now.born * BEAT) % ROUND + 1 : 0; this.codes[j * n + i] = now.at + now.level * 1024 + map[o + 3] * 65536 }
    this.chart(x, z, w)
  }
  /** Sends a square of the map: it lies in layers of 64 by 64 cells. */
  private chart(x: number, z: number, w: number) {
    const { n, codes, first } = this, { queue } = this.land.g.render.gpu.device; for (let b = Math.floor(z / CELLS); b * CELLS < z + w; b++) for (let a = Math.floor(x / CELLS); a * CELLS < x + w; a++) { const x0 = Math.max(x, a * CELLS), z0 = Math.max(z, b * CELLS), x1 = Math.min(x + w, (a + 1) * CELLS), z1 = Math.min(z + w, (b + 1) * CELLS); queue.writeTexture({ texture: this.heights.tex, origin: [x0 - a * CELLS, z0 - b * CELLS, first + b * n / CELLS + a] }, codes, { offset: (z0 * n + x0) * 4, bytesPerRow: n * 4 }, [x1 - x0, z1 - z0]) }
  }
  /** Gives pieces their colours, as many as there are brushes. True when all have them. */
  private dye(): boolean {
    const { render } = this.land.g, all = [...this.on.values()].filter((l) => !l.dyed).sort((a, b) => b.level - a.level); if (!all.length) return true; const { pipeline } = render; if (!pipeline.there(...this.brushes.map((x) => [x, face(this.colours)] as [Shader, ReturnType<typeof face>]))) return false
    pipeline.together(() => all.slice(0, BRUSHES).forEach((l, i) => { const s = CELLS << l.level; (this.brushes[i].uniforms.uTile.value as Vector4).set(l.i * s, l.j * s, l.level, l.at); pipeline.paint(this.brushes[i], this.colours, { side: l.at }) }))
    for (const l of all.slice(0, BRUSHES)) { render.gpu.pictures.halve(this.colours.tex, undefined, undefined, true, l.at); l.dyed = true } return all.length <= BRUSHES
  }
  /** Gives all of them their colours, as soon as the shader for that is there: nobody is shown the land before. */
  private whole() { this.land.g.render.soon(this.brushes.map((x) => [x, face(this.colours)]), () => { while (!this.dye()) { /* a handful in each recording */ } }) }
  /** Shows the pieces that have everything, and those that have been there for a while are not new any more. at once: nobody sees them come. */
  private show(once: boolean) {
    const now = this.land.g.time; for (const l of [...this.on.values()].sort((a, b) => b.level - a.level)) if (l.young && (now - l.born > 0.66 || now < l.born)) { l.young = false; this.mark(l, (o) => this.map[o] === l.at && this.map[o + 1] === l.level, l) } else if (!l.there && l.dyed && (once || this.stands(l))) { if (!once) { l.born = now; l.young = true } this.enter(l) }
  }
  /** How many pieces the eyes need, and how many of these are there. */ get done(): [number, number] { return [this.wanted.length, this.wanted.length - this.missing] }
  frame(eyes: Vector3[], fine: number, /** Milliseconds for what is missing. */ ms = BUDGET) {
    const { land, land: { g } } = this; if (!this.mesh || g.render.off) return; const { list } = g.render.eyes /* in the same order */, E = this.eyes; this.many = Math.max(1, Math.min(4, eyes.length)); this.reach = this.uniforms.uRoot.value.z = SIZES[g.render.quality.name][1] / Math.sqrt(this.many) ** 0.8; this.mesh.castShadow = g.render.quality.name !== 'low'; let key = `${fine},${this.reach}`
    for (let i = 0; i < 4; i++) { const e = eyes[Math.min(i, eyes.length - 1)], cam = list[Math.min(i, list.length - 1)]?.three; E[i].set(e.x, e.y, e.z, cam ? Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.57735 * 1.04) : 1); if (i < this.many) key += `,${Math.round(e.x / 3)},${Math.round(e.y / 3)},${Math.round(e.z / 3)},${E[i].w.toFixed(1)}` }
    const moved = key !== this.was, now = ms === Infinity; if (moved) { this.was = key; this.choose(); this.drop(1.2) } if (moved || this.missing) this.missing = this.send(ms)
    if (now || this.born < 0 && !this.missing) this.whole(); else if (this.born >= 0) this.dye(); if (this.born >= 0) this.show(now); if (!this.missing && this.born < 0) this.born = g.time
    if (!this.key && this.born >= 0) this.drop(1.2) /* now that it is known how high they are */; if (key + this.on.size !== this.key) { this.key = key + this.on.size; this.lay(fine) }
  }
  private was = ''; private missing = 0
  /** Patches that are cut into four, by size: the largest first. */ private cuts: Set<number>[] = []
  /** Lays out the squares as fine as asked, or as there is room for: through a long lens, or from a camera that looks down from afar, that may be less. */
  private lay(fine: number) { while (!this.tile(fine)) fine *= 0.85; this.uniforms.uLod.value.set(fine, fine / 2 + Q * Math.SQRT2 + 3, 0, 0) }
  /** Which squares are drawn, how coarse, and from which piece. False if there are too many. */
  private tile(fine: number): boolean {
    const { land: { reach: R, top }, on, geo, many, eyes, cuts } = this, a = this.patches.array as Float32Array, w = this.which.array as Float32Array, { balls: B, rise } = geo as Strewn, most = a.length / 4, whole = (CELLS << top) / 4, sizes = Math.log2(whole / Q); let n = 0
    const near = (x: number, z: number, side: number, hi: number, r: number) => { for (let q = 0; q < many; q++) { const e = eyes[q], ex = e.x + R, ez = e.z + R, dx = ex < x ? x - ex : ex > x + side ? ex - x - side : 0, dz = ez < z ? z - ez : ez > z + side ? ez - z - side : 0, dy = Math.max(0, e.y - hi); if ((dx * dx + dy * dy + dz * dz) * e.w * e.w < (r + 3) * (r + 3)) return true } return false }
    /** The finest piece that has all of a patch, below one that has it as well. */
    const finest = (x: number, z: number, side: number, l: Layer) => { for (let k = l.level - 1; k >= 0 && CELLS << k >= side; k--) { const q = on.get(this.land.key(k, Math.floor(x / (CELLS << k)), Math.floor(z / (CELLS << k)))); if (!q?.there) break; l = q } return l }
    /** Where the numbers of a patch stand among the spans of its piece. */
    const block = (x: number, z: number, s: number, l: Layer) => { const size = CELLS << l.level, m = Math.min(3, Math.max(0, Math.log2(s) - l.level)), b = 8 >> m, wide = size / b; return (LAYERS[m] + Math.min(b - 1, Math.floor((z - l.j * size) / wide)) * b + Math.min(b - 1, Math.floor((x - l.i * size) / wide))) * SPAN }
    const cut = (t: number, i: number, j: number, up: Layer) => { const side = whole / (1 << t), s = side / Q, x = i * side, z = j * side; if (s <= 1) return; const l = finest(x, z, side, up); if (side > CELLS << l.level || near(x, z, side, l.spans[block(x, z, s, l) + 1], fine * s / 2)) { cuts[t].add(j * 8192 + i); for (let c = 0; c < 4; c++) cut(t + 1, i * 2 + (c & 1), j * 2 + (c >> 1), l) } }
    const put = (t: number, i: number, j: number, was: Layer) => {
      const side = whole / (1 << t), s = side / Q, x = i * side, z = j * side, l = finest(x, z, side, was); if (cuts[t]?.has(j * 8192 + i)) { for (let c = 0; c < 4; c++) put(t + 1, i * 2 + (c & 1), j * 2 + (c >> 1), l); return }
      if (n++ >= most) return; const o = block(x, z, s, l), S = l.spans, up = l.level < top ? on.get(this.land.key(l.level + 1, l.i >> 1, l.j >> 1)) : undefined, two = l.level + 1 < top ? on.get(this.land.key(l.level + 2, l.i >> 2, l.j >> 2)) : undefined
      let lo = S[o], hi = S[o + 1]; if (up) { lo = Math.min(lo, up.lo > lo ? lo : lo - (hi - lo) * 0.5 - s); hi += (hi - lo) * 0.25 + s } const k = (n - 1) * 4; B![k] = x + side / 2 - R; B![k + 1] = (lo + hi) / 2; B![k + 2] = z + side / 2 - R; B![k + 3] = Math.hypot(side, side, hi - lo) / 2; for (let c = 0; c < 4; c++) rise![k + c] = S[o + 2 + c]
      a[k] = x; a[k + 1] = z; a[k + 2] = s; a[k + 3] = l.level; w[k] = l.at; w[k + 1] = up ? up.at : -1; w[k + 2] = l.born; w[k + 3] = two ? two.at : -1
    }
    const root = on.get(this.land.key(top, 0, 0)); if (root) {
      for (let t = 0; t < sizes; t++) if (cuts[t]) cuts[t].clear(); else cuts.push(new Set()); for (let c = 0; c < 16; c++) cut(0, c & 3, c >> 2, root)
      // A mountain may need fine patches where the valley beside it, far below, needs none: but no patch may lie beside one that is more than twice as large, or gaps open between them.
      for (let t = sizes - 1; t > 0; t--) { const last = (4 << t) - 1, up = cuts[t - 1]; for (const k of cuts[t]) { const i = k % 8192, j = (k - i) / 8192; up.add((j >> 1) * 8192 + (i >> 1)); if (i > 0) up.add((j >> 1) * 8192 + ((i - 1) >> 1)); if (i < last) up.add((j >> 1) * 8192 + ((i + 1) >> 1)); if (j > 0) up.add(((j - 1) >> 1) * 8192 + (i >> 1)); if (j < last) up.add(((j + 1) >> 1) * 8192 + (i >> 1)) } }
      for (let c = 0; c < 16; c++) put(0, c & 3, c >> 2, root)
    }
    if (n > most) return false; geo.instanceCount = n; for (const l of [this.patches, this.which]) { l.clearUpdateRanges(); l.addUpdateRange(0, n * 4); l.needsUpdate = true } return true
  }
  dispose() { this.geo?.dispose(); for (const s of [this.heights, this.normals, this.masks, this.colours]) s.dispose(); for (const x of this.brushes) x.dispose() }
}
/** Milliseconds a picture may spend on new pieces. */ export const BUDGET = 2
const SLOPES = new Uint16Array((CELLS + 1) ** 2 * 4)
