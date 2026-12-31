// Grass and flowers. The graphics card grows every plant: it reads the ground's height, colour and grass mask, so a
// meadow costs a few draw calls and no work per blade in the game. With WebGPU it does so once a picture for each plant (sow), keeps
// those that are in sight and gives each the shape that suits its distance; what is drawn only bends their corners. WebGL2
// has nothing of the kind: there every corner grows its plant anew.
import { BufferAttribute, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshLambertMaterial, Object3D, UnsignedIntType, Vector3, Vector4 } from 'three'
import type { Game } from '../game'
import { Rng } from '../core/math'
import type { DrawnBy } from '../gpu/draw'
import { EYES, type Eye, type Eyes } from '../render/eyes'
import { hook } from '../gpu/shader'
import { part, type Flags } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import { trail } from './trail'
import { FIRST, ROW } from './veil/looks'

export type GrassKind = 'grass' | 'wheat' | 'reed' | 'flower' | 'daisy' | 'tulip' | 'lavender' | 'bell' | 'clover' | 'sprout'
/** Petals, ears and heads when nobody asks for a colour. */
const PETALS: Partial<Record<GrassKind, string[]>> = { wheat: ['#e8b64a', '#f4cf74', '#d99a34', '#ffe09a'], flower: ['#ff4d4d', '#ffb03a', '#ff6f9c', '#8a5cf0'], tulip: ['#ff3d4f', '#ffc21f', '#ff7ab8', '#ffffff'], lavender: ['#8a5cf0', '#a77bff', '#6f7bff', '#c07af0'], bell: ['#5f78ff', '#8a68ff', '#7d9bff', '#a98cff'], clover: ['#ffffff', '#ffd6ea', '#ffffff', '#f7b8d8'], reed: ['#7a5230', '#8c6238', '#6b4526', '#96703f'], sprout: ['#b8e070', '#d8f08a', '#a4d45c', '#e6f7a0'] }
export interface GrassLayer {
  kind: GrassKind
  /** Metres tall. */ tall?: number
  /** Plants per square metre where it is densest. */ density?: number
  /** Width of a blade in metres. */ width?: number
  /** Colours of heads, tips or petals; each plant takes one. */ colors?: string[]
  /** Colour of the tips of grass, mixed into the ground's own colour. */ tip?: string; tipMix?: number
  /** 0 grows evenly, 1 only in patches. */ patchy?: number; /** Moves the patches, so different flowers do not share them. */ patch?: number
  /** How easily it bends. */ soft?: number
  /** Grows only near water, only where a region turns green, or anywhere the mask allows. */ where?: 'meadow' | 'shore' | 'region'
  /** Shines in the dark. */ glow?: number
  /** Share of the ground that grass covers where it is densest; there it reaches full height. */ cover?: number
  /** Metres that it is high where little of it is to grow: mown there, short and as thick as anywhere, instead of a few tufts. */ mown?: number
}
const CELL = 6
/** One plant as triangles: up is 0..1, x and z are in widths. Colour 0 is the ground's own green, 1 the plant's own colour. */
interface Piece { v: number[][]; i: number[] }
const blade = (seg: number): Piece => { const v: number[][] = [], i: number[] = []; for (let s = 0; s < seg; s++) { const t = s / seg, w = 1 - t * t * 0.75; v.push([-w, t, 0, 0], [w, t, 0, 0]); if (s) { const a = (s - 1) * 2; i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } } v.push([0, 1, 0, 0]); const a = (seg - 1) * 2; i.push(a, a + 1, a + 2); return { v, i } }
const join = (...p: Piece[]): Piece => { const o: Piece = { v: [], i: [] }; for (const q of p) { const b = o.v.length; o.v.push(...q.v); o.i.push(...q.i.map((x) => x + b)) } return o }
/** An open flower at the top of the stem: a shallow bowl whose petals and heart the shader paints, so it is a real flower at any distance. */
const head = (seg: number, cup: number, size = 1): Piece => { const v: number[][] = [[0, 1 - cup, 0, 4]], i: number[] = [], out = HEAD * size * 1.03 / Math.cos(Math.PI / seg); for (let k = 0; k < seg; k++) { const a = k / seg * 6.283; v.push([Math.cos(a) * out, 1, Math.sin(a) * out, 4]); i.push(0, 1 + k, 1 + (k + 1) % seg) } return { v, i } }
/** A flower seen from the side, from a height on the stem to a little over its top: a card that faces the eye, painted by the shader. */
const card = (from: number, w: number): Piece => ({ v: [[-w, from, 0, 5], [w, from, 0, 5], [-w, 1.06, 0, 5], [w, 1.06, 0, 5]], i: [0, 1, 2, 2, 1, 3] })
const ear = (rings: number, r: number, from: number, sides = 3): Piece => { const v: number[][] = [], i: number[] = []; for (let k = 0; k <= rings; k++) { const t = k / rings, w = r * Math.sin(Math.PI * (0.12 + t * 0.86)); for (let s = 0; s < sides; s++) { const a = s / sides * 6.283 + k * 0.6; v.push([Math.cos(a) * w, from + (1 - from) * t, Math.sin(a) * w, 1]) } } for (let k = 0; k < rings; k++) for (let s = 0; s < sides; s++) { const a = k * sides + s, b = k * sides + (s + 1) % sides; i.push(a, b, a + sides, a + sides, b, b + sides) } return { v, i } }
/** own above a half gives a stalk or leaf the colour of the head, as on ripe corn. */
const stem = (top = 1, own = 0, w = 0.35): Piece => ({ v: [[-w, 0, 0, own], [w, 0, 0, own], [0, top, 0, own]], i: [0, 1, 2] })
const leafAt = (a: number, y: number, l: number, w: number, own = 0): Piece => { const c = Math.cos(a), s = Math.sin(a); return { v: [[0, y, 0, own], [c * l * 0.5 - s * w, y + 0.12, s * l * 0.5 + c * w, own], [c * l * 0.5 + s * w, y + 0.12, s * l * 0.5 - c * w, own], [c * l, y + 0.1, s * l, own]], i: [0, 1, 2, 2, 1, 3] } }
/** Radius of an open flower in widths, and how flowers are painted. Open ones: petals, how many more some have, how deep the gaps between them are, how blunt they end. The others: which picture, and half the width and the foot of its card. */
const HEAD = 4.5, BLOOM: Partial<Record<GrassKind, [number, number, number, number]>> = { flower: [5, 2, 0.5, 0.55], daisy: [11, 4, 0.4, 0.32], clover: [17, 5, 0.86, 1], tulip: [-1, 3.4, 0.7, 0], bell: [-2, 4.6, 0.36, 0], lavender: [-3, 2.1, 0.34, 0], wheat: [-4, 1.5, 0.62, 0] }
const HEADS: GrassKind[] = ['flower', 'tulip', 'bell', 'lavender', 'wheat'], side = (k: GrassKind) => card(BLOOM[k]![2], BLOOM[k]![1])
/** One plant of each kind. fine: where only plants in sight cost anything, blades have more joints. */
const PLANTS: Record<GrassKind, (lod: number, fine: boolean) => Piece> = {
  grass: (l, fine) => blade((fine ? [6, 3, 1, 1] : [4, 2, 1, 1])[l]), sprout: (l) => join(blade(l ? 1 : 2), leafAt(0.4, 0.25, 3, 0.8), leafAt(2.6, 0.35, 3, 0.8), leafAt(4.6, 0.3, 3, 0.8)),
  wheat: (l) => join(stem(0.8, 0.6, l ? 0.5 : 0.34), side('wheat'), ...(l ? [] : [leafAt(1, 0.3, 6, 0.6, 0.6), leafAt(3.6, 0.16, 6, 0.6, 0.6)])),
  reed: (l) => l > 1 ? join(blade(1), stem(1)) : join(stem(0.8), ear(2, 1.5, 0.72, 4), blade(3)),
  flower: (l) => l > 1 ? head(4, 0) : l ? join(stem(), head(5, 0.04)) : join(stem(), head(7, 0.05), leafAt(0.7, 0.3, 4, 0.9)), daisy: (l) => l > 1 ? head(4, 0) : l ? join(stem(), head(5, 0)) : join(stem(), head(8, 0.015), leafAt(2.2, 0.12, 4, 0.8)),
  tulip: (l) => l > 1 ? side('tulip') : join(stem(0.76), side('tulip'), leafAt(1, 0.05, 6, 1.3), ...(l ? [] : [leafAt(4, 0.08, 5, 1.2)])), lavender: (l) => l > 1 ? side('lavender') : join(stem(0.5), side('lavender'), ...(l ? [] : [leafAt(2, 0.06, 5, 0.5), leafAt(4.4, 0.1, 5, 0.5)])),
  bell: (l) => l > 1 ? side('bell') : join(stem(0.5), side('bell'), ...(l ? [] : [leafAt(1.2, 0.1, 6, 0.9), leafAt(3.9, 0.06, 6, 0.8)])), clover: (l) => l > 1 ? join(leafAt(0, 0.6, 5, 1.8), leafAt(2.6, 0.6, 5, 1.8)) : join(leafAt(0, 0.6, 5, 1.8), leafAt(2.1, 0.6, 5, 1.8), leafAt(4.2, 0.6, 5, 1.8), stem(), head(5, -0.05, 0.62)),
}

export interface GroundSource { uniforms: Record<string, { value: any }>; /** Switches of the shaders that read it. */ flags?: Flags; height(x: number, z: number): number; /** Half the size of the area it covers, and its middle. */ half: number; x?: number; z?: number }
/** Between which distances plants have which shape. */
interface Kind { from: number; to: number; lod: number }
/** What draws them. cells: the squares it covers, where the corners grow the plants. */
interface Ring extends Kind { mesh: Mesh; cells?: InstancedBufferAttribute; n: number }
/** What the card needs to grow the plants by itself: which seeds of which squares to look at, 64 at a time, and how much there is to draw of each shape. */
interface Beds { sow: Work; /** Another one, for what lies on the land now: it takes over when its shader is there. */ next?: Work; make(): Work; jobs: Float32Array<ArrayBuffer>; jobsOn: GPUBuffer; args: Uint32Array<ArrayBuffer>; argsOn: GPUBuffer; buffers: GPUBuffer[] }
const WORDS = 10

/** One kind of plant all over the ground. */
export class GrassField {
  readonly root = new Object3D()
  private rings: Ring[] = []; private beds?: Beds; /** Do regions lie on the land, or prints? Then it has to be asked for each plant. */ private veiled = false; private trod = false; readonly material: MeshLambertMaterial
  readonly uniforms: Record<string, { value: any }>
  readonly far: number; /** Seeds per square. */ private per: number; private turns: number[]; private thin: number[]; private kinds: Kind[]; /** Screens there is room for. */ private views = 0
  /** @internal Counts the pictures: what was found of a ground holds for one of them. */ static turn = 0; private readonly meadow: Meadow
  constructor(readonly g: Game, readonly source: GroundSource, readonly o: GrassLayer) {
    const q = g.render.quality, k = Math.min(1.4, q.grass), tiny = o.kind === 'grass' || o.kind === 'wheat', tall = o.tall ?? 0.42, native = g.render.gpu.card.kind === 'webgpu'
    const far = this.far = (tiny ? 62 + 40 * Math.min(1, k) : 34 + 26 * k) * (tall > 0.7 ? 1.25 : 1) * (q.name === 'low' ? 0.62 : 1), density = (o.density ?? (tiny ? 62 : 1.5)) * (tiny ? 0.24 + 0.76 * k : 0.4 + 0.6 * k)
    // Where the card picks plant by plant there is time for a thicker, finer sward right before the eye. From a few metres on it is as thick as anywhere.
    const thick = native && o.kind === 'grass' ? 1.7 : 1, per = this.per = Math.max(3, Math.min(5200, Math.round(CELL * CELL * density * thick))), thin = this.thin = tiny ? [1, 0.32 / thick, 0.1 / thick] : [1, 0.5, 0.22], wide = (tiny ? 1 : 0.86) * Math.sqrt(1 / (0.24 + 0.76 * Math.min(1, k))), turns = this.turns = tiny ? [far * 0.16, far * 0.44] : [Math.max(9, far * 0.2), Math.max(18, far * 0.5)]
    const own = o.colors ?? PETALS[o.kind] ?? [o.tip ?? '#ffffff'], cols = own.map((c) => { const x = new Color(c); return new Vector4(x.r, x.g, x.b, 1) }); while (cols.length < 4) cols.push(cols[cols.length % own.length].clone())
    const tip = new Color(o.tip ?? '#e8f08a')
    this.uniforms = { uGrassFar: { value: new Vector4() }, ...source.uniforms, uBlade: { value: new Vector4(tall, (o.width ?? 0.017) * wide, o.soft ?? 1, o.patchy ?? 0) }, uTip: { value: new Vector4(tip.r, tip.g, tip.b, o.tipMix ?? 0.18) }, uRing: { value: new Vector4(turns[0], turns[1], far, thick) }, uThin: { value: new Vector4(thin[0], thin[1], thin[2], o.patch ?? 0) }, uPetal: { value: cols }, uLeaf: { value: new Vector4(tiny ? 1.1 : 0.8, o.glow ?? 0, o.where === 'shore' ? 1 : o.where === 'region' ? 2 : 0, Math.max(0.02, o.cover ?? 1)) }, uHead: { value: new Vector4(...(BLOOM[o.kind] ?? [0, 0, 0, 0])) }, ...(o.mown ? { uMown: { value: new Vector4(Math.min(1, o.mown / tall), 1 + 0.6 * (1 - Math.min(1, k)) - 0.28 * Math.min(1, k) /* few blades have to be wide ones */) } } : {}) }
    const flags = { ...source.flags, TINY: tiny, MOWN: o.mown ? 1 : 0, HEAD: HEADS.indexOf(o.kind === 'daisy' || o.kind === 'clover' ? 'flower' : o.kind) + 1, ONE_FACE: 1, THIN: 1, OWN_VEIL: 1 }, m = this.material = new MeshLambertMaterial({ side: DoubleSide }); m.name = 'grass ' + o.kind
    hook(m, {
      name: 'grass', uniforms: native ? Object.fromEntries(Object.entries(this.uniforms).filter(([k]) => !/^t[A-Z]/.test(k))) /* only who sows it looks at pictures of the land */ : this.uniforms, flags, attrs: native ? 'own: f32, p0: vec4u, p1: vec4u, p2: vec2u' : 'own: f32, seed: vec4f, rank: f32, cell: vec3f', vary: 'ink: vec4f, up: f32\n#if HEAD\nhead: vec4f\n#endif\n#if VEIL\nwhite: f32\n#endif', defs: GRASS,
      vertex: `${native ? 'let plant = unpacked(in.p0, in.p1, in.p2);' : 'let root = rootOf(in.seed, in.cell); var plant = plantAt(in.seed, in.rank, in.cell.z, root, seenFrom(root), g.eye, trodden(root));\n#if GLEAM\nplant.shine = shineAt(gridUv(root.xz));\n#endif'}\nlet b = cornerOf(plant, vec4f(in.position, in.own)); p = b.p; n = b.n; v.ink = b.ink; v.up = in.position.y;\n#if HEAD\nv.head = b.head;\n#endif\n#if VEIL\nv.white = select(plant.rime, -plant.heat, plant.heat > 0.02);\n#endif`,
      surface: GRASS_SURFACE, ready: 's.through = mix(vec3f(1.05), vec3f(1.15, 1.09, 0.73), smoothstep(0.0, 0.12, s.albedo.g - s.albedo.b));',
    })
    let M = meadows.get(source.height); if (!M) meadows.set(source.height, M = { far: 0, tall: 0, seen: [] }); M.far = Math.max(M.far, far); M.tall = Math.max(M.tall, tall); this.meadow = M
    // Rings round the eye: where each begins, how detailed its plants are, and how many of them it needs. Only the nearest blades have joints.
    this.kinds = (tiny ? [[0, 0], [far * 0.06, 1], [turns[0], 2], [turns[1], 3]] : [[0, 0], [turns[0] * 0.6, 1], [turns[1], 2]]).map(([from, lod], i, l) => ({ from, to: l[i + 1]?.[0] ?? far, lod }))
    if (native) this.sow(flags); else this.build()
  }
  /** What share of the plants still stands at a distance. */
  private share(d: number) { const { thin: T, turns: U } = this, x = U[0], y = U[1], b = T[1]; return Math.min(1, 1.08 * (d < x ? T[0] + (b - T[0]) * d / x : d < y ? b + (T[2] - b) * (d - x) / (y - x) : T[2])) }
  /** Where plants stand in a square, and two numbers of their own for each. Blades grow in tufts: a jittered grid pulled towards a few centres. The first ones listed are the ones seen from afar. */
  private seeds() {
    const { per } = this, rng = new Rng('grass' + this.o.kind), side = Math.ceil(Math.sqrt(per)), spots: number[][] = [], S = new Float32Array(per * 4); for (let i = 0; i < side * side; i++) spots.push([(i % side + rng.next()) / side, (Math.floor(i / side) + rng.next()) / side])
    rng.shuffle(spots); spots.length = per
    const tufts = Array.from({ length: Math.max(1, Math.round(per / 14)) }, () => [rng.next(), rng.next(), rng.next()]), pull = this.o.kind === 'grass' ? 0.35 : 0.15
    spots.forEach(([x, z], i) => { let b = tufts[0], d = 9; for (const t of tufts) { const e = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (e < d) { d = e; b = t } } S.set([x + (b[0] - x) * pull, z + (b[1] - z) * pull, rng.next(), b[2]], i * 4) })
    return S
  }
  private add(kind: Kind, geo: InstancedBufferGeometry, cells?: InstancedBufferAttribute) {
    const mesh = new Mesh(geo, this.material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = `${this.material.name} ${kind.lod}`; mesh.userData.noCollide = mesh.userData.noRoof = true; mesh.renderOrder = 700; Object.assign(mesh, { rests: true }) /* whoever flies high sees none of it at first */; this.root.add(mesh); this.rings.push({ ...kind, mesh, cells, n: 0 })
  }
  /** WebGPU: the card fills a list of plants for each shape. */
  private sow(flags: Flags = { ...this.beds!.sow.o.flags }, views = 1) {
    this.drop(); this.views = views; const { gpu } = this.g.render, kinds = this.kinds, seeds = this.seeds(), U = GPUBufferUsage, buffer = (label: string, size: number, usage: number) => gpu.device.createBuffer({ label: `${this.material.name}: ${label}`, size, usage: usage | U.STORAGE | U.COPY_DST | U.COPY_SRC }), args = new Uint32Array(kinds.length * 5), sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
    // Room for what a wide view shows of each ring: nearly half of all that grows around an eye. The farthest plants are left out if there should ever be more.
    const most = kinds.map((r) => { let n = 0; for (let i = 0; i < 24; i++) { const w = (r.to - r.from) / 24, d = r.from + w * (i + 0.5); n += 6.283 * d * w * this.share(d) } return Math.ceil((n * 0.45 + 60) * views * this.per / (CELL * CELL) / 64) * 64 }), from = most.map((_, i) => sum(most.slice(0, i))), jobs = Math.ceil(sum(most) / 64) * 3 + 1024 * views
    const plants = buffer('plants', sum(most) * WORDS * 4, U.VERTEX), seedsOn = buffer('seeds', seeds.byteLength, 0), jobsOn = buffer('squares', jobs * 16, 0), argsOn = buffer('how many', args.byteLength, U.INDIRECT); gpu.device.queue.writeBuffer(seedsOn, 0, seeds)
    kinds.forEach((r, i) => {
      const plant = PLANTS[this.o.kind](r.lod, true), geo = new InstancedBufferGeometry(), list = Object.assign(new InstancedInterleavedBuffer(new Uint32Array(WORDS), WORDS), { onCard: plants, start: from[i] }); geo.setAttribute('position', new BufferAttribute(new Float32Array(plant.v.flatMap((v) => v.slice(0, 3))), 3)); geo.setAttribute('own', new BufferAttribute(new Float32Array(plant.v.map((v) => v[3])), 1)); geo.setIndex(plant.i)
      ;[4, 4, 2].forEach((n, k) => geo.setAttribute(`p${k}`, Object.assign(new InterleavedBufferAttribute(list, n, k * 4), { gpuType: UnsignedIntType }))); (geo as DrawnBy).drawnBy = { buffer: argsOn, at: i * 20, about: 0 }; args[i * 5] = plant.i.length; this.add(r, geo)
    })
    const four = (l: number[], or = 0) => ({ value: new Vector4(...[...l, or, or, or, or].slice(0, 4)) }), many = (n: number) => ({ value: Array.from({ length: n }, () => new Vector4()) })
    const uniforms = { ...this.uniforms, /** Seeds per square, eyes, is there light on the ground. */ uSow: four([this.per, 1]), uEyes: many(EYES), uSides: many(EYES * 4), uTurns: four(kinds.slice(1).map((r) => r.from), 1e9), uFirst: four(from), uMost: four(most) }, make = () => new Work(gpu, {
      name: `sow ${this.o.kind}`, code: SOW, flags: { ...flags, LAND: 'uShine' in this.uniforms, VEIL: this.veiled, PRINTS: this.trod, LENT: 1 }, uniforms,
      lists: { seeds: { buffer: seedsOn, type: 'array<vec4f>' }, jobs: { buffer: jobsOn, type: 'array<vec4f>' }, trail: trail(gpu)!.list, ...(this.veiled || this.trod ? { landBook: { buffer: gpu.book.buffer, type: 'array<u32>' } } : {}), plants: { buffer: plants, type: 'array<u32>', write: true }, args: { buffer: argsOn, type: 'array<Args>', write: true } },
    })
    this.beds = { sow: make(), make, jobs: new Float32Array(jobs * 4), jobsOn, args, argsOn, buffers: [plants, seedsOn, jobsOn, argsOn] }
  }
  /** WebGL2: every square is one copy of all its plants, and the corners grow them. */
  private build() {
    const seeds = this.seeds(); for (const r of this.kinds) {
      const plant = PLANTS[this.o.kind](r.lod, false), n = Math.max(1, Math.round(this.per * this.share(r.from))), nv = plant.v.length, S = new Float32Array(n * nv * 4), V = new Float32Array(n * nv * 3), O = new Float32Array(n * nv), R = new Float32Array(n * nv), I = new Uint32Array(n * plant.i.length)
      for (let b = 0; b < n; b++) { for (let v = 0; v < nv; v++) { const k = b * nv + v, q = plant.v[v]; S.set(seeds.subarray(b * 4, b * 4 + 4), k * 4); V[k * 3] = q[0]; V[k * 3 + 1] = q[1]; V[k * 3 + 2] = q[2]; O[k] = q[3]; R[k] = (b + 0.5) / this.per } for (let i = 0; i < plant.i.length; i++) I[b * plant.i.length + i] = plant.i[i] + b * nv }
      const geo = new InstancedBufferGeometry(), cells = new InstancedBufferAttribute(new Float32Array(2400), 3); cells.setUsage(DynamicDrawUsage); geo.setAttribute('position', new BufferAttribute(V, 3)); geo.setAttribute('seed', new BufferAttribute(S, 4)); geo.setAttribute('own', new BufferAttribute(O, 1)); geo.setAttribute('rank', new BufferAttribute(R, 1)); geo.setAttribute('cell', cells); geo.setIndex(new BufferAttribute(I, 1)); geo.instanceCount = 0; this.add(r, geo, cells)
    }
  }
  /** @internal chooses the squares of ground that need grass for all who look */
  frame(eyes: Eyes) {
    const { list } = eyes, most = Math.min(EYES, eyes.most), { veil, prints } = this.g.render.gpu.wants, other = veil !== this.veiled || prints !== this.trod; this.veiled = veil; this.trod = prints
    if (this.beds) { if (most > this.views) this.sow(undefined, most); else if (other) { this.beds.next?.dispose(); this.beds.next = this.beds.make() } const { beds: b } = this; if (b.next?.ready) { b.sow.dispose(); b.sow = b.next; b.next = undefined } }
    const B = this.beds, seen = list.length > 1 ? new Map<number, number>() : null; let n = 0
    for (let e = 0; e < list.length; e++) {
      const { n: all, z, at, flat, far } = squares(this.meadow, this.source, list[e], e), reach = (this.far / z + CELL * 0.7) ** 2
      for (let q = 0; q < all; q++) {
        const d = far[q]; if (d > this.far || flat[q] > reach) continue; const i = at[q * 2], j = at[q * 2 + 1]
        if (seen) { const k = i * 65536 + j, had = seen.get(k); if (had !== undefined) { if (d < FAR[had]) FAR[had] = d /* it grows as thick as whoever is nearest wants it */; continue } seen.set(k, n) }
        if (n === FAR.length) continue; FAR[n] = d; AT[n * 2] = i; AT[n * 2 + 1] = j; n++
      }
    }
    for (const r of this.rings) r.n = 0; if (B) { this.ask(B, n, list); if (this.g.tool.hold) this.reckon(list); for (const r of this.rings) (r.mesh.geometry as DrawnBy).drawnBy!.about = r.n; return }
    for (let k = 0; k < n; k++) {
      let l = 0; while (l < this.rings.length - 1 && FAR[k] >= this.rings[l].to) l++; const r = this.rings[l], i = AT[k * 2], j = AT[k * 2 + 1]; if (r.n * 3 + 3 > r.cells!.array.length) continue
      const a = r.cells!.array as Float32Array; a[r.n * 3] = i * CELL; a[r.n * 3 + 1] = j * CELL; a[r.n * 3 + 2] = wayOf(i, j); r.n++
    }
    for (const r of this.rings) { (r.mesh.geometry as InstancedBufferGeometry).instanceCount = r.n; r.mesh.visible = r.n > 0; r.cells!.clearUpdateRanges(); r.cells!.addUpdateRange(0, r.n * 3); r.cells!.needsUpdate = true }
  }
  /** About how much of it will be drawn: what is in sight of each square, and what stands so far away. Only the card knows it exactly, and only tools ask: while somebody plays what ask() finds on its way is good enough. */
  private reckon(list: readonly Eye[]) {
    const { rings, meadow: M } = this, up = (this.o.tall ?? 0.42) / 2; for (const r of rings) r.n = 0
    for (let e = 0; e < list.length; e++) { const { n, z, sides, at, high, flat, far } = M.seen[e], Y = list[e].at.y; for (let q = 0; q < n; q++) {
      if (far[q] > this.far) continue; const dy = high[q] - Y, mid = Math.sqrt(flat[q] + dy * dy) * z; let d = CELL / 2, l = 0; for (let k = 0; k < 24; k += 4) d = Math.min(d, sides[k] * (at[q * 2] + 0.5) * CELL + sides[k + 1] * (high[q] + up) + sides[k + 2] * (at[q * 2 + 1] + 0.5) * CELL + sides[k + 3])
      while (l < rings.length - 1 && mid >= rings[l].to) l++; rings[l].n += Math.max(0, 0.5 + d / CELL) * this.per * this.share(mid) / 1.08
    } }
  }
  /** Lets the card grow the plants of the squares found, the nearest first: so near blades hide those behind them before these cost anything. For one eye they come in this order. */
  private ask(B: Beds, n: number, list: readonly Eye[]) {
    const { render } = this.g; if (render.off) return // what it would write to went with the card
    for (let q = 0; q < n; q++) SQUARES[q] = Math.floor(FAR[q] * 8) * 65536 + q; if (list.length > 1) SQUARES.subarray(0, n).sort(); const { jobs, sow } = B, u = sow.uniforms, { queue } = render.gpu.device; if ('landBook' in sow.o.lists!) sow.lend({ landBook: render.gpu.book.buffer }); const { rings } = this; let k = 0, l = 0
    for (let q = 0; q < n; q++) {
      const at = SQUARES[q] % 65536, i = AT[at * 2], j = AT[at * 2 + 1], d = Math.floor(SQUARES[q] / 65536) / 8, want = Math.ceil(this.per * this.share(d)), x = i * CELL, z = j * CELL, way = wayOf(i, j); while (l < rings.length - 1 && d >= rings[l].to) l++; rings[l].n += want * SEEN
      for (let first = 0; first < want && k * 4 < jobs.length; first += 64) { const a = k++ * 4; jobs[a] = x; jobs[a + 1] = z; jobs[a + 2] = way; jobs[a + 3] = first }
    }
    for (const r of rings) r.mesh.visible = k > 0; if (!k) return
    list.forEach(({ three: c, at, frustum, coarse }, i) => { if (i >= EYES) return; u.uEyes.value[i].set(at.x, at.y, at.z, Math.tan(c.fov * Math.PI / 360) / 0.57735 * coarse); for (let s = 0; s < 4; s++) { const p = frustum.planes[s]; u.uSides.value[i * 4 + s].set(p.normal.x, p.normal.y, p.normal.z, p.constant) } }); u.uSow.value.y = Math.min(EYES, list.length); u.uSow.value.z = u.uShine?.value ?? 0
    queue.writeBuffer(B.jobsOn, 0, jobs, 0, k * 4); queue.writeBuffer(B.argsOn, 0, B.args); sow.run(k)
  }
  private drop() { for (const r of this.rings.splice(0)) { r.mesh.removeFromParent(); r.mesh.geometry.dispose() } if (this.beds) { this.beds.sow.dispose(); this.beds.next?.dispose(); for (const b of this.beds.buffers) this.g.render.gpu.pictures.later(b) } }
  /** Triangles drawn: with WebGPU about so many, only the card knows. */
  get triangles() { return this.rings.reduce((t, r) => t + r.n * r.mesh.geometry.index!.count / 3, 0) }
  /** @internal the graphics card is another one, and only the old one had the lists */ renew() { if (this.beds) this.sow(undefined, this.views) }
  /** @internal */ dispose() { this.drop(); this.material.dispose(); this.root.removeFromParent() }
  /** @internal Strikes it from the list of what is drawn. */ gone?: () => void
  /** Takes the whole patch away. */ remove() { this.gone?.(); this.dispose() }
}
/** Which way round the plants of a square lie: eight ways, so that no two neighbours look alike. */
const wayOf = (i: number, j: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & 7
/** Squares found for the picture being made: distance and number in one, the distance alone, and where they are. */
const SQUARES = new Float64Array(4096), FAR = new Float64Array(4096), AT = new Int32Array(8192)
/** What all that grows on one ground has in common: how far the farthest of its fields reaches, how tall the tallest is, and for each eye the squares on which any of it may be seen, the nearest first. */
interface Meadow { far: number; tall: number; readonly seen: Seen[] }
/** z: how much nearer the eye's lens brings them. sides: the six planes round its picture. For each square its place in the grid, how high the ground is there, how far off it lies on the level, squared, and how far off in all, as large as it looks. */
interface Seen { turn: number; n: number; z: number; readonly sides: Float64Array; readonly at: Int32Array; readonly high: Float64Array; readonly flat: Float64Array; readonly far: Float64Array }
const meadows = new WeakMap<GroundSource['height'], Meadow>(), HIGH = new Float64Array(4096), FLAT = new Float64Array(4096), AWAY = new Float64Array(4096), PLACE = new Int32Array(8192)
/** Of a square of which anything is in sight so much is, on the mean. */ const SEEN = 0.6
/** Does a ball lie outside of what these planes enclose? */
function outside(S: Float64Array, x: number, y: number, z: number, r: number) { for (let k = 0; k < 24; k += 4) if (S[k] * x + S[k + 1] * y + S[k + 2] * z + S[k + 3] < -r) return true; return false }
/** Finds these squares, once for all fields. What counts is how large a plant looks, so a long lens brings the meadow nearer. Only the ground inside the picture is searched. */
function squares(M: Meadow, s: GroundSource, { three: cam, at: p, frustum, coarse }: Eye, k: number): Seen {
  const S = M.seen[k] ??= { turn: -1, n: 0, z: 1, sides: new Float64Array(24), at: new Int32Array(8192), high: new Float64Array(4096), flat: new Float64Array(4096), far: new Float64Array(4096) }; if (S.turn === GrassField.turn) return S; S.turn = GrassField.turn
  const { sides } = S; frustum.planes.forEach(({ normal: n, constant }, i) => { sides[i * 4] = n.x; sides[i * 4 + 1] = n.y; sides[i * 4 + 2] = n.z; sides[i * 4 + 3] = constant })
  const { x: X, y: Y, z: Z } = p, ox = s.x ?? 0, oz = s.z ?? 0, z = S.z = Math.tan(cam.fov * Math.PI / 360) / 0.57735 * coarse, R = M.far / z, reach = (R + CELL * 0.7) ** 2, rim = s.half + CELL * 0.5, up = M.tall * 0.5, wide = CELL * 0.9 + M.tall, drop = Math.max(2, Y - s.height(X, Z) + 24); let x0 = X, x1 = X, z0 = Z, z1 = Z, n = 0
  for (const [a, b] of CORNERS) { _v.set(a, b, 0.5).unproject(cam).sub(p).normalize(); const t = _v.y < -1e-3 ? Math.min(R, drop / -_v.y) : R, x = X + _v.x * t, q = Z + _v.z * t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, q); z1 = Math.max(z1, q) }
  const i0 = Math.floor(Math.max(ox - s.half, x0) / CELL) - 1, i1 = Math.floor(Math.min(ox + s.half - 0.01, x1) / CELL) + 1, j0 = Math.floor(Math.max(oz - s.half, z0) / CELL) - 1, j1 = Math.floor(Math.min(oz + s.half - 0.01, z1) / CELL) + 1
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = (i + 0.5) * CELL, q = (j + 0.5) * CELL, dx = x - X, dz = q - Z, flat = dx * dx + dz * dz; if (flat > reach || Math.abs(x - ox) > rim || Math.abs(q - oz) > rim || n === HIGH.length) continue
    const y = s.height(x, q); if (outside(sides, x, y + up, q, wide)) continue; const dy = y - Y, far = Math.max(0, Math.sqrt(flat + dy * dy) - CELL * 0.7) * z; PLACE[n * 2] = i; PLACE[n * 2 + 1] = j; HIGH[n] = y; FLAT[n] = flat; AWAY[n] = far; SQUARES[n] = Math.floor(far * 8) * 65536 + n; n++
  }
  SQUARES.subarray(0, n).sort(); const { at, high, flat, far } = S; for (let q = 0; q < n; q++) { const o = SQUARES[q] % 65536; at[q * 2] = PLACE[o * 2]; at[q * 2 + 1] = PLACE[o * 2 + 1]; high[q] = HIGH[o]; flat[q] = FLAT[o]; far[q] = AWAY[o] } S.n = n; return S
}
const _v = new Vector3(), CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

part('plant', /* wgsl */`
#include maths, globals, lands
#if VEIL
#include veil
#endif
#if PRINTS
#include prints
#endif
/// All of a plant that is the same for its corners. tall 0: none grows here. wide: half a blade; bend: where the wind and what walks here lean its tip; side: across the blade; up: which way the ground faces; r1, r2, lot: numbers of its own; wave: how hard the gust blows; petal: which colour; soil: what the ground and the grass from afar look like; rime: how white it is of snow and frost, where a region lies on it (veil.ts); own: how much of its own colours it has left there; heat: how high the flames stand that it burns with.
struct Plant { root: vec3f, tall: f32, wide: f32, bend: vec2f, side: vec2f, up: vec3f, r1: f32, r2: f32, lot: f32, wave: f32, soil: vec3f, petal: f32, shine: vec3f, rime: f32, own: f32, heat: f32 }
/// Where a seed of a square (x, z of its corner, which way round it lies) stands.
fn rootOf(seed: vec4f, cell: vec3f) -> vec3f { let way = i32(cell.z); var q = seed.xy - 0.5; if ((way & 1) == 1) { q.x = -q.x; } if ((way & 2) == 2) { q.y = -q.y; } if (way > 3) { q = q.yx; } let xz = cell.xy + (q + 0.5) * ${CELL.toFixed(1)}; return vec3f(xz.x, groundY(xz), xz.y); }
/// Grows it. seed.zw: two numbers of its own. rank: how soon it goes as the eye moves away. dist: how far away it looks, whatever the lens. trodden: which way and how far something presses it down, 0..1.
fn plantAt(seed: vec4f, rank: f32, way: f32, root: vec3f, dist: f32, eye: vec3f, trodden: vec2f) -> Plant {
  var P: Plant; P.root = root; P.own = 1.0; let xz = root.xz; let below = landColor(xz); let spots = textureSampleLevel(tNoise, tNoiseS, xz * 0.017 + m.uThin.w * vec2f(0.37, 0.71), 0); let k = seed.z; let r1 = fract(k * 7.31 + way * 0.37); let r2 = fract(seed.w * 5.7 + k * 3.1);
  var want = select(below.a, landMask(xz).b * 1.4 - 0.25, m.uLeaf.z > 0.5) * step(m.uLeaf.z, 1.5) * mix(1.0, smoothstep(0.5, 0.62, spots.g * 0.6 + spots.r * 0.4), m.uBlade.w);
#if VEIL // each blade gives way at a moment of its own: so a meadow falls, and stands up again, one by one
  P.rime = smoothstep(0.0, 0.6, g.cover.x); var high = 1.0; var few1 = 1.0; var hue = vec4f(0); let own = fract(k * 3.77 + seed.w); for (var v = 0u; v < veils(); v++) {
    let x = veilHere(v, root); if (x.x <= 0.0) { continue; } let t = smoothstep(own * 0.65, own * 0.65 + 0.35, x.x); let r = veilRow(v, 9u); let c = veilRow(v, 8u); high *= mix(1.0, r.x, t); few1 *= mix(1.0, min(r.y, 1.0)
#if !TINY
      * mix(0.3, 1.0, step(1.0, r.y)) // flowers go before the grass does
#endif
      , t); P.rime = mix(P.rime, r.z, t); P.own *= 1.0 - c.a * t; hue = vec4f(mix(hue.rgb, c.rgb * (0.75 + 0.5 * r2), t), 1.0 - (1.0 - hue.a) * (1.0 - c.a * t));
    let burns = bookFloat(${FIRST}u + v * ${ROW}u + 49u); if (burns > 0.0 && x.y > 0.01) { let hot = smoothstep(own * 0.45, own * 0.45 + 0.25, veilEdge(v, root.xz, burns)); P.heat = max(P.heat, hot); high = max(high, hot * (0.95 + 0.7 * r2)); few1 = mix(few1, 1.0, hot); }
    if (r.y > 1.0) { want = max(want, t * 0.85 * m.uLeaf.w * smoothstep(0.55, 0.3, landMask(xz).g) * smoothstep(0.75, 0.86, groundN(xz).y) * mix(1.0, smoothstep(0.45, 0.6, spots.g * 0.6 + spots.r * 0.4), min(1.0, m.uBlade.w + 0.3))); }
  } want *= few1;
#endif
  // fewer, wider blades further off
  var few = mix(m.uThin.z, m.uThin.z * 0.6, (dist - m.uRing.y) / (m.uRing.z - m.uRing.y)); if (dist < m.uRing.x) { few = mix(m.uThin.x, m.uThin.y, dist / m.uRing.x); } else if (dist < m.uRing.y) { few = mix(m.uThin.y, m.uThin.z, (dist - m.uRing.x) / (m.uRing.y - m.uRing.x)); }
  var here = smoothstep(rank, rank + 0.1 * few, few * 1.1) * (1.0 - smoothstep(m.uRing.z * 0.62, m.uRing.z * 0.98, dist + (k - 0.5) * 9.0));
#if TINY // towards paths and bare places grass gets shorter first and thinner last
  let dense = want * (1.0 - g.cover.x * 0.3) / m.uLeaf.w;
#if MOWN // short, thick and even; it thins out only at the very edge
  let grown = smoothstep(0.42, 0.85, dense); here *= smoothstep(k * 0.75, k * 0.75 + 0.22, m.uLeaf.w) * smoothstep(0.04 + k * 0.12, 0.1 + k * 0.14, dense); let size = mix(m.uMown.x * (0.85 + 0.3 * spots.r), 0.65 + 0.8 * spots.r, grown);
#else
  here *= smoothstep(k * 0.75, k * 0.75 + 0.22, m.uLeaf.w) * smoothstep(0.06 + k * 0.3, 0.2 + k * 0.3, dense); let size = mix(0.42, 1.0, smoothstep(0.12, 0.8, dense)) * (0.65 + 0.8 * spots.r);
#endif
#else
  here *= smoothstep(k * 0.75, k * 0.75 + 0.22, want * (1.0 - g.cover.x * 0.75));
#if MOWN // what flowers there keeps its head down
  let size = mix(min(1.0, m.uMown.x * 1.3), 1.0, smoothstep(0.42, 0.85, want));
#else
  let size = 1.0;
#endif
#endif
  var tall = m.uBlade.x * (0.62 + 0.62 * r2 * r2 + 0.2 * seed.w) * here * size * (1.0 - 0.35 * g.cover.x); if (tall < 0.012) { return P; }
#if PRINTS // trodden down where feet and wheels went
  tall *= 1.0 - 0.88 * printHere(root);
#endif
  let a = (k + seed.w * 0.6) * 6.2832; let dir = vec2f(cos(a), sin(a)); P.side = vec2f(-dir.y, dir.x); P.soil = below.rgb;
#if TINY
  P.soil = mix(P.soil, m.uGrassFar.rgb, 0.85 * m.uGrassFar.w * (1.0 - smoothstep(0.2, 0.75, dense))); // not the brown of the path
  P.wide = m.uBlade.y * (0.75 + 0.5 * r1) * (clamp(inverseSqrt(max(few * m.uRing.w, 0.05)), 1.0, 3.4) + dist * 0.012); let lean = 0.18 + 0.5 * r1;
#if MOWN
  P.wide *= mix(m.uMown.y, 1.0, grown);
#endif
  let look = normalize(eye.xz - root.xz + 1e-4); let across = vec2f(-look.y, look.x); P.side = normalize(P.side + across * sign(dot(P.side, across) + 1e-4) * 0.9); // blades turn a little towards the eye so none is seen edge on
#else
  P.wide = m.uBlade.y * (0.75 + 0.5 * r1) * min(1.4, inverseSqrt(max(few, 0.1))) * (1.0 + dist * 0.012) * smoothstep(0.0, 0.7, here); let lean = (0.18 + 0.5 * r1) * 0.3;
#endif
  // gusts roll over the field as waves
  P.wave = smoothstep(0.34, 0.72, textureSampleLevel(tNoise, tNoiseS, xz * 0.0085 - g.wind.xy * g.time * 0.021 * (0.6 + 0.4 * g.wind.w), 0).r); let flut = sin(g.time * (4.0 + 2.0 * r1) + k * 40.0 + dot(xz, g.wind.xy) * 0.8) * 0.09;
  let down = min(1.0, length(trodden)); var bend = dir * lean + g.wind.xy * (0.12 + 0.72 * P.wave + flut) * g.wind.z * m.uBlade.z * (1.0 - 0.7 * down) + trodden * 2.6; tall *= 1.0 - 0.45 * down;
#if VEIL
  tall *= high; P.soil = mix(P.soil, hue.rgb, hue.a); if (tall < 0.012) { tall = 0.0; }
#endif
#if VEIL // flames flicker, and are wider than the blades they stand on
  bend += vec2f(sin(g.time * (9.0 + 4.0 * r1) + k * 40.0), cos(g.time * (8.0 + 5.0 * r2) + k * 60.0)) * (0.3 * P.heat); P.wide *= 1.0 + 1.1 * P.heat;
#endif
  P.bend = bend * min(1.0, 1.25 / max(length(bend), 1e-3)); P.tall = tall; P.up = groundN(xz); P.r1 = r1; P.r2 = r2; P.lot = fract(r1 * 7.7 + k); P.petal = floor(fract(r1 * 3.7 + spots.b) * 3.999); return P;
}
`)
const GRASS = /* wgsl */`
#include plant, season
#if GLEAM
#include shine
#endif
/// What walks here right now, where no map of trails is kept.
fn trodden(root: vec3f) -> vec2f { var t = vec2f(0); for (var i = 0; i < 4; i++) { let r = g.push[i].w; let d = root - g.push[i].xyz; let l = length(d.xz); if (r > 0.0 && l < r && abs(d.y) < r + 1.2) { t += d.xz / max(l, 0.05) * (1.0 - l / r); } } return t; }
/// How far away something looks: as through a lens of 60 degrees.
fn seenFrom(at: vec3f) -> f32 { return distance(at, g.eye) * 1.7320508 / g.proj[1][1]; }
fn unpacked(a: vec4u, b: vec4u, c: vec2u) -> Plant {
  let size = unpack2x16float(a.w); let up = unpack2x16snorm(b.z); let r = unpack4x8unorm(b.w); let soil = unpack4x8unorm(c.x); let shine = unpack4x8unorm(c.y);
  return Plant(bitcast<vec3f>(a.xyz), size.x, size.y, unpack2x16float(b.x), unpack2x16snorm(b.y), vec3f(up.x, sqrt(max(0.0, 1.0 - dot(up, up))), up.y), r.x, r.y, r.z, r.w, soil.rgb * soil.rgb,
#if VEIL
    round(fract(soil.a * 63.75 + 0.001) * 4.0),
#else
    round(soil.a * 3.0),
#endif
    shine.rgb * shine.rgb * 6.0, floor(shine.a * 15.99) / 15.0, fract(shine.a * 15.99) * 1.03,
#if VEIL
    floor(soil.a * 63.75 + 0.001) / 63.0);
#else
    0.0);
#endif
}
struct Blade { p: vec3f, n: vec3f, ink: vec4f, head: vec4f }
/// One corner of a plant. piece: x and z in widths, y 0..1 from the root to the tip, w whose colour it has.
fn cornerOf(P: Plant, piece: vec4f) -> Blade {
  if (P.tall < 0.012) { return Blade(P.root - vec3f(0, 0.5, 0), vec3f(0, 1, 0), vec4f(0), vec4f(0)); }
  let root = P.root; let t = piece.y; let side = P.side; let bend = P.bend; let b = length(bend); let dist = seenFrom(root); var head = vec4f(0);
  let stalk = root + vec3f(bend.x * t * t, t * (1.0 - 0.34 * b * b * t), bend.y * t * t) * P.tall; var p = stalk + vec3f(side.x, 0, side.y) * piece.x * P.wide;
#if !TINY
  let dir = vec2f(side.y, -side.x); p += vec3f(dir.x, 0, dir.y) * piece.z * P.wide;
#if !HEAD
  if (piece.w > 0.9) { let z = piece.z * P.wide * (0.75 + 0.5 * P.r2); p += vec3f(-dir.x * 0.24, 0.62, -dir.y * 0.24) * z; }
#endif
#endif
  var n = normalize(P.up + vec3f(side.x * piece.x * 0.35 + bend.x * 0.35 * t + side.y * 0.12, 0.25, side.y * piece.x * 0.35 + bend.y * 0.35 * t - side.x * 0.12));
#if HEAD
  let to = g.eye - root; let high = atan2(to.y, length(to.xz)); let look = normalize(to.xz + 1e-4);
#endif
#if HEAD == 1 // open flowers turn their faces up and a little towards the eye
  if (piece.w > 3.5) {
    head = vec4f(piece.xz / ${HEAD.toFixed(1)}, P.lot, 1); let ahead = normalize(look * 0.85 + dir * 0.75); let turned = (1.5708 - high) * (0.42 + 0.3 * P.r2); let c = cos(turned); let s = sin(turned);
    p = stalk + vec3f(-ahead.y * piece.x + ahead.x * piece.z * c, -piece.z * s, ahead.x * piece.x + ahead.y * piece.z * c) * P.wide; n = normalize(vec3f(ahead.x * s, c, ahead.y * s) + P.up * 0.4);
  }
#elif HEAD
  if (piece.w > 4.5) {
    let across = vec2f(-look.y, look.x); head = vec4f(piece.x / m.uHead.y, (t - m.uHead.z) / (1.06 - m.uHead.z), P.lot, 1); let back = max(0.0, high) * 0.6; let l = head.y * (1.06 - m.uHead.z) * P.tall; let s = look * l * sin(back);
    p = stalk + vec3f(across.x * piece.x * P.wide - s.x, l * (cos(back) - 1.0), across.y * piece.x * P.wide - s.y); let f = look * 0.6 + across * head.x * 0.9; n = normalize(vec3f(f.x, 0.55, f.y));
  }
#endif
  var green = P.soil * mix(0.42, 1.32, smoothstep(0.0, 0.95, t)) * (0.86 + 0.28 * P.r2); green = mix(green, m.uTip.rgb * (0.5 + dot(P.soil, vec3f(0.6))), m.uTip.a * t * t); green *= 1.0 + 0.22 * P.wave * t * g.wind.z; green = mix(green, P.soil, smoothstep(m.uRing.z * 0.35, m.uRing.z * 0.9, dist) * 0.75);
#if SEASON
  green = seasonedLow(green);
#endif
  let own = step(0.5, piece.w); var petal = m.uPetal[i32(P.petal)].rgb * (0.82 + 0.3 * P.r2) * select(1.0, mix(0.42, 0.85, t), piece.w < 0.9);
#if VEIL
  petal = mix(P.soil * (0.7 + 0.6 * t), petal, P.own); green = mix(P.soil * mix(0.5, 1.25, smoothstep(0.0, 0.95, t)) * (0.86 + 0.28 * P.r2), green, P.own);
#endif
  var ink = mix(green, petal, own); ink = mix(ink, ink * 1.05 + vec3f(0.05, 0.07, 0.07) * smoothstep(0.15, 1.0, t), g.cover.y); 
#if VEIL
  let white = P.rime;
#else
  let white = smoothstep(0.0, 0.6, g.cover.x);
#endif
  ink = mix(ink, vec3f(0.84, 0.89, 0.96), white * max(smoothstep(0.1, 0.9, t + (P.r1 - 0.5) * 0.7) * 0.85, smoothstep(m.uRing.z * 0.25, m.uRing.z * 0.8, dist) * 0.9));
  var glow = own * (m.uLeaf.y + 0.1);
#if VEIL
  glow *= P.own;
#endif
#if GLEAM
  let sl = max3(P.shine); if (sl > 0.002) { ink = mix(ink, (ink * 1.5 + 0.015) * P.shine / sl, min(0.75, sl)); glow += sl * (0.55 + 0.45 * t); }
#endif
#if VEIL // it burns: bright at its foot, the colour of that fire further up
  if (P.heat > 0.02) { var hue = vec3f(1, 0.3, 0.06); for (var v = 0u; v < veils(); v++) { if (bookFloat(${FIRST}u + v * ${ROW}u + 49u) > 0.0) { hue = veilRow(v, 6u).rgb; } } hue /= max(max3(hue), 0.01); let up = saturate(t * (1.05 - 0.3 * sin(g.time * 11.0 + P.lot * 50.0))); let pale = pow(max(hue, vec3f(1e-4)), vec3f(mix(0.2, 0.5, smoothstep(0.0, 0.8, up)))); let white = 0.85 * min(pale.x, min(pale.y, pale.z)); ink = mix(ink, (pale - white) / (1.0 - white) /* paler where it is hotter, whatever its colour, and never white */, P.heat); glow = mix(glow, mix(2.1, 1.15, up), P.heat); }
#endif
  return Blade(p, n, vec4f(ink, glow), head);
}
#if HEAD
/// Paints a flower: its colour, and below 0 where there is none. Open ones have petals round a heart; the others are drawn from the side, h.x from -1 to 1 and h.y from the foot of the card to its top. px: how much of it a pixel covers.
fn bloom(h: vec2f, own: f32, color: vec3f, px: f32) -> vec4f {
  let plain = smoothstep(0.1, 0.35, px); let NONE = vec4f(-1); let x = abs(h.x);
#if HEAD == 1
  let r = length(h); let n = m.uHead.x + floor(own * (m.uHead.y + 0.99)); let lobe = 0.5 + 0.5 * cos((atan2(h.y, h.x) + own * 6.2832) * n); if (r > mix(mix(m.uHead.z, 0.9, plain), 1.0, pow(lobe, m.uHead.w))) { return NONE; }
  let tone = mix(0.6, 1.14, smoothstep(0.15, 0.95, r)) * mix(0.72, 1.0, max(smoothstep(0.0, 0.3, lobe), plain)); if (m.uHead.z > 0.8) { return vec4f(color * tone, 1); }
  return vec4f(mix(color * tone, mix(vec3f(0.62, 0.26, 0.01), vec3f(1.0, 0.66, 0.06), smoothstep(0.3, 0.08, r)), smoothstep(0.29 + px * 0.6, 0.29 - px * 0.6, r)), 1);
#elif HEAD == 2 // a tulip: one petal in front of two
  let wide = 0.86 * sqrt(clamp(1.0 - pow2((h.y - 0.42) / 0.6), 0.0, 1.0)); let front = 0.52 * sqrt(clamp(1.0 - pow2((h.y - 0.38) / 0.58), 0.0, 1.0)) * smoothstep(1.0, 0.6, h.y + 0.05); let back = 0.99 - 1.5 * abs(x - 0.5) * step(0.2, x) - step(x, 0.2) * 0.4;
  let near = x < front && h.y < 0.94; if (!near && (x > wide || h.y > max(back, 0.5))) { return NONE; }
  return vec4f(color * mix(0.62, 1.12, smoothstep(0.0, 0.8, h.y)) * select(0.72 + 0.18 * x, (1.12 - 0.3 * smoothstep(0.1, 0.0, x) * h.y) * (1.0 - 0.22 * smoothstep(front * 0.7, front, x)), near), 1);
#elif HEAD == 3 // bells nodding on both sides of the stalk
  var tone = 0.0; for (var i = 0; i < 6; i++) { let f = f32(i); let c = (h - vec2f((f32(i & 1) * 2.0 - 1.0) * (0.5 - 0.05 * f), 0.34 + 0.125 * f)) * vec2f(1, 1.15) / (0.34 - 0.032 * f); let v = -c.y; if (v < -0.1 || v > 1.0 + 0.09 * cos(c.x * 9.0)) { continue; } let w = 0.5 * sqrt(clamp(v * 2.4 + 0.24, 0.0, 1.0)) + 0.3 * smoothstep(0.62, 1.0, v); if (abs(c.x) < w) { tone = mix(0.62, 1.2, smoothstep(0.1, 1.0, v)) * (1.0 - 0.3 * abs(c.x) / w); } }
  if (tone > 0.0) { return vec4f(color * tone, 1); } if (abs(h.x - 0.05 * sin(h.y * 5.0)) > 0.055 || h.y > 0.92) { return NONE; } return vec4f(0.09, 0.17, 0.05, 1);
#elif HEAD == 4 // lavender: rows of florets, smaller to the top
  let size = 0.95 * (1.0 - 0.62 * h.y) * smoothstep(-0.02, 0.16, h.y); let row = h.y * 9.0; var tone = select(0.0, 0.95, plain > 0.5 && x < size * 0.75);
  for (var i = 0; i < 2; i++) { let r = floor(row) + f32(i) - step(fract(row), 0.5); let y = (row - r - 0.5) / 0.72; for (var k = -1; k <= 1; k++) { let q = (h.x - (f32(k) + (wrap(r, 2.0) - 0.5) * 0.55) * size * 0.62) / (size * 0.4); let d = q * q + y * y; if (d < 1.0 && r < 9.0) { tone = 0.66 + 0.6 * fract(r * 0.37 + f32(k) * 0.61 + own) * (1.0 - 0.4 * d) + 0.12 * y; } } }
  if (tone > 0.0) { return vec4f(color * tone, 1); } if (x > 0.1 || h.y > 0.85) { return NONE; } return vec4f(0.16, 0.2, 0.12, 1);
#else // an ear of corn: grains on both sides and their bristles
  let size = smoothstep(-0.04, 0.2, h.y) * (1.0 - 0.45 * h.y); let y = fract(h.y * 9.0 + step(0.0, h.x) * 0.5) - 0.5; let a = (x + 0.02) / (h.y + 0.3); let k = vec2f((x - 0.24 * size - 0.12 * y) / (0.27 * size + 1e-3), y / 0.66);
  if (h.y < 0.84 && (dot(k, k) < 1.0 || (plain > 0.4 && x < 0.44 * size))) { return vec4f(color * mix(0.7, 1.16, smoothstep(0.45, -0.4, y)) * (1.0 - 0.25 * k.x * k.x * (1.0 - plain)), 1); } if (h.y > 0.16 && a < 0.72 && abs(fract(a * 5.0 + 0.5) - 0.5) < 0.09 && px < 0.07) { return vec4f(color * 1.05, 1); } return NONE;
#endif
}
#endif
`
/** Goes through the seeds of the squares in sight, 64 at a time, and lists the plants that can be seen, each under the shape for its distance. */
const SOW = /* wgsl */`
#include plant, trail
#if LAND
#include shine
#endif
/// What drawIndexedIndirect wants to know of a shape: its corners, how many of it there are, and where it all begins.
struct Args { corners: u32, many: atomic<u32>, first: u32, base: u32, start: u32 }
fn inSight(P: Plant) -> bool {
  let mid = P.root + vec3f(P.bend.x * 0.3, 0.5, P.bend.y * 0.3) * P.tall; let r = P.tall * 0.95 + P.wide * 5.0;
  for (var e = 0; e < i32(m.uSow.y); e++) { var all4 = true; for (var i = 0; i < 4; i++) { let q = m.uSides[e * 4 + i]; if (dot(q.xyz, mid) + q.w < -r) { all4 = false; break; } } if (all4) { return true; } } return false;
}
@compute @workgroup_size(64) fn sow(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) i: u32) {
  let job = jobs[group.x]; let n = u32(job.w) + i; if (n >= u32(m.uSow.x)) { return; } let seed = seeds[n]; let root = rootOf(seed, job.xyz);
  var dist = 1e9; var eye = vec3f(0); for (var e = 0; e < i32(m.uSow.y); e++) { let d = distance(root, m.uEyes[e].xyz) * m.uEyes[e].w; if (d < dist) { dist = d; eye = m.uEyes[e].xyz; } } // the eye that sees it largest
  if (dist > m.uRing.z) { return; } var P = plantAt(seed, (f32(n) + 0.5) / m.uSow.x, job.z, root, dist, eye, trailAt(root.xz, 0.7 + 0.6 * seed.w)); if (P.tall < 0.012 || !inSight(P)) { return; }
#if LAND
  P.shine += shineAt(gridUv(root.xz)) * m.uSow.z;
#endif
  let l = u32(dot(vec4f(1), step(m.uTurns, vec4f(dist)))); let at = atomicAdd(&args[l].many, 1u); if (at >= u32(m.uMost[l])) { atomicSub(&args[l].many, 1u); return; }
  let o = (u32(m.uFirst[l]) + at) * ${WORDS}u; plants[o] = bitcast<u32>(root.x); plants[o + 1u] = bitcast<u32>(root.y); plants[o + 2u] = bitcast<u32>(root.z); plants[o + 3u] = pack2x16float(vec2f(P.tall, P.wide)); plants[o + 4u] = pack2x16float(P.bend); plants[o + 5u] = pack2x16snorm(P.side); plants[o + 6u] = pack2x16snorm(P.up.xz);
  plants[o + 7u] = pack4x8unorm(vec4f(P.r1, P.r2, P.lot, P.wave)); plants[o + 8u] = pack4x8unorm(vec4f(sqrt(P.soil),
#if VEIL
    (P.petal + 4.0 * floor(P.heat * 63.0 + 0.5)) / 255.0));
#else
    P.petal / 3.0));
#endif
  plants[o + 9u] = pack4x8unorm(vec4f(sqrt(P.shine / 6.0), (floor(P.rime * 15.0 + 0.5) + P.own * 0.96) / 16.0));
}`
const GRASS_SURFACE = /* wgsl */`
  s.albedo = v.ink.rgb;
#if VEIL
  snowLeft = max(v.white, 0.0);
#endif
#if HEAD
  { let px = fwidth(length(v.head.xy)); if (v.head.w > 0.5) { let c = bloom(v.head.xy, v.head.z, s.albedo, px); if (c.a < 0.0) { discard; } s.albedo = c.rgb; } }
#endif
  s.glow = s.albedo * mix(vec3f(1), s.albedo, 0.7) * v.ink.a; s.leaf = m.uLeaf.x; s.free = smoothstep(0.1, 0.9, v.up); s.normal = normalize(v.face); spot.flat = s.normal;
#if VEIL
  s.albedo *= 1.0 - 0.92 * max(-v.white, 0.0); // the sun does not light a flame
#endif`
