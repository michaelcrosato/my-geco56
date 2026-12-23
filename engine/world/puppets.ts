// Little people, animals, carts, sails and flags by the dozen: each kind is one drawing, and their limbs move on the graphics card.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, Object3D, Quaternion, RGBADepthPacking, Vector3 } from 'three'
import type { Game } from '../game'
import { GLOBALS } from '../render/chunks'
import { toColor, type Tint } from '../core/math'

/** What a part does, by the name it has in the model. A name that ends in _dye takes the colour of its owner. */
const LIMBS: Record<string, number> = { leg_l: 1, leg_r: 2, arm_l: 3, arm_r: 4, head: 5, wheel: 6, sail: 7, wing_l: 8, wing_r: 9, flag: 10, tail: 11, spin: 12, leaf: 13 }
/** @internal the town's houses and trees move the same way */
export const TURN = /* glsl */`
attribute vec4 aLimb; attribute vec4 iAct; uniform float uTicks;
mat3 rX( float a ) { float s = sin( a ), c = cos( a ); return mat3( 1, 0, 0, 0, c, s, 0, -s, c ); }
mat3 rY( float a ) { float s = sin( a ), c = cos( a ); return mat3( c, 0, -s, 0, 1, 0, s, 0, c ); }
mat3 rZ( float a ) { float s = sin( a ), c = cos( a ); return mat3( c, s, 0, -s, c, 0, 0, 0, 1 ); }
mat3 limb() {
  float k = floor( aLimb.w + 0.5 ), sw = sin( iAct.x ), w = iAct.y, j = iAct.z, t = uTicks + iAct.w * 7.0;
  float beat = fract( t * 0.85 ), chop = beat < 0.55 ? smoothstep( 0.0, 0.55, beat ) : 1.0 - smoothstep( 0.55, 0.7, beat ), cheer = max( 0.0, -j );
  if ( k == 1.0 ) return rX( sw * 0.75 * w ); if ( k == 2.0 ) return rX( -sw * 0.75 * w );
  if ( k == 3.0 ) return rX( -sw * 0.6 * w - max( 0.0, j ) * ( 0.7 + 1.2 * chop ) - cheer * ( 2.8 + 0.3 * sin( t * 11.0 ) ) );
  if ( k == 4.0 ) return rX( sw * 0.6 * w - max( 0.0, j ) * ( 0.7 + 1.7 * chop ) - cheer * ( 2.8 - 0.3 * sin( t * 11.0 ) ) );
  if ( k == 5.0 ) return rY( sin( t * 0.7 ) * 0.45 * ( 1.0 - w ) ) * rX( max( 0.0, j ) * ( 0.35 + 0.1 * sin( t * 5.0 ) ) );
  if ( k == 6.0 ) return rX( iAct.x ); if ( k == 7.0 ) return rZ( t * 0.8 );
  if ( k == 8.0 ) return rZ( sin( t * 8.0 ) * 0.7 * w + 0.08 ); if ( k == 9.0 ) return rZ( -sin( t * 8.0 ) * 0.7 * w - 0.08 );
  if ( k == 11.0 ) return rY( sin( t * 5.0 ) * 0.5 ); if ( k == 12.0 ) return rY( t * 0.7 ); return mat3( 1.0 );
}
vec3 wave( vec3 p ) { if ( floor( aLimb.w + 0.5 ) == 10.0 ) { float d = length( p.xz - aLimb.xz ), t = uTicks + iAct.w * 7.0; p.z += sin( t * 4.5 - d * 7.0 ) * d * 0.22; p.y += sin( t * 3.1 - d * 5.0 ) * d * 0.08; } return p; }`
/** @internal */
export const MOVE = 'transformed = limb() * ( wave( transformed ) - aLimb.xyz ) + aLimb.xyz;'

/** One of them. Write to it as you like; it is drawn where it says. */
export interface Puppet { x: number; y: number; z: number; yaw: number; roll: number; scale: number; /** Where in its stride it is. */ phase: number; /** 0 stands, 1 walks. */ walk: number; /** 1 works or grazes, -1 throws up its arms. */ work: number; seed: number; seen: boolean }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), _q2 = new Quaternion(), AHEAD = new Vector3(0, 0, 1)

/** All meshes of a model in one, each corner knowing its limb. */
export function join(root: Object3D): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], mat: number[] = [], limb: number[] = [], dye: number[] = [], idx: number[] = []; root.updateMatrixWorld(true)
  root.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh) return; const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, G = g.attributes.gMat, base = pos.length / 3; let name = m.name, up: Object3D | null = m; while (!name && (up = up!.parent)) name = up.name
    const dyed = name.endsWith('_dye'), kind = LIMBS[name.replace(/_dye$/, '').replace(/\d+$/, '')] ?? 0; _p.setFromMatrixPosition(m.matrixWorld); const hx = _p.x, hy = _p.y, hz = _p.z, normal = m.matrixWorld
    for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P as any, i).applyMatrix4(m.matrixWorld); pos.push(_p.x, _p.y, _p.z); _p.fromBufferAttribute(N as any, i).transformDirection(normal); nor.push(_p.x, _p.y, _p.z); col.push(C ? C.getX(i) : 1, C ? C.getY(i) : 1, C ? C.getZ(i) : 1); mat.push(G ? G.getX(i) : 0.9, G ? G.getY(i) : 0, G ? Math.max(0, G.getZ(i)) : 0); limb.push(hx, hy, hz, kind); dye.push(dyed ? 1 : 0) }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) idx.push(base + i)
  })
  const g = new BufferGeometry(), put = (n: string, a: number[], k: number) => g.setAttribute(n, new BufferAttribute(new Float32Array(a), k)); put('position', pos, 3); put('normal', nor, 3); put('color', col, 3); put('gMat', mat, 3); put('aLimb', limb, 4); put('aDye', dye, 1); g.setIndex(idx); g.computeBoundingSphere(); return g
}
const GLOW = '\nroughnessFactor *= clamp( vGMat.x, 0.08, 1.0 );', shared: { mat?: MeshStandardMaterial; depth?: MeshDepthMaterial } = {}
function materials() {
  if (shared.mat) return shared as Required<typeof shared>
  const m = shared.mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), base = m.onBeforeCompile; m.name = 'puppets'
  m.onBeforeCompile = function (this: any, s: any, r: any) {
    base.call(this, s, r); s.uniforms.uTicks = GLOBALS.gTime
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 gMat; attribute float aDye; attribute vec3 iDye; varying vec3 vGMat; ${TURN}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = limb() * objectNormal;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvGMat = gMat; ${MOVE}`).replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix( vec3( 1.0 ), iDye, aDye );')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGMat;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${GLOW}`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= clamp( mod( vGMat.y + 0.001, 2.0 ), 0.0, 1.0 );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGMat.z * 2.2;')
  }
  m.customProgramCacheKey = () => 'geco-puppets'
  const d = shared.depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); d.onBeforeCompile = (s: any) => { s.uniforms.uTicks = GLOBALS.gTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TURN}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}`) }; d.customProgramCacheKey = () => 'geco-puppets-depth'
  return shared as Required<typeof shared>
}

/** Everybody of one kind. */
export class Puppets {
  readonly list: Puppet[] = []; readonly mesh: InstancedMesh; private act: InstancedBufferAttribute; private dye: InstancedBufferAttribute
  constructor(g: Game, model: Object3D, readonly most: number, shadow = true) {
    const geo = join(model), { mat, depth } = materials(), dyn = (k: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * k), k); a.setUsage(DynamicDrawUsage); return a }
    geo.setAttribute('iAct', this.act = dyn(4)); geo.setAttribute('iDye', this.dye = dyn(3)); const m = this.mesh = new InstancedMesh(geo, mat, most); m.name = 'puppets'; m.customDepthMaterial = depth; m.instanceMatrix.setUsage(DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.userData.noCollide = m.userData.noRoof = true; g.scene.add(m)
    g.onEnd(() => { geo.dispose(); m.dispose() })
  }
  add(x: number, y: number, z: number, o: Partial<Puppet> & { dye?: Tint } = {}): Puppet {
    const { dye, ...rest } = o, i = Math.min(this.list.length, this.most - 1), p: Puppet = { x, y, z, yaw: 0, roll: 0, scale: 1, phase: 0, walk: 0, work: 0, seed: i * 0.37, seen: true, ...rest }; this.list[i] = p
    const c = toColor(dye ?? '#ffffff'); this.dye.setXYZ(i, c.r, c.g, c.b); this.dye.needsUpdate = true; this.mesh.count = this.list.length; return p
  }
  /** Call once a frame after moving them. */
  draw() {
    const a = this.act.array as Float32Array, l = this.list
    for (let i = 0; i < l.length; i++) { const p = l[i]; _q.setFromAxisAngle(UP, p.yaw); if (p.roll) _q.multiply(_q2.setFromAxisAngle(AHEAD, p.roll)); const s = p.seen ? p.scale : 0; this.mesh.setMatrixAt(i, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s))); const k = i * 4; a[k] = p.phase; a[k + 1] = p.walk; a[k + 2] = p.work; a[k + 3] = p.seed }
    this.mesh.instanceMatrix.needsUpdate = true; this.act.needsUpdate = true
  }
}
