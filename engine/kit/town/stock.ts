// Houses, trees and crops by the hundred: every kind is one drawing, only what the camera sees is sent, and windows, seasons, smoke damage and building sites are numbers.
import { Color, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector2, Vector3 } from 'three'
import type { Game } from '../../game'
import { toColor, type Tint } from '../../core/math'
import { GLOBALS } from '../../gpu/globals'
import { hook, type Hook } from '../../gpu/shader'
import { join, LIMBED } from '../../world/puppets'

/** One thing that stands somewhere. After changing its place call stock.touch(). */
export interface StockItem { x: number; y: number; z: number; yaw: number; scale: number; tall: number; dye: Color; seed: number; /** Share of its windows that are lit, 0 to 1. */ lit: number; /** How much of it is built, 0 to 1. */ up: number; /** Burnt or broken, 0 to 1; below 0 a colour of the maps: -1 green, -2 yellow, -3 amber, -4 red, -5 blue, -6 grey. */ char: number; on: boolean; data?: any }
export interface StockLook { leaf?: { a: Color; b: Color; size: number; sway: number }; shadow?: boolean; far?: number }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), white = new Color('#ffffff')
/** Seen by all houses: how dark it is, and the light of lamps and windows on the ground. */ export const NIGHT = { value: 0 }, GLEAM = { tex: { value: null as any }, half: { value: 48 } }
const DARK = { uNight: NIGHT, tGleam: GLEAM.tex, uHalf: GLEAM.half }
/** Leaves that grow, colour and sway, walls as high as they are built, windows that are lit one by one, soot, and the light of the streets. */
const standing = (leaf: Vector2, a: Color, b: Color): Hook => ({
  name: 'town', uniforms: { ...DARK, uLeafA: { value: a }, uLeafB: { value: b }, uLeaf: { value: leaf } }, attrs: 'gMat: vec3f, aDye: f32, iDye: vec3f, iLit: vec4f', vary: '@flat lit: vec4f, home: vec3f, gMat: vec3f',
  defs: /* wgsl */`fn washed(k: i32) -> vec3f { switch k { case 1: { return vec3f(0.07, 0.58, 0.11); } case 2: { return vec3f(0.48, 0.72, 0.07); } case 3: { return vec3f(0.87, 0.45, 0.04); } case 4: { return vec3f(0.82, 0.07, 0.04); } case 5: { return vec3f(0.2, 0.62, 1.0); } default: { return vec3f(0.42); } } }`,
  vertex: /* wgsl */`
    let leaf = in.aLimb.w > 12.5; if (leaf) { p = in.aLimb.xyz + (p - in.aLimb.xyz) * m.uLeaf.x; } p.y = min(p.y, in.iLit.y + (p.y - in.iLit.y) * 0.01); // what is not built yet lies flat on what is
    let t = g.time * 1.6 + in.im3.x * 0.31 + in.im3.z * 0.23; let bow = m.uLeaf.y * pow2(max(0.0, p.y)); p += vec3f(sin(t) * 0.035, 0, sin(t * 0.83 + 1.0) * 0.022) * bow;
    v.lit = in.iLit; v.home = in.position; v.gMat = in.gMat; c = vec4f(c.rgb * mix(vec3f(1), select(in.iDye, mix(m.uLeafA, m.uLeafB, fract(in.iAct.w * 7.31 + in.aLimb.x * 3.7)), leaf), in.aDye), c.a);`,
  surface: /* wgsl */`
    let pane = v.gMat.z >= 1.3 && v.gMat.z <= 2.0; var lamp = 0.0;
    if (pane) { let cell = floor(v.home * vec3f(2.6, 2.1, 2.6) + 0.5); lamp = step(fract(sin(dot(cell, vec3f(12.99, 78.23, 37.72)) + v.lit.w * 91.7) * 43758.5), v.lit.x) * smoothstep(0.12, 0.6, m.uNight); s.albedo = mix(vec3f(0.16, 0.27, 0.36), s.albedo, lamp); }
    if (v.lit.z < -0.5) { let wash = washed(i32(0.5 - v.lit.z)); s.albedo = mix(wash, wash * (0.35 + 1.5 * dot(s.albedo, vec3f(0.3, 0.55, 0.15))), 0.75); } else if (!pane) { s.albedo = mix(s.albedo, vec3f(0.05, 0.045, 0.04), max(0.0, v.lit.z) * 0.85); }
    s.rough *= select(clamp(v.gMat.x, 0.08, 1.0), 0.22, pane); s.metal *= saturate(wrap(v.gMat.y + 0.001, 2.0));
    if (pane) { s.glow += s.albedo * lamp * 2.4; } else { s.glow += s.albedo * (v.gMat.z * (0.55 + m.uNight * 1.5) + vec3f(1.0, 0.6, 0.28) * textureSampleLevel(tGleam, tGleamS, (v.at.xz + m.uHalf) / (m.uHalf * 2.0), 0).r * m.uNight * 0.75 * smoothstep(3.4, 0.2, v.home.y)); }`,
})

export class Stock {
  readonly items: StockItem[] = []; readonly mesh: InstancedMesh; readonly look: StockLook; private act!: InstancedBufferAttribute; private dye!: InstancedBufferAttribute; private lit!: InstancedBufferAttribute; private most = 0; private stale = true; private r = 1; private mid = 0
  constructor(readonly g: Game, model: Object3D, look: StockLook = {}) {
    this.look = look; const geo = join(model); geo.computeBoundingBox(); const b = geo.boundingBox!; this.mid = (b.max.y + b.min.y) / 2; this.r = b.getSize(_p).length() / 2 + 0.3; const L = look.leaf, m = hook(hook(new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), LIMBED), standing(this.leaf, L?.a ?? white, L?.b ?? white)); m.name = 'town'
    this.mesh = new InstancedMesh(geo, m, 1); this.grow(16); Object.assign(this.mesh, { name: 'town', frustumCulled: false, castShadow: look.shadow !== false, receiveShadow: true }); this.mesh.userData.noCollide = this.mesh.userData.noRoof = true; g.scene.add(this.mesh); g.onEnd(() => { geo.dispose(); m.dispose(); this.mesh.dispose() })
  }
  /** How large the leaves are and how far they sway: x, y. */ readonly leaf = new Vector2(1, 0)
  private grow(n: number) { this.most = n; const g = this.mesh.geometry, dyn = (k: number) => { const a = new InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(DynamicDrawUsage); return a }; g.setAttribute('iAct', this.act = dyn(4)); g.setAttribute('iDye', this.dye = dyn(3)); g.setAttribute('iLit', this.lit = dyn(4)); this.mesh.instanceMatrix.array.length < n * 16 && (this.mesh.dispose(), this.mesh.instanceMatrix = new InstancedBufferAttribute(new Float32Array(n * 16), 16)); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage) }
  add(x: number, y: number, z: number, o: Partial<Omit<StockItem, 'dye'>> & { dye?: Tint } = {}): StockItem { const { dye, ...rest } = o, it: StockItem = { x, y, z, yaw: 0, scale: 1, tall: 1, seed: 0, lit: 1, up: 1, char: 0, on: true, ...rest, dye: toColor(dye ?? '#ffffff', new Color()) }; this.items.push(it); this.stale = true; return it }
  drop(it: StockItem) { const i = this.items.indexOf(it); if (i >= 0) { this.items[i] = this.items[this.items.length - 1]; this.items.pop(); this.stale = true } }
  clear() { this.items.length = 0; this.stale = true } touch() { this.stale = true }
  /** Sends those in view, if anything moved. */
  draw(sight: Sight, moved: boolean, eye: Vector3) {
    if (!this.stale && !moved) return; this.stale = false; const l = this.items, far = this.look.far; if (l.length > this.most) this.grow(Math.ceil(l.length * 1.5)); let k = 0; const D = this.dye.array as Float32Array, L = this.lit.array as Float32Array, A = this.act.array as Float32Array
    for (const it of l) { if (!it.on) continue; const high = this.mid * it.scale * it.tall; if (!sight.sees(it.x, it.y + high, it.z, this.r * it.scale * Math.max(1, it.tall) + 1.5, this.mesh.castShadow ? high * 2 : 0)) continue; if (far && (eye.x - it.x) ** 2 + (eye.y - it.y) ** 2 + (eye.z - it.z) ** 2 > far * far) continue; this.mesh.setMatrixAt(k, _m.compose(_p.set(it.x, it.y, it.z), _q.setFromAxisAngle(UP, it.yaw), _s.set(it.scale, it.scale * it.tall, it.scale))); const a = k * 3, b = k * 4; D[a] = it.dye.r; D[a + 1] = it.dye.g; D[a + 2] = it.dye.b; L[b] = it.lit; L[b + 1] = it.up >= 1 ? 99 : it.up * (this.mid * 2 + 0.2) - 0.1; L[b + 2] = it.char; L[b + 3] = it.seed; A[b + 3] = it.seed; k++ }
    this.mesh.count = k; this.mesh.visible = k > 0; for (const a of [this.mesh.instanceMatrix, this.act, this.dye, this.lit]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true }
  }
}
const shone = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>()
/** People and carts in the light of lamps and windows, too. */
export function shine(m: InstancedMesh) { const old = m.material as MeshStandardMaterial; let n = shone.get(old); if (!n) shone.set(old, n = hook(old.clone(), SHINE)); m.material = n }
const SHINE: Hook = { name: 'street light', uniforms: DARK, surface: 's.glow += s.albedo * m.uNight * (vec3f(1.0, 0.62, 0.3) * textureSampleLevel(tGleam, tGleamS, (v.at.xz + m.uHalf) / (m.uHalf * 2.0), 0).r * 1.1 + vec3f(0.05, 0.06, 0.1));' }
/** What an eye sees, and the things beside it whose shadows fall into that. */
class Sight {
  private f = new Frustum(); /** For each border: how far a thing throws its shadow over it for every metre of its height. */ private over = [0, 0, 0, 0, 0, 0]
  from(m: Matrix4) { const s = GLOBALS.gSunDir.value, k = -1 / Math.max(0.12, s.y); this.f.setFromProjectionMatrix(m); this.over = this.f.planes.map((p) => Math.max(0, p.normal.dot(_p.set(s.x * k, -0.5, s.z * k)))) }
  sees(x: number, y: number, z: number, r: number, tall: number) { for (let i = 0; i < 6; i++) { const { normal: n, constant } = this.f.planes[i]; if (n.x * x + n.y * y + n.z * z + constant < -r - this.over[i] * tall) return false } return true }
}
/** All of them, and the eye they are drawn for. */
export class Stocks {
  readonly all: Stock[] = []; private was = new Matrix4(); private sun = new Vector3(); private sight = new Sight()
  constructor(readonly g: Game) {}
  make(model: Object3D, look?: StockLook) { const s = new Stock(this.g, model, look); this.all.push(s); return s }
  draw() { const c = this.g.camera.three; c.updateMatrixWorld(); _m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); let d = 0; for (let i = 0; i < 16; i++) d += Math.abs(_m.elements[i] - this.was.elements[i]); const sun = GLOBALS.gSunDir.value, moved = d > 1e-4 || sun.distanceToSquared(this.sun) > 1e-3; if (moved) { this.was.copy(_m); this.sun.copy(sun); this.sight.from(_m) } for (const s of this.all) s.draw(this.sight, moved, c.position) }
}
