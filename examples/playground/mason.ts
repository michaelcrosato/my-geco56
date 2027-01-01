// Builds what stands still: blocks, round towers, walls with windows in them, all out of a few surfaces. Whatever has the same surface is one
// draw for the whole garden, for the colours lie in the corners of the shapes; it is cut into squares, of which nobody draws those out of
// sight. Every block has an exact body of its own to stand on, run along and hang from.
import { boxGeometry, damp, fail, Rng, smooth, THREE, type Entity, type Game } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Lights } from './lights'

interface Look { /** A surface of the library: ./geco find --kind material stone */ base: string; color: string; /** How much lighter than its picture. */ light?: number; /** Metres of one repeat. */ tile: number; /** How a step on it sounds. */ sound: string; /** Old walls are darker and greener at their foot, and no two stones alike. */ old?: boolean }
/** What the yard is made of. Yellow takes hands, blue is run on, red pushes back: nothing else has these colours. */
export const MAT = {
  stone: { base: 'stone_blocks', color: '#fff0d6', light: 1.22, tile: 3.2, sound: 'stone', old: true }, rubble: { base: 'stone_wall', color: '#fff4e2', light: 1.12, tile: 2.6, sound: 'stone', old: true }, paving: { base: 'sandstone_blocks', color: '#fff3dc', tile: 3, sound: 'stone' },
  oak: { base: 'planks_oak', color: '#ffffff', tile: 2, sound: 'wood' }, slate: { base: 'roof_dark', color: '#c3a4d8', tile: 2.4, sound: 'stone' }, tiles: { base: 'roof_dark', color: '#ff9364', light: 2.5, tile: 2.6, sound: 'stone' },
  trim: { base: 'stucco', color: '#f3e8d0', tile: 1.4, sound: 'stone' }, plaster: { base: 'stucco', color: '#ffeccb', tile: 1.4, sound: 'stone' }, dark: { base: 'stucco', color: '#2c2723', tile: 1.4, sound: 'stone' }, chalk: { base: 'stucco', color: '#f6f3ea', tile: 1.4, sound: 'grass' }, cloth: { base: 'stucco', color: '#7d5bb5', tile: 1.4, sound: 'cloth' }, glass: { base: 'stucco', color: '#53697a', tile: 1.4, sound: 'glass' }, leaf: { base: 'stucco', color: '#6f9468', tile: 1.4, sound: 'leaves' },
  flag: { base: 'stucco', color: '#b3a68c', tile: 1.4, sound: 'stone' }, run: { base: 'stucco', color: '#2f86dd', tile: 1.4, sound: 'dirt' }, hands: { base: 'stucco', color: '#ffc020', tile: 1.4, sound: 'wood' }, push: { base: 'stucco', color: '#e23c28', tile: 1.4, sound: 'wood' },
} satisfies Record<string, Look>
export type Mat = keyof typeof MAT
/** Glass that shines from dusk on (lights.ts). */ const LIT = 'lit'

export type V3 = readonly [number, number, number]
/** Somebody whom a view follows. */ type Who = Entity & { height: number }
export interface BlockOptions { /** Turned to the left, and tipped so that its far end (+Z) is lower. */ turn?: number; tip?: number; /** Metres its edges are rounded: 0.02 if not said. Weak phones leave out what is less than 0.05. */ round?: number; /** Only to be seen. */ air?: boolean; /** Only to be seen, and large enough to hide somebody: cameras look past it, a beam overhead or an awning. */ shade?: boolean; /** Only to stand on and run into: for what is drawn as another shape. */ bare?: boolean }
/** Metres of a square that is drawn as a whole. */ const SQUARE = 22
const all = (v: THREE.BufferGeometry) => new Float32Array(v.attributes.position.array), _c = new THREE.Color()

/** Whoever builds says when all of it stands, for only then it is drawn: an error tells if nobody did. */
export const finished = (g: Game, what: string, is: () => boolean) => { g.after(0.02, () => { if (!is()) fail(`${what} of a site were built and never drawn.`, 'Call done() once, when all of it stands: const y = site(g, { at: [0, 40] }); tower(y); y.done().') }) }

// ---- what makes way for the eye ----
/** Something that thins out before an eye from which it hides whom that looks at: the roof over her, a wall before her, a sign. open: it has made way for this eye already, and shuts only where it would by far not have to; else it would blink. */
export interface Way { /** Is it between the two? */ hides(eye: THREE.Vector3, who: Who, open: boolean): boolean; /** Cameras look past it, as if it were not solid, for as long. Default: while it hides her. */ past?(eye: THREE.Vector3, who: Who, open: boolean): boolean; /** How much of it always stays, 0 to 1. */ least?: number }
/** Something slim that stands upright at a place in the world, a post, a column, a sign: it is in the way right before the eye, and where it is less than beside metres off the line from there to whoever is looked at. */
export const slim = ([x, y, z]: V3, beside: number, near = 2 * beside): Way => ({ hides: (eye, { pos }, open) => {
  const wide = open ? 1.4 : 1, dx = pos.x - eye.x, dz = pos.z - eye.z, k = ((x - eye.x) * dx + (z - eye.z) * dz) / (dx * dx + dz * dz || 1); if (k >= 0.92 || Math.abs(eye.y - y) > 4) return false
  return Math.hypot(x - eye.x, z - eye.z) < near * wide || k > 0 && Math.hypot(eye.x + dx * k - x, eye.z + dz * k - z) < beside * wide && Math.abs(eye.y + (pos.y - eye.y) * k - y) < 2.4
} })
/** Seconds that it stays away once it has made way, however soon it could be back. */ const STAYS = 0.6
interface Seen extends Way { /** How much of it there is in the picture that is being made. */ paint: { there: number }; open: boolean; /** Seconds for which each camera still looks past it. */ readonly left: number[] }
/** All of them, each for every eye by itself: nobody's roof opens because somebody else has gone in. */
export class Ways {
  private readonly all: Seen[] = []; /** Counts every change of what is to be seen. */ private turn = 0
  constructor(private readonly g: Game) {}
  add(way: Way): Seen { const x: Seen = { ...way, paint: { there: 1 }, open: false, left: [] }; if (this.all.push(x) === 1) this.begin(); return x }
  private begin() {
    const { g, all } = this, known = new WeakMap<object, { t: number; there: number[]; left: number[] }>(), whom = (rig: { target?: unknown }) => { const e = [rig.target].flat()[0] as Who | undefined; return e?.pos ? e : undefined }
    g.frame((dt) => { for (const w of all) { w.open = false; g.render.rigs.forEach((r, i) => { const who = whom(r), was = w.left[i] ?? 0; w.left[i] = who && (w.past ?? w.hides)(r.three.position, who, was > 0) ? STAYS : Math.max(0, was - dt); w.open ||= w.left[i] > 0 }) } })
    g.on('view', (rig: { target?: unknown }, eye: { at: THREE.Vector3 }) => {
      const who = whom(rig); let k = known.get(eye); if (!k) known.set(eye, k = { t: -9, there: [], left: [] }); const dt = Math.min(1, Math.max(0, g.time - k.t)); k.t = g.time
      for (let i = 0; i < all.length; i++) { const w = all[i], late = k.left[i] ?? 0, left = k.left[i] = who && w.hides(eye.at, who, late > 0) ? STAYS : Math.max(0, late - dt), to = left > 0 ? w.least ?? 0 : 1, was = k.there[i] ?? 1, v = damp(was, to, to < was ? 10 : 5, dt), there = Math.abs(v - to) < 0.02 ? to : v; k.there[i] = there; if (w.paint.there !== there) { w.paint.there = there; this.turn++ } }
    })
  }
  /** The shapes of a batch are such things, by their numbers. The card hears of them only when something has changed. */
  dress(batch: THREE.BatchedMesh, which: readonly (Seen | undefined)[]) { let told = 0; batch.userData.looks = which; Object.assign(batch, { paint: { there: 1 } } /* its shader can thin things out */); Object.defineProperty(batch, 'each', { get: () => { if (told === this.turn) return; told = this.turn; return which } }) }
  /** The batch has changed by itself, and has to be told again. */ again() { this.turn++ }
}

/** A line round something on the ground: its corners, x and z. */
export type Outline = readonly (readonly [number, number])[]
/** The line round these points. */
const hull = (points: [number, number][]): Outline => {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const side = (l: Outline) => { const h: (readonly [number, number])[] = []; for (const p of l) { while (h.length > 1) { const [a, b] = h.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break; h.pop() } h.push(p) } return h.slice(0, -1) }
  return [...side(points), ...side(points.toReversed())]
}
export class Mason {
  private heaps = new Map<string, Map<string, THREE.BufferGeometry[]>>(); private owners = new Map<string, Entity>(); private dice = new Rng('stones'); private readonly ways: Ways; private readonly made: Seen[] = []; private way = -1; private drawn = false; /** Windows and lanterns. */ readonly lights: Lights; /** What it has covered of the ground, for the land to grow no grass there. */ readonly floors: Outline[] = []
  /** Weak phones get rounder things with fewer corners. */ private readonly low: boolean
  constructor(readonly g: Game) { this.low = g.render.quality.name === 'low'; this.ways = new Ways(g); this.lights = new Lights(g); finished(g, 'The stones', () => !this.heaps.size) }
  /** A block, by its middle and its size. */
  block(mat: Mat, [x, y, z]: V3, [w, h, d]: V3, o: BlockOptions = {}) {
    const fine = o.round ?? 0.02, round = fine < 0.05 && this.low ? 0 : fine, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tip ?? 0, o.turn ?? 0, 0, 'YXZ')), R = this.g.physics.R
    if (!o.bare) this.heap(mat, boxGeometry(w, h, d, round, MAT[mat].tile).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(1, 1, 1))), true)
    if (o.air) return this; const solid = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(turn); if (o.shade) this.g.physics.shade(solid); else this.body(mat, solid); return this
  }
  /** Something round that stands upright, by the middle of its foot: a tower, or with another radius at its top a roof. */
  drum(mat: Mat, [x, y, z]: V3, r: number, h: number, o: { top?: number; sides?: number; air?: boolean } = {}) {
    const top = o.top ?? r, geo = new THREE.CylinderGeometry(Math.max(top, 0.01), Math.max(r, 0.01), h, Math.min(o.sides ?? 28, this.low ? 18 : 99)), { uv, normal } = geo.attributes, { tile } = MAT[mat], round = Math.max(1, Math.round(2 * Math.PI * Math.max(r, top) / tile)), R = this.g.physics.R
    for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getY(i)) > 0.99) uv.setXY(i, uv.getX(i) * 2 * r / tile, uv.getY(i) * 2 * r / tile); else uv.setXY(i, uv.getX(i) * round, uv.getY(i) * Math.hypot(h, r - top) / tile)
    geo.translate(x, y + h / 2, z); if (!o.air) this.body(mat, top === r ? R.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z) : R.ColliderDesc.convexHull(all(geo))!); this.heap(mat, geo, true); return this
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
  /** A shape of your own, in the places of the world. Colours at its corners are shades of that of the surface. */
  shape(mat: Mat, geo: THREE.BufferGeometry, o: { air?: boolean } = {}) {
    const R = this.g.physics.R; this.heap(mat, geo, o.air); if (!o.air) this.body(mat, R.ColliderDesc.trimesh(all(geo), geo.index ? new Uint32Array(geo.index.array) : Uint32Array.from({ length: geo.attributes.position.count }, (_, k) => k), R.TriMeshFlags.FIX_INTERNAL_EDGES)); return this
  }
  /** A window that is lit in the evening: a flat outline before the wall, by the middle of its foot, and the way it looks. */
  pane(outline: readonly (readonly [number, number])[], [x, y, z]: V3, face: number) {
    const s = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b)))).rotateY(face).translate(x, y, z); s.setAttribute('color', new THREE.BufferAttribute(this.lights.tint(s.attributes.position.count), 3)); this.lay(LIT, s, x, z)
  }
  /** A flag that waves in the wind, by the top of its pole. */
  flag(at: V3) { this.poles.push(at) }
  private readonly poles: V3[] = []
  /** What build() makes is one thing that makes way for the eye. */
  over(way: Way, build: () => void) { const outer = this.way; this.way = this.made.push(this.ways.add(way)) - 1; build(); this.way = outer }
  /** Solid, and it sounds like that. */
  private body(mat: Mat, desc: Parameters<Game['physics']['addWorld']>[0]) {
    const { sound } = MAT[mat], way = this.made[this.way], key = `${sound}${this.way}`; let e = this.owners.get(key); if (!e) { this.owners.set(key, e = this.g.add(new THREE.Object3D(), { name: sound, data: { surface: sound } })); if (way) Object.defineProperty(e, '_soft', { get: () => way.open }) } this.g.physics.owners.set(this.g.physics.addWorld(desc).handle, e)
  }
  /** Tops that lie ready, by squares. */ private readonly tops = new Map<string, [y: number, x0: number, z0: number, x1: number, z1: number][]>()
  /** Two that lie on each other at one height would flicker: whatever comes later is drawn a millimetre higher than the others there. */
  private hair({ min: a, max: b }: THREE.Box3): number {
    const edge = 0.005, cells: string[] = []; for (let i = Math.floor(a.x / 8); i <= Math.floor(b.x / 8); i++) for (let j = Math.floor(a.z / 8); j <= Math.floor(b.z / 8); j++) cells.push(`${i}|${j}`)
    const there = cells.flatMap((k) => this.tops.get(k) ?? []).filter(([y, x0, z0, x1, z1]) => Math.abs(y - b.y) < 0.02 && x0 < b.x - edge && x1 > a.x + edge && z0 < b.z - edge && z1 > a.z + edge); let up = 0; while (there.some(([y]) => Math.abs(y - b.y - up) < 0.0009)) up += 0.001
    for (const k of cells) { let l = this.tops.get(k); if (!l) this.tops.set(k, l = []); l.push([b.y + up, a.x, a.z, b.x, b.z]) } return up
  }
  /** Puts a shape to those of its surface: every corner by itself, in the colour of its stone, darker and greener where that has long stood in the grass. ours: nobody else needs it, so it is not copied first. */
  private heap(mat: Mat, geo: THREE.BufferGeometry, ours = false) {
    const { base, color, light = 1, old }: Look = MAT[mat], f = ours ? geo : geo.clone(), box = new THREE.Box3().setFromBufferAttribute(f.attributes.position as THREE.BufferAttribute), { x, z } = box.getCenter(new THREE.Vector3()), n = f.attributes.position.count, tint = new Float32Array(n * 3), own = light * (1 + (this.dice.next() - 0.5) * (old ? 0.12 : 0.05)); _c.set(color)
    const foot = this.g.terrainHeight?.(x, z) ?? 0, shade = f.attributes.color as THREE.BufferAttribute | undefined /* a shape may bring shades of its own */
    for (let i = 0; i < n; i++) { const k = old ? 1 - 0.34 * smooth(1.5, -0.3, f.attributes.position.getY(i) - foot) : 1; tint[i * 3] = _c.r * own * k * (shade?.getX(i) ?? 1); tint[i * 3 + 1] = _c.g * own * (0.25 + 0.75 * k) * (shade?.getY(i) ?? 1); tint[i * 3 + 2] = _c.b * own * k * (0.3 + 0.7 * k) * (shade?.getZ(i) ?? 1) }
    if (box.min.y < foot + 0.25 && mat !== 'flag' /* they lie on ways */) { const at = f.attributes.position, low: [number, number][] = []; for (let i = 0; i < n; i++) if (at.getY(i) < foot + 0.4) low.push([at.getX(i), at.getZ(i)]); if (low.length > 2) this.floors.push(hull(low)) }
    for (const name of Object.keys(f.attributes)) if (!['position', 'normal', 'uv'].includes(name)) f.deleteAttribute(name); f.setAttribute('color', new THREE.BufferAttribute(tint, 3)); if (!f.index) f.setIndex(Array.from({ length: n }, (_, k) => k)); this.lay(base, f.translate(0, this.hair(box), 0), x, z)
  }
  /** To those of its square, or of what makes way together. */
  private lay(base: string, f: THREE.BufferGeometry, x: number, z: number) {
    if (this.drawn) fail('Something was built on a site that is done.', 'Build all of it first, then call done().'); let h = this.heaps.get(base); if (!h) this.heaps.set(base, h = new Map())
    const key = this.way >= 0 ? `way ${this.way}` : `${Math.floor(x / SQUARE)}|${Math.floor(z / SQUARE)}`, l = h.get(key); if (l) l.push(f); else h.set(key, [f])
  }
  /** Draws what lies ready. */
  done() {
    for (const [base, squares] of this.heaps) {
      const shapes = [...squares.values()].map((l) => mergeGeometries(l)), sum = (n: (s: THREE.BufferGeometry) => number) => shapes.reduce((a, s) => a + n(s), 0), which = [...squares.keys()].map((k) => k.startsWith('way') ? this.made[+k.slice(4)] : undefined)
      const draw = (mat: THREE.Material) => { const all = new THREE.BatchedMesh(shapes.length, sum((s) => s.attributes.position.count), sum((s) => s.index!.count), mat); for (const s of shapes) all.addInstance(all.addGeometry(s)); if (which.some(Boolean)) this.ways.dress(all, which); all.name = base; this.g.scene.add(all); return all }
      if (base === LIT) this.lights.shines(draw); else { const mat = this.g.mat({ base }).clone(); mat.vertexColors = true; const all = draw(mat); all.castShadow = all.receiveShadow = true }
    } this.heaps.clear(); this.drawn = true; if (this.poles.length) this.wave()
  }
  /** All flags are one thing to draw. */
  private wave() {
    const { g, poles } = this, N = 9, W = N * poles.length, geo = new THREE.PlaneGeometry(1, 1, W - 1, 1), at = geo.attributes.position as THREE.BufferAttribute, idx: number[] = []; poles.forEach((_, f) => { for (let i = 0; i + 1 < N; i++) { const a = f * N + i; idx.push(a, a + W, a + 1, a + W, a + W + 1, a + 1) } }); geo.setIndex(idx)
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: MAT.cloth.color, side: THREE.DoubleSide, roughness: 0.9 })); mesh.frustumCulled = false; mesh.castShadow = false; g.scene.add(mesh)
    g.frame(() => { if (at.version && !poles.some(([x, y, z]) => g.render.eyes.sees(x + 0.75, y - 0.5, z, 1.6))) return /* nobody looks at any of them */; poles.forEach(([x, y, z], f) => { for (let i = 0; i < N; i++) { const u = i / (N - 1), w = Math.sin(g.time * 5 - u * 5 + f * 2) * 0.22 * u; for (const k of [0, 1]) at.setXYZ(k * W + f * N + i, x + u * 1.5, y - 0.05 - k * 0.8 * (1 - u * 0.55) - u * 0.22 + w * 0.25, z + w) } }); at.needsUpdate = true; geo.computeVertexNormals() })
  }
}
