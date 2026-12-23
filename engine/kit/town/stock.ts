// Houses, trees and crops by the hundred: every kind is one drawing, only what the camera sees is sent, and windows, seasons, smoke damage and building sites are numbers.
import { Color, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial, MeshStandardMaterial, Object3D, Quaternion, RGBADepthPacking, Sphere, Vector3, type BufferGeometry } from 'three'
import type { Game } from '../../game'
import { GLOBALS } from '../../render/chunks'
import { toColor, type Tint } from '../../core/math'
import { join, MOVE, TURN } from '../../world/puppets'

/** One thing that stands somewhere. After changing its place call stock.touch(). */
export interface StockItem { x: number; y: number; z: number; yaw: number; scale: number; tall: number; dye: Color; seed: number; /** Share of its windows that are lit, 0 to 1. */ lit: number; /** How much of it is built, 0 to 1. */ up: number; /** Burnt or broken, 0 to 1. */ char: number; on: boolean; data?: any }
export interface StockLook { leaf?: { a: Color; b: Color; size: number; sway: number }; shadow?: boolean; far?: number }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), _f = new Frustum(), _b = new Sphere(), white = new Color('#ffffff')
/** Seen by all houses: how dark it is, and the light of lamps and windows on the ground. */ export const NIGHT = { value: 0 }, GLEAM = { tex: { value: null as any }, half: { value: 48 } }
const PARS = `attribute vec3 gMat; attribute float aDye; attribute vec3 iDye; attribute vec4 iLit; varying vec3 vGMat; varying vec4 vLit; varying vec3 vHome; varying float vLeaf; varying vec3 vSpot; uniform vec3 uLeafA, uLeafB; uniform vec2 uLeaf; ${TURN}`
const BEND = `float kLeaf = step( 12.5, aLimb.w ); vLeaf = kLeaf; vLit = iLit; vHome = position; vSpot = vec3( 0.0 ); if ( kLeaf > 0.5 ) { transformed = aLimb.xyz + ( transformed - aLimb.xyz ) * uLeaf.x; } { vec3 wAt = instanceMatrix[ 3 ].xyz; float wT = uTicks * 1.6 + wAt.x * 0.31 + wAt.z * 0.23; float wK = uLeaf.y * max( 0.0, transformed.y ) * max( 0.0, transformed.y ); transformed.x += sin( wT ) * wK * 0.035; transformed.z += sin( wT * 0.83 + 1.0 ) * wK * 0.022; vSpot = ( instanceMatrix * vec4( transformed, 1.0 ) ).xyz; }`

export class Stock {
  readonly items: StockItem[] = []; readonly mesh: InstancedMesh; readonly look: StockLook; private act!: InstancedBufferAttribute; private dye!: InstancedBufferAttribute; private lit!: InstancedBufferAttribute; private most = 0; private stale = true; private r = 1; private mid = 0
  constructor(readonly g: Game, model: Object3D, look: StockLook = {}) {
    this.look = look; const geo = join(model); geo.computeBoundingBox(); const b = geo.boundingBox!; this.mid = (b.max.y + b.min.y) / 2; this.r = b.getSize(_p).length() / 2 + 0.3; const L = look.leaf, u = { uLeafA: { value: L?.a ?? white }, uLeafB: { value: L?.b ?? white }, uLeaf: { value: { x: 1, y: 0 } as any } }; this.leaf = u.uLeaf.value
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), base = m.onBeforeCompile; m.name = 'town'
    m.onBeforeCompile = function (this: any, s: any, r: any) {
      base.call(this, s, r); Object.assign(s.uniforms, u); s.uniforms.uTicks = GLOBALS.gTime; s.uniforms.uNight = NIGHT; s.uniforms.tGleam = GLEAM.tex; s.uniforms.uHalf = GLEAM.half
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = limb() * objectNormal;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvGMat = gMat; ${MOVE} ${BEND}`)
        .replace('#include <color_vertex>', '#include <color_vertex>\n{ vec3 dyeC = aLimb.w > 12.5 ? mix( uLeafA, uLeafB, fract( iAct.w * 7.31 + aLimb.x * 3.7 ) ) : iDye; vColor.rgb *= mix( vec3( 1.0 ), dyeC, aDye ); }')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGMat; varying vec4 vLit; varying vec3 vHome; varying float vLeaf; varying vec3 vSpot; uniform float uNight, uHalf; uniform sampler2D tGleam;')
        .replace('#include <color_fragment>', `#include <color_fragment>\nif ( vHome.y > vLit.y ) discard; float pane = step( 1.3, vGMat.z ) * step( vGMat.z, 2.0 ), lamp = 0.0; if ( pane > 0.5 ) { vec3 cell = floor( vHome * vec3( 2.6, 2.1, 2.6 ) + 0.5 ); float h = fract( sin( dot( cell, vec3( 12.99, 78.23, 37.72 ) ) + vLit.w * 91.7 ) * 43758.5 ); lamp = step( h, vLit.x ) * smoothstep( 0.12, 0.6, uNight ); diffuseColor.rgb = mix( vec3( 0.16, 0.27, 0.36 ), diffuseColor.rgb, lamp ); } diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.05, 0.045, 0.04 ), vLit.z * ( 1.0 - pane ) * 0.85 );`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= clamp( mix( vGMat.x, 0.22, pane ), 0.08, 1.0 );').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= clamp( mod( vGMat.y + 0.001, 2.0 ), 0.0, 1.0 );')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ( pane > 0.5 ? lamp * 2.4 : vGMat.z * ( 0.55 + uNight * 1.5 ) );\n{ float gl = texture2D( tGleam, ( vSpot.xz + uHalf ) / ( uHalf * 2.0 ) ).r; totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.6, 0.28 ) * gl * uNight * 0.75 * ( 1.0 - pane ) * smoothstep( 3.4, 0.2, vHome.y ); }')
    }
    m.customProgramCacheKey = () => 'geco-town4'; const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); d.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, u); s.uniforms.uTicks = GLOBALS.gTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE} ${BEND}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLit; varying vec3 vHome;').replace('void main() {', 'void main() {\nif ( vHome.y > vLit.y ) discard;') }; d.customProgramCacheKey = () => 'geco-town-depth3'
    this.mesh = new InstancedMesh(geo, m, 1); this.mesh.customDepthMaterial = d; this.grow(16); Object.assign(this.mesh, { name: 'town', frustumCulled: false, castShadow: look.shadow !== false, receiveShadow: true }); this.mesh.userData.noCollide = this.mesh.userData.noRoof = true; g.scene.add(this.mesh); g.onEnd(() => { geo.dispose(); m.dispose(); d.dispose(); this.mesh.dispose() })
  }
  /** How large the leaves are and how far they sway: x, y. */ readonly leaf: { x: number; y: number }
  private grow(n: number) { this.most = n; const g = this.mesh.geometry, dyn = (k: number) => { const a = new InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(DynamicDrawUsage); return a }; g.setAttribute('iAct', this.act = dyn(4)); g.setAttribute('iDye', this.dye = dyn(3)); g.setAttribute('iLit', this.lit = dyn(4)); this.mesh.instanceMatrix.array.length < n * 16 && (this.mesh.dispose(), this.mesh.instanceMatrix = new InstancedBufferAttribute(new Float32Array(n * 16), 16)); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage) }
  add(x: number, y: number, z: number, o: Partial<Omit<StockItem, 'dye'>> & { dye?: Tint } = {}): StockItem { const { dye, ...rest } = o, it: StockItem = { x, y, z, yaw: 0, scale: 1, tall: 1, seed: 0, lit: 1, up: 1, char: 0, on: true, ...rest, dye: toColor(dye ?? '#ffffff', new Color()) }; this.items.push(it); this.stale = true; return it }
  drop(it: StockItem) { const i = this.items.indexOf(it); if (i >= 0) { this.items[i] = this.items[this.items.length - 1]; this.items.pop(); this.stale = true } }
  clear() { this.items.length = 0; this.stale = true } touch() { this.stale = true }
  /** Sends those in view, if anything moved. */
  draw(f: Frustum, moved: boolean, eye: Vector3) {
    if (!this.stale && !moved) return; this.stale = false; const l = this.items, far = this.look.far; if (l.length > this.most) this.grow(Math.ceil(l.length * 1.5)); let k = 0; const D = this.dye.array as Float32Array, L = this.lit.array as Float32Array, A = this.act.array as Float32Array
    for (const it of l) { if (!it.on) continue; _b.center.set(it.x, it.y + this.mid * it.scale * it.tall, it.z); _b.radius = this.r * it.scale * Math.max(1, it.tall) + 1.5; if (!f.intersectsSphere(_b)) continue; if (far && (eye.x - it.x) ** 2 + (eye.y - it.y) ** 2 + (eye.z - it.z) ** 2 > far * far) continue; this.mesh.setMatrixAt(k, _m.compose(_p.set(it.x, it.y, it.z), _q.setFromAxisAngle(UP, it.yaw), _s.set(it.scale, it.scale * it.tall, it.scale))); const a = k * 3, b = k * 4; D[a] = it.dye.r; D[a + 1] = it.dye.g; D[a + 2] = it.dye.b; L[b] = it.lit; L[b + 1] = it.up >= 1 ? 99 : it.up * (this.mid * 2 + 0.2) - 0.1; L[b + 2] = it.char; L[b + 3] = it.seed; A[b + 3] = it.seed; k++ }
    this.mesh.count = k; this.mesh.visible = k > 0; this.mesh.instanceMatrix.needsUpdate = this.act.needsUpdate = this.dye.needsUpdate = this.lit.needsUpdate = true
  }
}
const shone = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>()
/** People and carts in the light of lamps and windows, too. */
export function shine(m: InstancedMesh) {
  const old = m.material as MeshStandardMaterial; let n = shone.get(old); if (!n) { n = old.clone(); const base = old.onBeforeCompile; n.onBeforeCompile = function (this: any, s: any, r: any) { base.call(this, s, r); Object.assign(s.uniforms, { uNight: NIGHT, tGleam: GLEAM.tex, uHalf: GLEAM.half }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = ( instanceMatrix * vec4( transformed, 1.0 ) ).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; uniform float uNight, uHalf; uniform sampler2D tGleam;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uNight * ( vec3( 1.0, 0.62, 0.3 ) * texture2D( tGleam, ( vSpot.xz + uHalf ) / ( uHalf * 2.0 ) ).r * 1.1 + vec3( 0.05, 0.06, 0.1 ) );') }; n.customProgramCacheKey = () => 'geco-puppets-shine'; shone.set(old, n) } m.material = n
}
/** All of them, and the eye they are drawn for. */
export class Stocks {
  readonly all: Stock[] = []; private was = new Matrix4()
  constructor(readonly g: Game) {}
  make(model: Object3D, look?: StockLook) { const s = new Stock(this.g, model, look); this.all.push(s); return s }
  draw() { const c = this.g.camera.three; c.updateMatrixWorld(); _m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); let d = 0; for (let i = 0; i < 16; i++) d += Math.abs(_m.elements[i] - this.was.elements[i]); const moved = d > 1e-4; if (moved) this.was.copy(_m); _f.setFromProjectionMatrix(_m); for (const s of this.all) s.draw(_f, moved, c.position) }
}
