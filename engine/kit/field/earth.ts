// The earth of a field: furrows, hills and clods that rise where somebody digs, darken where it is wet and dry from their backs down.
// What each square is like stands in a small picture; the card makes the shape of it, so a stroke of the hoe costs a few bytes.
import { BufferAttribute, BufferGeometry, Color, DataTexture, InstancedMesh, LinearFilter, Matrix4, MeshStandardMaterial, Quaternion, RGBAFormat, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import { toColor, type Tint } from '../../core/math'
import { hook, type Hook } from '../../gpu/shader'
import { worldNoise } from '../../world/bake'
import { paintLayers } from '../../world/ground'

export interface EarthSpec {
  /** Its middle, on the ground. */ at: Vector3; yaw: number
  /** Metres across a square. */ cell: number; cols: number; rows: number
  /** Furrows go along the columns, and not along the rows. */ across: boolean
  /** All of it is earth, as in a bed with a frame; else the ground shows where nobody has dug. */ bed: boolean
  /** Colour of the dry earth. */ color?: Tint
}
/** Furrows to a square. */
const FURROWS = 2
/** Seconds until earth is turned, soaked, dried again and heaped up. */
const TURN = 0.32, SOAK = 0.9, DRY = 5, HEAP = 0.4

const EARTH: Hook = {
  name: 'earth', flags: { CUTS: 1 },
  defs: /* wgsl */`#include maths
/// A place in the field, counted in squares from its corner.
fn plotAt(at: vec3f) -> vec2f { let d = at.xz - m.uAt.xy; return vec2f(d.x * m.uAt.z - d.y * m.uAt.w, d.x * m.uAt.w + d.y * m.uAt.z) / m.uPlot.x; }
/// here: how much of it is earth that was dug, wet: 0 dry to 1 soaked, high: metres above the ground, back: 0 in a furrow, 1 on its back.
struct Earth { here: f32, wet: f32, high: f32, back: f32 }
fn earthAt(at: vec3f) -> Earth {
  let q = plotAt(at); let n = textureSampleLevel(tNoise, tNoiseS, at.xz * 0.21, 0.0); let fine = textureSampleLevel(tNoise, tNoiseS, at.xz * 0.9, 0.0);
  let s = textureSampleLevel(tPlot, tPlotS, (q + (n.rg - 0.5) * 0.42 + (fine.rg - 0.5) * 0.16 + 1.0) / (m.uPlot.yz + 2.0), 0.0); var e: Earth;
  e.here = smoothstep(0.3, 0.64, s.r + (fine.g - 0.5) * 0.3); let along = select(q.y, q.x, m.uPlot.w > 0.5);
  let ridge = 0.5 - 0.5 * cos(6.28318 * (along * ${FURROWS}.0 + (n.r - 0.5) * 0.5)); let c = length(fract(q) - 0.5 + (fine.rg - 0.5) * 0.09); let hill = smoothstep(0.5, 0.2, c) * (1.0 - 0.3 * smoothstep(0.17, 0.05, c));
  e.back = mix(ridge * sqrt(ridge), hill, s.b); e.wet = s.g; e.high = 0.014 + e.here * (0.012 + 0.076 * e.back + 0.05 * (fine.r - 0.42) + 0.03 * (n.g - 0.5)); return e;
}`,
  world: 'let e = earthAt(w); w.y += e.high;',
  surface: /* wgsl */`
    let at = v.at; let e = earthAt(at); let n = textureSample(tNoise, tNoiseS, at.xz * 0.21); let fine = textureSample(tNoise, tNoiseS, at.xz * 1.7);
#if BED
    let turned = e.here;
#else
    let turned = 1.0; let crumbs = e.here - 0.52 + (fine.b - 0.32) * 1.3 * smoothstep(0.7, 0.4, e.here) * smoothstep(0.02, 0.2, e.here); if (crumbs < 0.0) { discard; } // around it lie crumbs, ever fewer
#endif
    let q = at.xz * 0.62; let far = mat2x2f(0.31, -0.21, 0.21, 0.31) * q + 0.4; let big = smoothstep(0.35, 0.65, n.g) * 0.5;
    var a = mix(textureSample(tSoilA, tSoilAS, q, 0), textureSample(tSoilA, tSoilAS, far, 0), big); var b = mix(textureSample(tSoilB, tSoilBS, q, 0), textureSample(tSoilB, tSoilBS, far, 0), big);
#if BED
    a = mix(textureSample(tSoilA, tSoilAS, q * 0.7, 1), a, turned); b = mix(textureSample(tSoilB, tSoilBS, q * 0.7, 1), b, turned);
#endif
    // Its backs dry first, and between two squares the wet ends raggedly.
    let wet = smoothstep(0.12, 0.62, e.wet * 1.25 - e.back * 0.3 * (1.0 - e.wet) + (n.r - 0.5) * 0.35 + (fine.g - 0.5) * 0.22) * smoothstep(0.0, 0.1, e.wet);
    let k = 0.025; let dx = earthAt(at + vec3f(k, 0, 0)).high - e.high; let dz = earthAt(at + vec3f(0, 0, k)).high - e.high; let N = normalize(vec3f(-dx / k, 1.0, -dz / k));
    let pool = smoothstep(0.8, 1.0, e.wet) * smoothstep(0.16, 0.03, e.back) * smoothstep(0.55, 0.35, fine.r); // just watered, it stands in the furrows
    let dents = (b.xy * 2.0 - 1.0) * (1.15 - 0.5 * wet) * (1.0 - pool); s.normal = normalize(N + vec3f(dents.x, 0, dents.y)); spot.flat = N;
    // Earth of its own colour takes light and dark from the painting, and nothing of its brown.
    var c = a.rgb * a.rgb; c = mix(c, vec3f(lum(c)) * 4.2, m.uEarth.w) * m.uEarth.rgb * mix(0.7, 1.12, e.back * turned + 0.5 * (1.0 - turned)); c = mix(mix(c, vec3f(lum(c)), 0.16 * (1.0 - m.uEarth.w)) * 1.16, c * mix(vec3f(0.36, 0.29, 0.26), vec3f(0.3), m.uEarth.w), wet); s.albedo = c * (1.0 - 0.35 * pool);
    s.rough = mix(0.97, 0.74, wet); s.rough = mix(s.rough, 0.06, pool); s.ao = b.w * mix(1.0, mix(0.62, 1.0, smoothstep(0.0, 0.5, e.back)), turned);`,
}
const _m = new Matrix4(), _q = new Quaternion(), _s = new Vector3(1, 1, 1), _p = new Vector3(), UP = new Vector3(0, 1, 0)
type Soil = ReturnType<typeof paintLayers>
const soils = new WeakMap<Game, { full?: Soil; low?: Soil }>()
/** Painted once for all beds and days of a game, dug and cracked; weak devices have it with its shade in its colours. */
function soil(g: Game, low: boolean): Soil {
  let s = soils.get(g); if (!s) soils.set(g, s = {})
  return s[low ? 'low' : 'full'] ??= paintLayers(g, [{ paint: 'soil', colors: ['#5f4632', '#8f6d4d', '#b8936a'], accent: '#a89880', bump: 1.3, surface: 'dirt' }, { paint: 'cracked', colors: ['#6e573f', '#9c7f5e', '#bfa37c'], bump: 0.7, surface: 'dirt' }])
}
/** One square of ground, fine enough for its furrows. */
function sheet(cell: number, n: number): BufferGeometry {
  const p: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { p.push((i / n - 0.5) * cell, 0, (j / n - 0.5) * cell); nor.push(0, 1, 0); uv.push(i / n, j / n) }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g
}

export class Earth {
  readonly mesh: InstancedMesh
  /** Of every square and of a rim around them: dug, wet, heaped up, spare; as it is and as it is to be. */ private now: Float32Array; private to: Float32Array
  private readonly tex: DataTexture; private readonly W: number; private moving = true; private shown = ''
  constructor(readonly g: Game, readonly o: EarthSpec) {
    const { cols, rows, cell, at, yaw } = o, W = this.W = cols + 2, H = rows + 2, low = g.render.quality.name === 'low'; this.now = new Float32Array(W * H * 4); this.to = new Float32Array(W * H * 4)
    const t = this.tex = new DataTexture(new Uint8Array(W * H * 4), W, H, RGBAFormat); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true
    const { a, b } = soil(g, low), own = o.color === undefined ? undefined : toColor(o.color, new Color())
    const c = Math.cos(yaw), s = Math.sin(yaw), x0 = -cols * cell / 2, z0 = -rows * cell / 2, m = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'earth'
    hook(m, { ...EARTH, flags: { ...EARTH.flags, ...(o.bed ? { BED: 1 } : {}) }, uniforms: {
      tPlot: { value: t }, tSoilA: { value: a }, tSoilB: { value: b }, tNoise: { value: worldNoise(g) }, uEarth: { value: own ? new Vector4(own.r, own.g, own.b, 1) : new Vector4(1, 1, 1, 0) },
      uAt: { value: new Vector4(at.x + x0 * c + z0 * s, at.z - x0 * s + z0 * c, c, s) }, uPlot: { value: new Vector4(cell, cols, rows, o.across ? 1 : 0) },
    } })
    const mesh = this.mesh = new InstancedMesh(sheet(cell, low ? 7 : 14), m, (cols + 2) * (rows + 2)); Object.assign(mesh.userData, { noCollide: true, ground: true, noRoof: true }); mesh.name = 'earth'; mesh.count = 0; mesh.receiveShadow = true; g.scene.add(mesh)
  }
  private at(c: number, r: number) { return ((r + 1) * this.W + c + 1) * 4 }
  /** What a square is to be like, 0 to 1 each. at once: as when a field is made. */
  set(c: number, r: number, dug: number, wet: number, heap: number, once = false) {
    const i = this.at(c, r), { to, now } = this; to[i] = dug; to[i + 1] = wet; to[i + 2] = heap; if (once) { now[i] = dug; now[i + 1] = wet; now[i + 2] = heap } this.moving = true
  }
  /** Draws the squares that are earth, and those beside them, over whose borders it crumbles. */
  lay() {
    const { cols, rows, cell, at, yaw, bed } = this.o, { to, now } = this, list: [number, number][] = [], rim = bed ? 0 : 1, is = (c: number, r: number) => { if (c < 0 || r < 0 || c >= cols || r >= rows) return false; const i = this.at(c, r); return to[i] > 0 || now[i] > 0 }
    for (let r = -rim; r < rows + rim; r++) for (let c = -rim; c < cols + rim; c++) { let any = bed; for (let y = -1; y <= 1 && !any; y++) for (let x = -1; x <= 1 && !any; x++) any = is(c + x, r + y); if (any) list.push([c, r]) }
    const key = list.join(); if (key === this.shown) return; this.shown = key; _q.setFromAxisAngle(UP, yaw); const cos = Math.cos(yaw), sin = Math.sin(yaw)
    list.forEach(([c, r], i) => { const x = (c - (cols - 1) / 2) * cell, z = (r - (rows - 1) / 2) * cell; this.mesh.setMatrixAt(i, _m.compose(_p.set(at.x + x * cos + z * sin, at.y, at.z - x * sin + z * cos), _q, _s)) }); this.mesh.count = list.length; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.computeBoundingSphere()
  }
  frame(dt: number) {
    if (!this.moving) return; this.lay(); const { now, to } = this, d = this.tex.image.data as Uint8Array; let busy = false
    for (let i = 0; i < now.length; i += 4) for (let k = 0; k < 3; k++) {
      const a = now[i + k], b = to[i + k]; if (a !== b) { const step = dt / (k === 0 ? TURN : k === 2 ? HEAP : b > a ? SOAK : DRY); now[i + k] = Math.abs(b - a) <= step ? b : a + Math.sign(b - a) * step; busy = true } d[i + k] = now[i + k] * 255
    }
    this.moving = busy; this.tex.needsUpdate = true
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.tex.dispose(); (this.mesh.material as MeshStandardMaterial).dispose() }
}
