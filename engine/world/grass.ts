// Grass and flowers. The graphics card grows every blade: it reads the ground's height, colour and grass mask, so a
// meadow costs a few draw calls and no work per blade in the game.
import { BufferAttribute, Color, DoubleSide, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Object3D, Sphere, Vector3, Vector4, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { Rng } from '../core/math'
import { hook } from '../gpu/shader'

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
  /** Grows only near water, or anywhere the mask allows. */ where?: 'meadow' | 'shore'
  /** Shines in the dark. */ glow?: number
  /** Share of the ground that grass covers where it is densest; there it reaches full height. */ cover?: number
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
const PLANTS: Record<GrassKind, (lod: number) => Piece> = {
  grass: (l) => blade([4, 2, 1, 1][l]), sprout: (l) => join(blade(l ? 1 : 2), leafAt(0.4, 0.25, 3, 0.8), leafAt(2.6, 0.35, 3, 0.8), leafAt(4.6, 0.3, 3, 0.8)),
  wheat: (l) => join(stem(0.8, 0.6, l ? 0.5 : 0.34), side('wheat'), ...(l ? [] : [leafAt(1, 0.3, 6, 0.6, 0.6), leafAt(3.6, 0.16, 6, 0.6, 0.6)])),
  reed: (l) => l > 1 ? join(blade(1), stem(1)) : join(stem(0.8), ear(2, 1.5, 0.72, 4), blade(3)),
  flower: (l) => l > 1 ? head(4, 0) : l ? join(stem(), head(5, 0.04)) : join(stem(), head(7, 0.05), leafAt(0.7, 0.3, 4, 0.9)), daisy: (l) => l > 1 ? head(4, 0) : l ? join(stem(), head(5, 0)) : join(stem(), head(8, 0.015), leafAt(2.2, 0.12, 4, 0.8)),
  tulip: (l) => l > 1 ? side('tulip') : join(stem(0.76), side('tulip'), leafAt(1, 0.05, 6, 1.3), ...(l ? [] : [leafAt(4, 0.08, 5, 1.2)])), lavender: (l) => l > 1 ? side('lavender') : join(stem(0.5), side('lavender'), ...(l ? [] : [leafAt(2, 0.06, 5, 0.5), leafAt(4.4, 0.1, 5, 0.5)])),
  bell: (l) => l > 1 ? side('bell') : join(stem(0.5), side('bell'), ...(l ? [] : [leafAt(1.2, 0.1, 6, 0.9), leafAt(3.9, 0.06, 6, 0.8)])), clover: (l) => l > 1 ? join(leafAt(0, 0.6, 5, 1.8), leafAt(2.6, 0.6, 5, 1.8)) : join(leafAt(0, 0.6, 5, 1.8), leafAt(2.1, 0.6, 5, 1.8), leafAt(4.2, 0.6, 5, 1.8), stem(), head(5, -0.05, 0.62)),
}

export interface GroundSource { uniforms: Record<string, { value: any }>; height(x: number, z: number): number; /** Half the size of the area it covers, and its middle. */ half: number; x?: number; z?: number }
interface Ring { from: number; to: number; geo: InstancedBufferGeometry; cells: InstancedBufferAttribute; n: number; mesh: Mesh }

/** One kind of plant all over the ground. */
export class GrassField {
  readonly root = new Object3D()
  private rings: Ring[] = []; readonly material: MeshLambertMaterial
  readonly uniforms: Record<string, { value: any }>
  readonly far: number
  constructor(readonly g: Game, readonly source: GroundSource, readonly o: GrassLayer) {
    const q = g.render.quality, k = Math.min(1.4, q.grass), tiny = o.kind === 'grass' || o.kind === 'wheat', tall = o.tall ?? 0.42
    const far = this.far = (tiny ? 62 + 40 * Math.min(1, k) : 34 + 26 * k) * (tall > 0.7 ? 1.25 : 1) * (q.name === 'low' ? 0.62 : 1), density = (o.density ?? (tiny ? 62 : 1.5)) * (tiny ? 0.24 + 0.76 * k : 0.4 + 0.6 * k), per = Math.max(3, Math.min(5200, Math.round(CELL * CELL * density)))
    const thin = tiny ? [1, 0.32, 0.1] : [1, 0.5, 0.22], wide = (tiny ? 1 : 0.86) * Math.sqrt(1 / (0.24 + 0.76 * Math.min(1, k))), turns = tiny ? [far * 0.16, far * 0.44] : [Math.max(9, far * 0.2), Math.max(18, far * 0.5)]
    const own = o.colors ?? PETALS[o.kind] ?? [o.tip ?? '#ffffff'], cols = own.map((c) => { const x = new Color(c); return new Vector4(x.r, x.g, x.b, 1) }); while (cols.length < 4) cols.push(cols[cols.length % own.length].clone())
    const tip = new Color(o.tip ?? '#e8f08a')
    this.uniforms = { ...source.uniforms, uBlade: { value: new Vector4(tall, (o.width ?? 0.017) * wide, o.soft ?? 1, o.patchy ?? 0) }, uTip: { value: new Vector4(tip.r, tip.g, tip.b, o.tipMix ?? 0.18) }, uRing: { value: new Vector4(turns[0], turns[1], far, tiny ? 1 : 0) }, uThin: { value: new Vector4(thin[0], thin[1], thin[2], o.patch ?? 0) }, uPetal: { value: cols }, uLeaf: { value: new Vector4(tiny ? 1.1 : 0.8, o.glow ?? 0, o.where === 'shore' ? 1 : 0, Math.max(0.02, o.cover ?? 1)) }, uHead: { value: new Vector4(...(BLOOM[o.kind] ?? [0, 0, 0, 0])) } }
    const m = this.material = new MeshLambertMaterial({ side: DoubleSide }); m.name = 'grass ' + o.kind
    hook(m, { name: 'grass', uniforms: { uGrassFar: { value: new Vector4() }, ...this.uniforms }, flags: { TINY: tiny, HEAD: HEADS.indexOf(o.kind === 'daisy' || o.kind === 'clover' ? 'flower' : o.kind) + 1, ONE_FACE: 1 }, attrs: 'aRoot: vec4f, aMore: vec2f, iCell: vec3f', vary: 'ink: vec4f\n#if HEAD\nhead: vec4f\n#endif', defs: GRASS, vertex: 'let b = grow(in.aRoot, vec4f(in.position, in.aMore.x), in.aMore.y, in.iCell); p = b.p; n = b.n; v.ink = b.ink;\n#if HEAD\nv.head = b.head;\n#endif', surface: GRASS_SURFACE, ready: 's.through = mix(vec3f(1.05), vec3f(1.15, 1.09, 0.73), smoothstep(0.0, 0.12, s.albedo.g - s.albedo.b));' })
    // Rings round the eye: where each begins, how detailed its plants are, and how many of them it needs. Only the nearest blades have joints.
    const few = (d: number) => d < turns[0] ? thin[0] + (thin[1] - thin[0]) * d / turns[0] : d < turns[1] ? thin[1] + (thin[2] - thin[1]) * (d - turns[0]) / (turns[1] - turns[0]) : thin[2]
    this.build(per, (tiny ? [[0, 0], [far * 0.06, 1], [turns[0], 2], [turns[1], 3]] : [[0, 0], [turns[0] * 0.6, 1], [turns[1], 2]]).map(([from, lod], i, l) => ({ from, to: l[i + 1]?.[0] ?? far, lod, share: Math.min(1, few(from) * 1.08) })))
  }
  private build(per: number, rings: { from: number; to: number; lod: number; share: number }[]) {
    const rng = new Rng('grass' + this.o.kind), at: number[][] = []
    // Blades grow in tufts: a jittered grid pulled towards a few centres. The first ones listed are the ones seen from afar.
    const side = Math.ceil(Math.sqrt(per)), spots: number[][] = []; for (let i = 0; i < side * side; i++) spots.push([(i % side + rng.next()) / side, (Math.floor(i / side) + rng.next()) / side])
    rng.shuffle(spots); spots.length = per
    const tufts = Array.from({ length: Math.max(1, Math.round(per / 14)) }, () => [rng.next(), rng.next(), rng.next()])
    for (const [x, z] of spots) { let b = tufts[0], d = 9; for (const t of tufts) { const e = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (e < d) { d = e; b = t } } const pull = this.o.kind === 'grass' ? 0.35 : 0.15; at.push([x + (b[0] - x) * pull, z + (b[1] - z) * pull, rng.next(), b[2]]) }
    for (const { from, to, lod, share } of rings) {
      const plant = PLANTS[this.o.kind](lod), n = Math.max(1, Math.round(per * share)), nv = plant.v.length, A = new Float32Array(n * nv * 4), V = new Float32Array(n * nv * 3), M = new Float32Array(n * nv * 2), I = new Uint32Array(n * plant.i.length)
      for (let b = 0; b < n; b++) { const p = at[b]; for (let v = 0; v < nv; v++) { const k = b * nv + v, q = plant.v[v]; A.set(p, k * 4); V[k * 3] = q[0]; V[k * 3 + 1] = q[1]; V[k * 3 + 2] = q[2]; M[k * 2] = q[3]; M[k * 2 + 1] = (b + 0.5) / per } for (let i = 0; i < plant.i.length; i++) I[b * plant.i.length + i] = plant.i[i] + b * nv }
      const geo = new InstancedBufferGeometry(); geo.setAttribute('position', new BufferAttribute(V, 3)); geo.setAttribute('aRoot', new BufferAttribute(A, 4)); geo.setAttribute('aMore', new BufferAttribute(M, 2)); geo.setIndex(new BufferAttribute(I, 1))
      const cells = new InstancedBufferAttribute(new Float32Array(2400), 3); cells.setUsage(DynamicDrawUsage); geo.setAttribute('iCell', cells); geo.instanceCount = 0
      const mesh = new Mesh(geo, this.material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = `${this.material.name} ${lod}`; mesh.userData.noCollide = mesh.userData.noRoof = true; this.root.add(mesh)
      this.rings.push({ from, to, geo, cells, n: 0, mesh })
    }
  }
  /** @internal chooses the squares of ground that need grass for these cameras */
  frame(cams: PerspectiveCamera[], frustums: Frustum[]) {
    const s = this.source, ox = s.x ?? 0, oz = s.z ?? 0, tall = this.o.tall ?? 0.42; for (const r of this.rings) r.n = 0
    const seen = cams.length > 1 ? new Set<string>() : null
    cams.forEach((cam, c) => {
      // What counts is how large a plant looks, so a long lens brings the meadow nearer. Only the ground inside the picture is searched.
      const p = cam.position, z = Math.tan(cam.fov * Math.PI / 360) / 0.57735, R = this.far / z, drop = Math.max(2, p.y - s.height(p.x, p.z) + 24); let x0 = p.x, x1 = p.x, z0 = p.z, z1 = p.z
      for (const [a, b] of CORNERS) { _v.set(a, b, 0.5).unproject(cam).sub(p).normalize(); const t = _v.y < -1e-3 ? Math.min(R, drop / -_v.y) : R, x = p.x + _v.x * t, q = p.z + _v.z * t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, q); z1 = Math.max(z1, q) }
      const i0 = Math.floor(Math.max(ox - s.half, x0) / CELL) - 1, i1 = Math.floor(Math.min(ox + s.half - 0.01, x1) / CELL) + 1, j0 = Math.floor(Math.max(oz - s.half, z0) / CELL) - 1, j1 = Math.floor(Math.min(oz + s.half - 0.01, z1) / CELL) + 1
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * CELL, q = (j + 0.5) * CELL, dx = x - p.x, dz = q - p.z; if (Math.abs(x - ox) > s.half + CELL * 0.5 || Math.abs(q - oz) > s.half + CELL * 0.5 || dx * dx + dz * dz > (R + CELL * 0.7) ** 2) continue
        const y = s.height(x, q); _s.center.set(x, y + tall * 0.5, q); _s.radius = CELL * 0.9 + tall; if (!frustums[c].intersectsSphere(_s)) continue
        const dy = y - p.y, d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - CELL * 0.7) * z; if (d > this.far) continue
        if (seen) { const k = i + ',' + j; if (seen.has(k)) continue; seen.add(k) }
        let l = 0; while (l < this.rings.length - 1 && d >= this.rings[l].to) l++; const r = this.rings[l]; if (r.n * 3 + 3 > r.cells.array.length) continue
        const a = r.cells.array as Float32Array; a[r.n * 3] = i * CELL; a[r.n * 3 + 1] = j * CELL; a[r.n * 3 + 2] = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & 7; r.n++
      }
    })
    for (const r of this.rings) { r.geo.instanceCount = r.n; r.mesh.visible = r.n > 0; r.cells.clearUpdateRanges(); r.cells.addUpdateRange(0, r.n * 3); r.cells.needsUpdate = true }
  }
  get triangles() { return this.rings.reduce((t, r) => t + r.n * r.geo.index!.count / 3, 0) }
  dispose() { for (const r of this.rings) r.geo.dispose(); this.material.dispose(); this.root.removeFromParent() }
}
const _s = new Sphere(), _v = new Vector3(), CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

const GRASS = /* wgsl */`
#include grid
#if SHINE
#include shine
#endif
struct Blade { p: vec3f, n: vec3f, ink: vec4f, head: vec4f }
/// One corner of a plant. seed: its place in the square and two numbers of its own. piece: x and z in widths, y 0..1 from the root to the tip, w whose colour it has. rank: how soon it goes as the eye moves away. cell: the corner of the square, and which way round that lies.
fn grow(seed: vec4f, piece: vec4f, rank: f32, cell: vec3f) -> Blade {
  let way = i32(cell.z); var q = seed.xy - 0.5; if ((way & 1) == 1) { q.x = -q.x; } if ((way & 2) == 2) { q.y = -q.y; } if (way > 3) { q = q.yx; }
  let xz = cell.xy + (q + 0.5) * ${CELL.toFixed(1)}; let uv = gridUv(xz); let root = vec3f(xz.x, groundY(xz), xz.y); let below = textureSampleLevel(tColor, tColorS, uv, 0); let spots = textureSampleLevel(tNoise, tNoiseS, xz * 0.017 + m.uThin.w * vec2f(0.37, 0.71), 0);
  let dist = distance(root, g.eye) * 1.7320508 / g.proj[1][1]; let k = seed.z; let r1 = fract(k * 7.31 + cell.z * 0.37); let r2 = fract(seed.w * 5.7 + k * 3.1);
  let want = select(below.a, textureSampleLevel(tMask, tMaskS, uv, 0).b * 1.4 - 0.25, m.uLeaf.z > 0.5) * mix(1.0, smoothstep(0.5, 0.62, spots.g * 0.6 + spots.r * 0.4), m.uBlade.w);
  // fewer, wider blades further off
  var few = mix(m.uThin.z, m.uThin.z * 0.6, (dist - m.uRing.y) / (m.uRing.z - m.uRing.y)); if (dist < m.uRing.x) { few = mix(m.uThin.x, m.uThin.y, dist / m.uRing.x); } else if (dist < m.uRing.y) { few = mix(m.uThin.y, m.uThin.z, (dist - m.uRing.x) / (m.uRing.y - m.uRing.x)); }
  var here = smoothstep(rank, rank + 0.1 * few, few * 1.1) * (1.0 - smoothstep(m.uRing.z * 0.62, m.uRing.z * 0.98, dist + (k - 0.5) * 9.0));
#if TINY // towards paths and bare places grass gets shorter first and thinner last
  let dense = want * (1.0 - g.cover.x * 0.3) / m.uLeaf.w; here *= smoothstep(k * 0.75, k * 0.75 + 0.22, m.uLeaf.w) * smoothstep(0.06 + k * 0.3, 0.2 + k * 0.3, dense); let size = mix(0.42, 1.0, smoothstep(0.12, 0.8, dense)) * (0.65 + 0.8 * spots.r);
#else
  here *= smoothstep(k * 0.75, k * 0.75 + 0.22, want * (1.0 - g.cover.x * 0.75)); let size = 1.0;
#endif
  var tall = m.uBlade.x * (0.62 + 0.62 * r2 * r2 + 0.2 * seed.w) * here * size * (1.0 - 0.35 * g.cover.x);
  if (tall < 0.012) { return Blade(root - vec3f(0, 0.5, 0), vec3f(0, 1, 0), vec4f(0), vec4f(0)); }
  let t = piece.y; let a = (k + seed.w * 0.6) * 6.2832; let dir = vec2f(cos(a), sin(a)); var side = vec2f(-dir.y, dir.x); let look = normalize(g.eye.xz - root.xz + 1e-4); let across = vec2f(-look.y, look.x); var soil = below.rgb;
#if TINY
  soil = mix(soil, m.uGrassFar.rgb, 0.85 * m.uGrassFar.w * (1.0 - smoothstep(0.2, 0.75, dense))); // not the brown of the path
  let wide = m.uBlade.y * (0.75 + 0.5 * r1) * (clamp(inverseSqrt(max(few, 0.05)), 1.0, 3.4) + dist * 0.012); let lean = 0.18 + 0.5 * r1;
  side = normalize(side + across * sign(dot(side, across) + 1e-4) * 0.9); // blades turn a little towards the eye so none is seen edge on
#else
  let wide = m.uBlade.y * (0.75 + 0.5 * r1) * min(1.4, inverseSqrt(max(few, 0.1))) * (1.0 + dist * 0.012) * smoothstep(0.0, 0.7, here); let lean = (0.18 + 0.5 * r1) * 0.3;
#endif
  // gusts roll over the field as waves
  let wave = smoothstep(0.34, 0.72, textureSampleLevel(tNoise, tNoiseS, xz * 0.0085 - g.wind.xy * g.time * 0.021 * (0.6 + 0.4 * g.wind.w), 0).r); let flut = sin(g.time * (4.0 + 2.0 * r1) + k * 40.0 + dot(xz, g.wind.xy) * 0.8) * 0.09;
  var bend = dir * lean + g.wind.xy * (0.12 + 0.72 * wave + flut) * g.wind.z * m.uBlade.z;
  for (var i = 0; i < 4; i++) { let r = g.push[i].w; let d = root - g.push[i].xyz; let l = length(d.xz); if (r > 0.0 && l < r && abs(d.y) < r + 1.2) { let w = 1.0 - l / r; bend += d.xz / max(l, 0.05) * w * 2.6; tall *= 1.0 - 0.45 * w; } }
  var b = length(bend); bend *= min(1.0, 1.25 / max(b, 1e-3)); b = min(b, 1.25);
  let stalk = root + vec3f(bend.x * t * t, t * (1.0 - 0.34 * b * b * t), bend.y * t * t) * tall; var p = stalk + vec3f(side.x, 0, side.y) * piece.x * wide; let gn = groundN(uv); var head = vec4f(0);
#if !TINY
  p += vec3f(dir.x, 0, dir.y) * piece.z * wide;
#if !HEAD
  if (piece.w > 0.9) { let z = piece.z * wide * (0.75 + 0.5 * r2); p += vec3f(-dir.x * 0.24, 0.62, -dir.y * 0.24) * z; }
#endif
#endif
  var n = normalize(gn + vec3f(side.x * piece.x * 0.35 + bend.x * 0.35 * t + side.y * 0.12, 0.25, side.y * piece.x * 0.35 + bend.y * 0.35 * t - side.x * 0.12));
#if HEAD
  let to = g.eye - root; let high = atan2(to.y, length(to.xz));
#endif
#if HEAD == 1 // open flowers turn their faces up and a little towards the eye
  if (piece.w > 3.5) {
    head = vec4f(piece.xz / ${HEAD.toFixed(1)}, fract(r1 * 7.7 + k), 1); let ahead = normalize(look * 0.85 + dir * 0.75); let turned = (1.5708 - high) * (0.42 + 0.3 * r2); let c = cos(turned); let s = sin(turned);
    p = stalk + vec3f(-ahead.y * piece.x + ahead.x * piece.z * c, -piece.z * s, ahead.x * piece.x + ahead.y * piece.z * c) * wide; n = normalize(vec3f(ahead.x * s, c, ahead.y * s) + gn * 0.4);
  }
#elif HEAD
  if (piece.w > 4.5) {
    head = vec4f(piece.x / m.uHead.y, (t - m.uHead.z) / (1.06 - m.uHead.z), fract(r1 * 7.7 + k), 1); let back = max(0.0, high) * 0.6; let l = head.y * (1.06 - m.uHead.z) * tall; let s = look * l * sin(back); p = stalk + vec3f(across.x * piece.x * wide - s.x, l * (cos(back) - 1.0), across.y * piece.x * wide - s.y); let f = look * 0.6 + across * head.x * 0.9; n = normalize(vec3f(f.x, 0.55, f.y));
  }
#endif
  var green = soil * mix(0.42, 1.32, smoothstep(0.0, 0.95, t)) * (0.86 + 0.28 * r2); green = mix(green, m.uTip.rgb * (0.5 + dot(soil, vec3f(0.6))), m.uTip.a * t * t); green *= 1.0 + 0.22 * wave * t * g.wind.z; green = mix(green, soil, smoothstep(m.uRing.z * 0.35, m.uRing.z * 0.9, dist) * 0.75);
  let own = step(0.5, piece.w); let petal = m.uPetal[i32(fract(r1 * 3.7 + spots.b) * 3.999)].rgb * (0.82 + 0.3 * r2) * select(1.0, mix(0.42, 0.85, t), piece.w < 0.9);
  var ink = mix(green, petal, own); ink = mix(ink, ink * 1.05 + vec3f(0.05, 0.07, 0.07) * smoothstep(0.15, 1.0, t), g.cover.y); ink = mix(ink, vec3f(0.84, 0.89, 0.96), smoothstep(0.0, 0.6, g.cover.x) * max(smoothstep(0.1, 0.9, t + (r1 - 0.5) * 0.7) * 0.85, smoothstep(m.uRing.z * 0.25, m.uRing.z * 0.8, dist) * 0.9));
  var glow = own * (m.uLeaf.y + 0.1);
#if SHINE
  let sh = shineAt(uv); let sl = max(sh.r, max(sh.g, sh.b)); if (sl > 0.002) { ink = mix(ink, (ink * 1.5 + 0.015) * sh / sl, min(0.75, sl)); glow += sl * (0.55 + 0.45 * t); }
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
const GRASS_SURFACE = /* wgsl */`
  s.albedo = v.ink.rgb;
#if HEAD
  { let px = fwidth(length(v.head.xy)); if (v.head.w > 0.5) { let c = bloom(v.head.xy, v.head.z, s.albedo, px); if (c.a < 0.0) { discard; } s.albedo = c.rgb; } }
#endif
  s.glow = s.albedo * mix(vec3f(1), s.albedo, 0.7) * v.ink.a; s.leaf = m.uLeaf.x; s.normal = normalize(v.face); spot.flat = s.normal;`
/** While modules move to WebGPU: the old name, for those whose shaders are not translated yet. The last of them takes this away. */
export const LEAF_LIGHT = ''
