// Houses, trees and crops by the hundred: every kind is one drawing, of which the card shows what is in sight, and windows, seasons, smoke damage and building sites are numbers.
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector2, Vector3, type InstancedMesh, type Object3D } from 'three'
import type { Game } from '../../game'
import { toColor, type Tint } from '../../core/math'
import { Copies, type Throng } from '../../gpu/copies'
import { hook, type Hook } from '../../gpu/shader'
import { offAt } from '../../render/stand'
import { join, LIMBED } from '../../world/puppets'

/** One thing that stands somewhere. After changing its place call stock.touch(). */
export interface StockItem { x: number; y: number; z: number; yaw: number; scale: number; tall: number; dye: Color; seed: number; /** Share of its windows that are lit, 0 to 1. */ lit: number; /** How much of it is built, 0 to 1. */ up: number; /** Burnt or broken, 0 to 1; below 0 a colour of the maps: -1 green, -2 yellow, -3 amber, -4 red, -5 blue, -6 grey. */ char: number; on: boolean; data?: any }
export interface StockLook { leaf?: { a: Color; b: Color; size: number; sway: number }; shadow?: boolean; far?: number }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), white = new Color('#ffffff')
/** Seen by all houses: how dark it is, and the light of lamps and windows on the ground. */ export const NIGHT = { value: 0 }, GLEAM = { tex: { value: null as any }, half: { value: 48 } }
const DARK = { uNight: NIGHT, tGleam: GLEAM.tex, uHalf: GLEAM.half }
/** Leaves that grow, colour and sway, walls as high as they are built, windows that are lit one by one, soot, and the light of the streets. */
const standing = (leaf: Vector2, a: Color, b: Color): Hook => ({
  name: 'town', alike: true, uniforms: { ...DARK, uLeafA: { value: a }, uLeafB: { value: b }, uLeaf: { value: leaf } }, attrs: 'gMat: vec3f, aDye: f32, iDye: vec3f, iLit: vec4f', vary: '@flat lit: vec4f, home: vec3f, gMat: vec3f',
  defs: /* wgsl */`fn washed(k: i32) -> vec3f { switch k { case 1: { return vec3f(0.07, 0.58, 0.11); } case 2: { return vec3f(0.48, 0.72, 0.07); } case 3: { return vec3f(0.87, 0.45, 0.04); } case 4: { return vec3f(0.82, 0.07, 0.04); } case 5: { return vec3f(0.2, 0.62, 1.0); } default: { return vec3f(0.42); } } }`,
  vertex: /* wgsl */`
    let leaf = in.aLimb.w > 12.5; if (leaf) { p = in.aLimb.xyz + (p - in.aLimb.xyz) * m.uLeaf.x; } p.y = min(p.y, in.iLit.y + (p.y - in.iLit.y) * 0.01); // what is not built yet lies flat on what is
    let t = g.time * 1.6 + o.a.w * 0.31 + o.c.w * 0.23; let bow = m.uLeaf.y * pow2(max(0.0, p.y)); p += vec3f(sin(t) * 0.035, 0, sin(t * 0.83 + 1.0) * 0.022) * bow;
    v.lit = in.iLit; v.home = in.position; v.gMat = in.gMat; c = vec4f(c.rgb * mix(vec3f(1), select(in.iDye, mix(m.uLeafA, m.uLeafB, fract(in.iAct.w * 7.31 + in.aLimb.x * 3.7)), leaf), in.aDye), c.a);`,
  surface: /* wgsl */`
    let pane = v.gMat.z >= 1.3 && v.gMat.z <= 2.0; var lamp = 0.0;
    if (pane) { let cell = floor(v.home * vec3f(2.6, 2.1, 2.6) + 0.5); lamp = step(fract(sin(dot(cell, vec3f(12.99, 78.23, 37.72)) + v.lit.w * 91.7) * 43758.5), v.lit.x) * smoothstep(0.12, 0.6, m.uNight); s.albedo = mix(vec3f(0.16, 0.27, 0.36), s.albedo, lamp); }
    if (v.lit.z < -0.5) { let wash = washed(i32(0.5 - v.lit.z)); s.albedo = mix(wash, wash * (0.35 + 1.5 * dot(s.albedo, vec3f(0.3, 0.55, 0.15))), 0.75); } else if (!pane) { s.albedo = mix(s.albedo, vec3f(0.05, 0.045, 0.04), max(0.0, v.lit.z) * 0.85); }
    s.rough *= select(clamp(v.gMat.x, 0.08, 1.0), 0.22, pane); s.metal *= saturate(wrap(v.gMat.y + 0.001, 2.0));
    if (pane) { s.glow += s.albedo * lamp * 2.4; } else { s.glow += s.albedo * (v.gMat.z * (0.55 + m.uNight * 1.5) + vec3f(1.0, 0.6, 0.28) * textureSampleLevel(tGleam, tGleamS, (v.at.xz + m.uHalf) / (m.uHalf * 2.0), 0).r * m.uNight * 0.75 * smoothstep(3.4, 0.2, v.home.y)); }`,
})

export class Stock {
  readonly items: StockItem[] = []; readonly mesh: Throng; readonly look: StockLook; private readonly copies: Copies; private stale = true; private high = 0; /** The numbers of the copies nobody has just now, and what each of the others showed last. */ private spare: number[] = []; private top = 0; private was = new WeakMap<StockItem, { i: number; v: Float64Array }>(); private gone: number[] = []
  constructor(readonly g: Game, model: Object3D, look: StockLook = {}) {
    this.look = look; const geo = join(model); geo.computeBoundingBox(); const b = geo.boundingBox!, L = look.leaf, m = hook(hook(new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), LIMBED), standing(this.leaf, L?.a ?? white, L?.b ?? white)); m.name = 'town'; this.high = b.max.y + b.min.y
    const C = this.copies = new Copies(g.render.gpu); C.ball.copy(geo.boundingSphere!); C.ball.radius *= 1.2 /* leaves grow, limbs swing */; C.below = 6; C.rows(['iAct', 4], ['iDye', 3], ['iLit', 4]); this.mesh = C.show(m, [{ geo, off: 0 }, ...look.far ? [{ geo: null, off: offAt(look.far) }] : []]); Object.assign(this.mesh, { name: 'town', castShadow: look.shadow !== false, receiveShadow: true }); this.mesh.userData.noCollide = this.mesh.userData.noRoof = true
    g.scene.add(this.mesh); g.onEnd(() => { geo.dispose(); m.dispose(); C.end() })
  }
  /** How large the leaves are and how far they sway: x, y. */ readonly leaf = new Vector2(1, 0)
  add(x: number, y: number, z: number, o: Partial<Omit<StockItem, 'dye'>> & { dye?: Tint } = {}): StockItem { const { dye, ...rest } = o, it: StockItem = { x, y, z, yaw: 0, scale: 1, tall: 1, seed: 0, lit: 1, up: 1, char: 0, on: true, ...rest, dye: toColor(dye ?? '#ffffff', new Color()) }; this.items.push(it); this.stale = true; return it }
  drop(it: StockItem) { const i = this.items.indexOf(it); if (i < 0) return; this.items[i] = this.items[this.items.length - 1]; this.items.pop(); this.leave(it) }
  private leave(it: StockItem) { const w = this.was.get(it); if (w) { this.copies.drop(w.i); this.spare.push(w.i); this.was.delete(it) } }
  clear() { for (const it of this.items) this.leave(it); this.items.length = 0 } touch() { this.stale = true }
  /** Sends those that have changed. */
  draw() {
    if (!this.stale) return; this.stale = false; const { copies: C } = this; for (const it of this.items) {
      let w = this.was.get(it); if (!w) this.was.set(it, w = { i: this.spare.pop() ?? this.top++, v: new Float64Array(14).fill(NaN) }); const { i, v } = w, { x, y, z, yaw, scale, tall, dye, seed, lit, up, char, on } = it; NOW[0] = x; NOW[1] = y; NOW[2] = z; NOW[3] = yaw; NOW[4] = scale; NOW[5] = tall; NOW[6] = dye.r; NOW[7] = dye.g; NOW[8] = dye.b; NOW[9] = seed; NOW[10] = lit; NOW[11] = up; NOW[12] = char; NOW[13] = +on
      let same = true; for (let k = 0; same && k < 14; k++) same = v[k] === NOW[k]; if (same) continue; v.set(NOW); C.set(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), on ? _s.set(scale, scale * tall, scale) : _s.setScalar(0)).elements); C.row(i, 0, 0, 0, 0, seed); C.row(i, 1, dye.r, dye.g, dye.b, 0); C.row(i, 2, lit, up >= 1 ? 99 : up * (this.high + 0.2) - 0.1, char, seed)
    }
  }
}
const NOW = new Float64Array(14)
const shone = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>()
/** People and carts in the light of lamps and windows, too. */
export function shine(m: InstancedMesh) { const old = m.material as MeshStandardMaterial; let n = shone.get(old); if (!n) shone.set(old, n = hook(old.clone(), SHINE)); m.material = n }
const SHINE: Hook = { name: 'street light', uniforms: DARK, surface: 's.glow += s.albedo * m.uNight * (vec3f(1.0, 0.62, 0.3) * textureSampleLevel(tGleam, tGleamS, (v.at.xz + m.uHalf) / (m.uHalf * 2.0), 0).r * 1.1 + vec3f(0.05, 0.06, 0.1));' }
/** All of them. */
export class Stocks {
  readonly all: Stock[] = []
  constructor(readonly g: Game) {}
  make(model: Object3D, look?: StockLook) { const s = new Stock(this.g, model, look); this.all.push(s); return s }
  draw() { for (const s of this.all) s.draw() }
}
