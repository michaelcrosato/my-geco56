// Grass and flowers. The graphics card grows every blade: it reads the ground's height, colour and grass mask, so a
// meadow costs a few draw calls and no work per blade in the game.
import { BufferAttribute, Color, DoubleSide, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Object3D, ShaderChunk, Sphere, Vector4, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { Rng } from '../core/math'
import { GLOBALS } from '../render/chunks'
import { GRID_GLSL } from './terrain'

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
}
const CELL = 6
/** What a leaf does with light: soft on the lit side, glowing through on the other. Replaces three's Lambert part. */
export const LEAF_LIGHT = ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', /* glsl */`
	float leafWrap = saturate( dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 ); dotNL = gStyle.x > 0.0 ? dotNL : mix( dotNL, leafWrap * leafWrap, 0.65 );
	float leafThrough = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 ) * uLeaf.x + ( 1.0 - dotNL ) * 0.12 * uLeaf.x;
	reflectedLight.directDiffuse += leafThrough * directLight.color * BRDF_Lambert( material.diffuseColor * mix( vec3( 1.05 ), vec3( 1.15, 1.09, 0.73 ), smoothstep( 0.0, 0.12, material.diffuseColor.g - material.diffuseColor.b ) ) );
	vec3 irradiance = dotNL * directLight.color;`)

/** One plant as triangles: up is 0..1, x and z are in widths. Colour 0 is the ground's own green, 1 the plant's own colour. */
interface Piece { v: number[][]; i: number[] }
const blade = (seg: number): Piece => { const v: number[][] = [], i: number[] = []; for (let s = 0; s < seg; s++) { const t = s / seg, w = 1 - t * t * 0.75; v.push([-w, t, 0, 0], [w, t, 0, 0]); if (s) { const a = (s - 1) * 2; i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } } v.push([0, 1, 0, 0]); const a = (seg - 1) * 2; i.push(a, a + 1, a + 2); return { v, i } }
const join = (...p: Piece[]): Piece => { const o: Piece = { v: [], i: [] }; for (const q of p) { const b = o.v.length; o.v.push(...q.v); o.i.push(...q.i.map((x) => x + b)) } return o }
/** An open flower at the top of the stem: broad petals round a small heart. */
const petals = (n: number, r: number, cup: number, y = 1, heart = 0.3): Piece => { const v: number[][] = [[0, y - 0.02, 0, 1.3]], i: number[] = [], rise = (q: number) => y + cup * 0.012 * q; for (let k = 0; k < n; k++) for (const [o, q] of [[0, 0.42], [0.28, 0.98], [0.72, 0.98]]) { const a = (k + o) / n * 6.283; v.push([Math.cos(a) * r * q, rise(q * q * 4), Math.sin(a) * r * q, q < 0.5 ? 1.25 : 1]) } for (let k = 0; k < n; k++) { const a = 1 + k * 3, c = 1 + (k + 1) % n * 3; i.push(0, a, a + 1, 0, a + 1, a + 2, 0, a + 2, c) } if (heart) { const b = v.length; v.push([0, y + 0.035, 0, 2]); for (let k = 0; k < 5; k++) v.push([Math.cos(k * 1.257) * r * heart, y + 0.012, Math.sin(k * 1.257) * r * heart, 2]); for (let k = 0; k < 5; k++) i.push(b, b + 1 + k, b + 1 + (k + 1) % 5) } return { v, i } }
/** Little bells hanging round the stem. */
const bells = (n: number, r: number, from: number): Piece => { const v: number[][] = [], i: number[] = []; for (let k = 0; k < n; k++) { const a = k * 2.4, y = from + (1 - from) * k / Math.max(1, n - 1), c = Math.cos(a) * r * 0.75, d = Math.sin(a) * r * 0.75, b = v.length; v.push([c, y, d, 1.2]); for (let s = 0; s < 4; s++) v.push([c + Math.cos(s * 1.571) * r * 0.6, y - 0.13, d + Math.sin(s * 1.571) * r * 0.6, 1]); for (let s = 0; s < 4; s++) i.push(b, b + 1 + s, b + 1 + (s + 1) % 4) } return { v, i } }
const ear = (rings: number, r: number, from: number, sides = 3): Piece => { const v: number[][] = [], i: number[] = []; for (let k = 0; k <= rings; k++) { const t = k / rings, w = r * Math.sin(Math.PI * (0.12 + t * 0.86)); for (let s = 0; s < sides; s++) { const a = s / sides * 6.283 + k * 0.6; v.push([Math.cos(a) * w, from + (1 - from) * t, Math.sin(a) * w, 1]) } } for (let k = 0; k < rings; k++) for (let s = 0; s < sides; s++) { const a = k * sides + s, b = k * sides + (s + 1) % sides; i.push(a, b, a + sides, a + sides, b, b + sides) } return { v, i } }
/** Florets in rings up a spike. */
const spike = (rings: number, r: number, from: number): Piece => { const v: number[][] = [], i: number[] = []; for (let k = 0; k <= rings; k++) { const t = k / rings, w = r * (1 - t * 0.7) * (k % 2 ? 1 : 0.5) * (k === rings ? 0 : 1); for (let s = 0; s < 4; s++) v.push([Math.cos(s * 1.571 + k * 0.5) * w, from + (1 - from) * t, Math.sin(s * 1.571 + k * 0.5) * w, k % 2 ? 1 : 1.2]) } for (let k = 0; k < rings; k++) for (let s = 0; s < 4; s++) { const a = k * 4 + s, b = k * 4 + (s + 1) % 4; i.push(a, b, a + 4, a + 4, b, b + 4) } return { v, i } }
/** The closed cup of a tulip with pointed petals. */
const cup = (r: number, from: number, sides = 6): Piece => { const v: number[][] = [], i: number[] = [], h = 1 - from; for (let s = 0; s < sides; s++) { const a = s / sides * 6.283, c = Math.cos(a), d = Math.sin(a), tip = s % 2 === 0; v.push([c * r * 0.3, from, d * r * 0.3, 1.25], [c * r, from + h * 0.42, d * r, tip ? 1 : 1.12], [c * r * (tip ? 0.72 : 0.62), from + h * (tip ? 1.04 : 0.78), d * r * (tip ? 0.72 : 0.62), tip ? 1 : 1.2]) } for (let s = 0; s < sides; s++) { const a = s * 3, b = (s + 1) % sides * 3; i.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2) } return { v, i } }
const stem = (top = 1): Piece => ({ v: [[-0.35, 0, 0, 0], [0.35, 0, 0, 0], [0, top, 0, 0]], i: [0, 1, 2] })
const leafAt = (a: number, y: number, l: number, w: number): Piece => { const c = Math.cos(a), s = Math.sin(a); return { v: [[0, y, 0, 0], [c * l * 0.5 - s * w, y + 0.12, s * l * 0.5 + c * w, 0], [c * l * 0.5 + s * w, y + 0.12, s * l * 0.5 - c * w, 0], [c * l, y + 0.1, s * l, 0]], i: [0, 1, 2, 2, 1, 3] } }
/** From afar a flower is two coloured triangles on a stalk. */
const dot2 = (w: number, from: number, to = 1): Piece => ({ v: [[-w, from, 0, 1], [w, from, 0, 1], [0, to, 0, 1], [0, from, -w, 1], [0, from, w, 1], [0, to, 0, 1]], i: [0, 1, 2, 3, 4, 5] })
const PLANTS: Record<GrassKind, (lod: number) => Piece> = {
  grass: (l) => blade([4, 2, 1][l]), sprout: (l) => join(blade(l ? 1 : 2), leafAt(0.4, 0.25, 3, 0.8), leafAt(2.6, 0.35, 3, 0.8), leafAt(4.6, 0.3, 3, 0.8)),
  wheat: (l) => l ? join(stem(0.8), { v: [[-0.9, 0.7, 0, 1], [0.9, 0.7, 0, 1], [0, 1, 0, 1]], i: [0, 1, 2] }) : join(stem(0.78), ear(l ? 1 : 2, 1.25, 0.7), leafAt(1, 0.3, 6, 0.7)),
  reed: (l) => l > 1 ? join(blade(1), stem(1)) : join(stem(0.8), ear(2, 1.5, 0.72, 4), blade(3)),
  flower: (l) => l ? join(stem(), petals(l > 1 ? 2 : 4, 4.6, 2, 1, 0)) : join(stem(), petals(5, 4.4, 3), leafAt(0.7, 0.3, 4, 0.9)), daisy: (l) => l ? join(stem(), petals(l > 1 ? 2 : 4, 4.4, 0, 1, 0)) : join(stem(), petals(8, 4.2, 0, 1, 0.34)), tulip: (l) => l > 1 ? join(stem(0.8), dot2(3, 0.7)) : join(stem(0.78), cup(3.1, 0.72, l ? 4 : 6), leafAt(1, 0.05, 6, 1.3), leafAt(4, 0.08, 5, 1.2)),
  lavender: (l) => l ? join(stem(0.55), dot2(1.5, 0.42)) : join(stem(0.55), spike(7, 1.7, 0.36)), bell: (l) => l ? join(stem(), bells(l > 1 ? 1 : 3, 3.4, 0.66)) : join(stem(), bells(6, 2.6, 0.52), leafAt(1.2, 0.1, 6, 0.9)), clover: () => join(leafAt(0, 0.8, 5, 1.8), leafAt(2.1, 0.8, 5, 1.8), leafAt(4.2, 0.8, 5, 1.8), stem(0.8)),
}

export interface GroundSource { uniforms: Record<string, { value: any }>; height(x: number, z: number): number; /** Half the size of the area it covers, and its middle. */ half: number; x?: number; z?: number }
interface Ring { from: number; to: number; geo: InstancedBufferGeometry; cells: InstancedBufferAttribute; n: number; mesh: Mesh }

/** One kind of plant all over the ground. */
export class GrassField {
  readonly root = new Object3D()
  private rings: Ring[] = []; private material: MeshLambertMaterial
  readonly uniforms: Record<string, { value: any }>
  readonly far: number
  constructor(readonly g: Game, readonly source: GroundSource, readonly o: GrassLayer) {
    const q = g.render.quality, k = Math.min(1.4, q.grass), tiny = o.kind === 'grass' || o.kind === 'wheat', tall = o.tall ?? 0.42
    const far = this.far = (tiny ? 62 + 40 * Math.min(1, k) : 34 + 26 * k) * (tall > 0.7 ? 1.25 : 1) * (q.name === 'low' ? 0.62 : 1), density = (o.density ?? (tiny ? 62 : 1.5)) * (tiny ? 0.18 + 0.82 * k : 0.4 + 0.6 * k), per = Math.max(3, Math.min(5200, Math.round(CELL * CELL * density)))
    const thin = tiny ? [1, 0.32, 0.1] : [1, 0.5, 0.22], wide = Math.sqrt(1 / (0.18 + 0.82 * Math.min(1, k))), cuts = tiny ? [0, far * 0.16, far * 0.44, far] : [0, far * 0.2, far * 0.5, far]
    const own = o.colors ?? PETALS[o.kind] ?? [o.tip ?? '#ffffff'], cols = own.map((c) => { const x = new Color(c); return new Vector4(x.r, x.g, x.b, 1) }); while (cols.length < 4) cols.push(cols[cols.length % own.length].clone())
    const tip = new Color(o.tip ?? '#e8f08a')
    this.uniforms = { ...source.uniforms, uBlade: { value: new Vector4(tall, (o.width ?? 0.017) * wide, o.soft ?? 1, o.patchy ?? 0) }, uTip: { value: new Vector4(tip.r, tip.g, tip.b, o.tipMix ?? 0.18) }, uRing: { value: new Vector4(cuts[1], cuts[2], far, tiny ? 1 : 0) }, uThin: { value: new Vector4(thin[0], thin[1], thin[2], o.patch ?? 0) }, uPetal: { value: cols }, uLeaf: { value: new Vector4(tiny ? 1.1 : 0.8, o.glow ?? 0, o.where === 'shore' ? 1 : 0, 0) } }
    const m = this.material = new MeshLambertMaterial({ side: DoubleSide }); m.name = 'grass ' + o.kind
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, GLOBALS, this.uniforms); s.uniforms.gTint = { value: new Vector4(0, 0, 0, 0) }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GRASS_PARS).replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n' + GRASS_VERT)
        .replace('#include <beginnormal_vertex>', 'growBlade(); vec3 objectNormal = gBladeN;').replace('#include <begin_vertex>', 'vec3 transformed = gBladeP;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vInk; uniform vec4 uLeaf;').replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT)
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vInk.rgb; totalEmissiveRadiance += vInk.rgb * vInk.a;')
        .replace('float faceDirection', 'float unusedFace').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
    }
    m.customProgramCacheKey = () => 'geco-grass'
    this.build(per, thin, cuts)
  }
  private build(per: number, thin: number[], cuts: number[]) {
    const rng = new Rng('grass' + this.o.kind), at: number[][] = []
    // Blades grow in tufts: a jittered grid pulled towards a few centres. The first ones listed are the ones seen from afar.
    const side = Math.ceil(Math.sqrt(per)), spots: number[][] = []; for (let i = 0; i < side * side; i++) spots.push([(i % side + rng.next()) / side, (Math.floor(i / side) + rng.next()) / side])
    rng.shuffle(spots); spots.length = per
    const tufts = Array.from({ length: Math.max(1, Math.round(per / 14)) }, () => [rng.next(), rng.next(), rng.next()])
    for (const [x, z] of spots) { let b = tufts[0], d = 9; for (const t of tufts) { const e = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (e < d) { d = e; b = t } } const pull = this.o.kind === 'grass' ? 0.35 : 0.15; at.push([x + (b[0] - x) * pull, z + (b[1] - z) * pull, rng.next(), b[2]]) }
    for (let l = 0; l < 3; l++) {
      const plant = PLANTS[this.o.kind](l), n = Math.max(1, Math.round(per * thin[l])), nv = plant.v.length, A = new Float32Array(n * nv * 4), V = new Float32Array(n * nv * 4), R = new Float32Array(n * nv), I = new Uint32Array(n * plant.i.length)
      for (let b = 0; b < n; b++) { const p = at[b]; for (let v = 0; v < nv; v++) { const k = b * nv + v; A[k * 4] = p[0]; A[k * 4 + 1] = p[1]; A[k * 4 + 2] = p[2]; A[k * 4 + 3] = p[3]; V.set(plant.v[v], k * 4); R[k] = (b + 0.5) / per } for (let i = 0; i < plant.i.length; i++) I[b * plant.i.length + i] = plant.i[i] + b * nv }
      const geo = new InstancedBufferGeometry(); geo.setAttribute('aRoot', new BufferAttribute(A, 4)); geo.setAttribute('aPart', new BufferAttribute(V, 4)); geo.setAttribute('aRank', new BufferAttribute(R, 1)); geo.setIndex(new BufferAttribute(I, 1))
      geo.setAttribute('position', new BufferAttribute(new Float32Array(n * nv * 3), 3)); geo.setAttribute('normal', geo.attributes.position)
      const cells = new InstancedBufferAttribute(new Float32Array(2400), 3); cells.setUsage(DynamicDrawUsage); geo.setAttribute('iCell', cells); geo.instanceCount = 0
      const mesh = new Mesh(geo, this.material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = `${this.material.name} ${l}`; mesh.userData.noCollide = mesh.userData.noRoof = true; this.root.add(mesh)
      this.rings.push({ from: cuts[l], to: cuts[l + 1], geo, cells, n: 0, mesh })
    }
  }
  /** @internal chooses the squares of ground that need grass for these cameras */
  frame(cams: PerspectiveCamera[], frustums: Frustum[]) {
    const s = this.source, ox = s.x ?? 0, oz = s.z ?? 0, tall = this.o.tall ?? 0.42; for (const r of this.rings) r.n = 0
    const seen = cams.length > 1 ? new Set<string>() : null
    cams.forEach((cam, c) => {
      const p = cam.position, R = this.far, i0 = Math.floor(Math.max(ox - s.half, p.x - R) / CELL), i1 = Math.floor(Math.min(ox + s.half - 0.01, p.x + R) / CELL), j0 = Math.floor(Math.max(oz - s.half, p.z - R) / CELL), j1 = Math.floor(Math.min(oz + s.half - 0.01, p.z + R) / CELL)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, dx = x - p.x, dz = z - p.z, flat = Math.sqrt(dx * dx + dz * dz); if (flat > R + CELL * 0.7) continue
        const y = s.height(x, z); _s.center.set(x, y + tall * 0.5, z); _s.radius = CELL * 0.9 + tall; if (!frustums[c].intersectsSphere(_s)) continue
        const dy = y - p.y, d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - CELL * 0.7); if (d > R) continue
        if (seen) { const k = i + ',' + j; if (seen.has(k)) continue; seen.add(k) }
        const r = this.rings[d < this.rings[0].to ? 0 : d < this.rings[1].to ? 1 : 2]; if (r.n * 3 + 3 > r.cells.array.length) continue
        const a = r.cells.array as Float32Array; a[r.n * 3] = i * CELL; a[r.n * 3 + 1] = j * CELL; a[r.n * 3 + 2] = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & 7; r.n++
      }
    })
    for (const r of this.rings) { r.geo.instanceCount = r.n; r.mesh.visible = r.n > 0; r.cells.clearUpdateRanges(); r.cells.addUpdateRange(0, r.n * 3); r.cells.needsUpdate = true }
  }
  get triangles() { return this.rings.reduce((t, r) => t + r.n * r.geo.index!.count / 3, 0) }
  dispose() { for (const r of this.rings) r.geo.dispose(); this.material.dispose(); this.root.removeFromParent() }
}
const _s = new Sphere()

const GRASS_PARS = GRID_GLSL + /* glsl */`
uniform sampler2D tColor; uniform sampler2D tNoise; uniform vec4 uBlade; uniform vec4 uTip; uniform vec4 uRing; uniform vec4 uThin; uniform vec4 uPetal[4]; uniform vec4 uLeaf; uniform vec4 gCover;
attribute vec4 aRoot; attribute vec4 aPart; attribute float aRank; attribute vec3 iCell; varying vec4 vInk; vec3 gBladeP; vec3 gBladeN;
`
const GRASS_VERT = /* glsl */`
void growBlade() {
  vec2 q = aRoot.xy - 0.5; float f = iCell.z; if ( mod( f, 2.0 ) > 0.5 ) q.x = -q.x; if ( mod( floor( f * 0.5 ), 2.0 ) > 0.5 ) q.y = -q.y; if ( f > 3.5 ) q = q.yx;
  vec2 xz = iCell.xy + ( q + 0.5 ) * ${CELL.toFixed(1)}; vec2 uv = gridUv( xz ); vec4 col = texture2D( tColor, uv ); vec3 root = vec3( xz.x, groundY( xz ), xz.y );
  float dist = distance( root, cameraPosition ), r1 = fract( aRoot.z * 7.31 + f * 0.37 ), r2 = fract( aRoot.w * 5.7 + aRoot.z * 3.1 ), k = aRoot.z;
  vec4 spots = texture2D( tNoise, xz * 0.017 + uThin.w * vec2( 0.37, 0.71 ) );
  float want = uLeaf.z > 0.5 ? texture2D( tMask, uv ).b * 1.4 - 0.25 : col.a; float patchy = smoothstep( 0.5, 0.62, spots.g * 0.6 + spots.r * 0.4 ); want *= mix( 1.0, patchy, uBlade.w ) * ( 1.0 - gCover.x * ( uRing.w > 0.5 ? 0.3 : 0.75 ) );
  /* fewer, wider blades further off */
  float few = dist < uRing.x ? mix( uThin.x, uThin.y, dist / uRing.x ) : dist < uRing.y ? mix( uThin.y, uThin.z, ( dist - uRing.x ) / ( uRing.y - uRing.x ) ) : mix( uThin.z, uThin.z * 0.6, ( dist - uRing.y ) / ( uRing.z - uRing.y ) );
  float grow = smoothstep( aRank, aRank + 0.1 * few, few * 1.1 ) * ( 1.0 - smoothstep( uRing.z * 0.62, uRing.z * 0.98, dist + ( k - 0.5 ) * 9.0 ) ) * smoothstep( k * 0.75, k * 0.75 + 0.22, want );
  float tall = uBlade.x * ( 0.62 + 0.62 * r2 * r2 + 0.2 * aRoot.w ) * grow * mix( 1.0, 0.65 + 0.8 * spots.r, uRing.w ) * ( 1.0 - 0.35 * gCover.x );
  if ( tall < 0.012 ) { gBladeP = vec3( root.x, root.y - 0.5, root.z ); gBladeN = vec3( 0.0, 1.0, 0.0 ); vInk = vec4( 0.0 ); return; }
  float t = aPart.y, wide = uBlade.y * ( 0.75 + 0.5 * r1 ) * ( uRing.w > 0.5 ? clamp( inversesqrt( max( few, 0.05 ) ), 1.0, 3.4 ) + dist * 0.012 : inversesqrt( max( few, 0.1 ) ) * ( 1.0 + dist * 0.012 ) );
  float a = ( k + aRoot.w * 0.6 ) * 6.2832; vec2 dir = vec2( cos( a ), sin( a ) ), side = vec2( -dir.y, dir.x );
  /* blades turn a little towards the eye so none is seen edge on */
  vec2 look = normalize( cameraPosition.xz - root.xz + 1e-4 ), across = vec2( -look.y, look.x ); if ( uRing.w > 0.5 ) side = normalize( side + across * sign( dot( side, across ) + 1e-4 ) * 0.9 );
  float lean = ( 0.18 + 0.5 * r1 ) * ( uRing.w > 0.5 ? 1.0 : 0.3 );
  /* gusts roll over the field as waves */
  vec2 wd = gWind.xy; float gust = texture2D( tNoise, xz * 0.0085 - wd * gTime * 0.021 * ( 0.6 + 0.4 * gWind.w ) ).r, wave = smoothstep( 0.34, 0.72, gust ); float flut = sin( gTime * ( 4.0 + 2.0 * r1 ) + k * 40.0 + dot( xz, wd ) * 0.8 ) * 0.09;
  vec2 bend = dir * lean + wd * ( 0.12 + 0.72 * wave + flut ) * gWind.z * uBlade.z;
  for ( int i = 0; i < 4; i ++ ) { float r = gPush[ i ].w; vec3 d = root - gPush[ i ].xyz; float l = length( d.xz ); if ( r > 0.0 && l < r && abs( d.y ) < r + 1.2 ) { float w = 1.0 - l / r; bend += d.xz / max( l, 0.05 ) * w * 2.6; tall *= 1.0 - 0.45 * w; } }
  float b = length( bend ); bend *= min( 1.0, 1.25 / max( b, 1e-3 ) ); b = min( b, 1.25 );
  float reach = t * t * tall, up = t * tall * ( 1.0 - 0.34 * b * b * t );
  vec3 p = root + vec3( bend.x * reach, up, bend.y * reach );
  p.xz += uRing.w > 0.5 ? side * aPart.x * wide : ( side * aPart.x + dir * aPart.z ) * wide;
  if ( uRing.w < 0.5 && aPart.w > 0.9 ) { float z = aPart.z * wide * ( 0.75 + 0.5 * r2 ); p.y += z * 0.62; p.xz -= dir * z * 0.24; }
  vec3 gn = groundN( uv ); vec2 face = vec2( side.y, -side.x );
  gBladeN = normalize( gn * 1.0 + vec3( side.x * aPart.x * 0.35 + bend.x * 0.35 * t, 0.25, side.y * aPart.x * 0.35 + bend.y * 0.35 * t ) + vec3( face.x, 0.0, face.y ) * 0.12 );
  gBladeP = p;
  float own = aPart.w; vec3 green = col.rgb * mix( 0.42, 1.32, smoothstep( 0.0, 0.95, t ) ) * ( 0.86 + 0.28 * r2 ); green = mix( green, uTip.rgb * ( 0.5 + dot( col.rgb, vec3( 0.6 ) ) ), uTip.a * t * t ); green *= 1.0 + 0.22 * wave * t * gWind.z;
  green = mix( green, col.rgb, smoothstep( uRing.z * 0.35, uRing.z * 0.9, dist ) * 0.75 );
  vec3 petal = uPetal[ int( floor( fract( r1 * 3.7 + spots.b ) * 3.999 ) ) ].rgb * ( 0.82 + 0.3 * r2 ); if ( own > 1.01 ) petal = own > 1.8 ? vec3( 1.0, 0.62, 0.08 ) : petal * mix( 1.0, 0.55, ( own - 1.0 ) * 2.5 );
  vec3 ink = mix( green, petal, step( 0.5, own ) ); ink = mix( ink, ink * 1.05 + vec3( 0.05, 0.07, 0.07 ) * smoothstep( 0.15, 1.0, t ), gCover.y ); ink = mix( ink, vec3( 0.84, 0.89, 0.96 ), smoothstep( 0.0, 0.6, gCover.x ) * max( smoothstep( 0.1, 0.9, t + ( r1 - 0.5 ) * 0.7 ) * 0.85, smoothstep( uRing.z * 0.25, uRing.z * 0.8, dist ) * 0.9 ) );
  vInk = vec4( ink, step( 0.5, own ) * ( uLeaf.y + 0.1 ) );
}
`
