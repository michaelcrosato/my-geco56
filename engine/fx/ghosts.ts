// After-images: the pose of a thing, frozen and glowing for a moment.
import { Color, CustomBlending, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, Scene, ShaderMaterial, Skeleton, SkinnedMesh } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { toColor, type Tint } from '../core/math'

export interface GhostOptions {
  /** Default a pale blue. */
  color?: Tint
  /** Seconds each one takes to fade. Default 0.35. */
  seconds?: number
  /** How many, one after another. Default 1. A dash looks good with 5. */
  count?: number
  /** Seconds between them. Default 0.045. */
  every?: number
  /** How strongly they show. 1 is about a third of the thing itself, each older one less. Default 1. */
  power?: number
}
interface Order { e: Entity; o: GhostOptions; left: number; wait: number }
interface Ghost { meshes: Mesh[]; age: number; life: number; mat: ShaderMaterial; bones: Skeleton[] }

const VERT = /* glsl */`#include <common>
#include <skinning_pars_vertex>
uniform float uBack; varying vec3 vN, vV; void main() {
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 p = modelViewMatrix * vec4( transformed, 1.0 ); vN = normalMatrix * objectNormal; vV = -p.xyz; gl_Position = projectionMatrix * p;
// It always lies behind whoever left it: as deep as if it stood a little farther away.
vec4 b = projectionMatrix * ( p - vec4( 0.0, 0.0, uBack, 0.0 ) ); gl_Position.z = b.z / b.w * gl_Position.w; }`
const FRAG = /* glsl */`uniform vec3 uColor; uniform vec2 uFade; varying vec3 vN, vV; void main() { float n = abs( dot( normalize( vN ), normalize( vV ) ) ), rim = pow( 1.0 - n, 1.5 ); float a = uFade.x * smoothstep( 0.15, 0.6, length( vV ) ); a *= min( 0.85, ( 0.2 + rim * 0.34 ) * uFade.y ); gl_FragColor = vec4( mix( uColor, vec3( 1.0 ), rim * 0.12 ) * a, a ); }`

export class Ghosts {
  private orders: Order[] = []; private live: Ghost[] = []; private spare: ShaderMaterial[] = []
  constructor(readonly g: Game, readonly scene: Scene) {}
  /** Takes a note; the copy is made before the next drawing. */
  ask(e: Entity, o: GhostOptions = {}) {
    check(o, 'GhostOptions', 'g.ghost'); if (!(e instanceof Entity)) fail('g.ghost() needs an entity first.', "Example: g.ghost(hero, { color: 'cyan', count: 5 }).")
    if (this.orders.length < 40) this.orders.push({ e, o, left: Math.max(1, Math.round(o.count ?? 1)), wait: 0 })
  }
  private copy(e: Entity, o: GhostOptions) {
    const g = this.g, most = g.render.quality.name === 'low' ? 4 : 14; while (this.live.length >= most) this.end(this.live.shift()!)
    const mat = this.spare.pop() ?? new ShaderMaterial({ name: 'ghost', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uColor: { value: new Color() }, uFade: { value: { x: 1, y: 1 } }, uBack: { value: 0.5 } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
    toColor(o.color ?? '#7fc8ff', mat.uniforms.uColor.value); mat.uniforms.uFade.value = { x: 1, y: o.power ?? 1 }; mat.uniforms.uBack.value = Math.max(0.25, ((e as any).radius ?? 0.4) * 1.8)
    const x = e as any, batched = !!x.slot, ob: Object3D = batched ? x.real() : e._ob, ghost: Ghost = { meshes: [], age: 0, life: o.seconds ?? 0.35, mat, bones: [] }; if (!batched) ob.updateWorldMatrix(true, false)
    ob.traverseVisible((n) => {
      const m = n as SkinnedMesh; if (!m.isMesh || /_lod\d$/.test(m.name) || !(m.layers.mask & 1) || !m.geometry.attributes.normal) return; const a = m.material as any; if (!Array.isArray(a) && (a.transparent || a.visible === false)) return
      let c: Mesh
      if (m.isSkinnedMesh) { m.skeleton.update(); const s = new Skeleton(m.skeleton.bones, m.skeleton.boneInverses); (s.boneMatrices as Float32Array).set(m.skeleton.boneMatrices!.subarray(0, s.boneMatrices!.length)); s.computeBoneTexture(); s.update = () => {}; const k = new SkinnedMesh(m.geometry, mat); k.bindMode = m.bindMode; k.bind(s, m.bindMatrix); k.bindMatrixInverse.copy(m.bindMatrixInverse); ghost.bones.push(s); c = k }
      else c = new Mesh(m.geometry, mat)
      if (batched) { m.updateMatrixWorld(); e._ob.updateMatrix(); c.matrix.multiplyMatrices(e._ob.matrix, m.matrixWorld) } else c.matrix.copy(m.matrixWorld)
      c.matrixAutoUpdate = false; c.matrixWorldNeedsUpdate = true; c.frustumCulled = false; c.renderOrder = 40; this.scene.add(c); ghost.meshes.push(c)
    })
    // Creatures are drawn all together: a still copy of one stands in for it.
    if (!ghost.meshes.length && x.still) { const c = x.still(mat) as Mesh; c.castShadow = false; c.renderOrder = 40; c.frustumCulled = false; c.userData.own = true; this.scene.add(c); ghost.meshes.push(c) }
    if (ghost.meshes.length) this.live.push(ghost); else this.spare.push(mat)
  }
  private end(x: Ghost) { for (const m of x.meshes) { m.removeFromParent(); if (m.userData.own) m.geometry.dispose() } for (const b of x.bones) b.dispose(); if (this.spare.length < 16) this.spare.push(x.mat) }
  frame(dt: number) {
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const q = this.orders[i]; if (!q.e.alive) { this.orders.splice(i, 1); continue }
      q.wait -= dt; if (q.wait > 0) continue; if (this.g.camera.three.position.distanceTo(q.e.pos) < 90) this.copy(q.e, q.o); q.wait += q.o.every ?? 0.045; if (--q.left <= 0) this.orders.splice(i, 1)
    }
    for (let i = this.live.length - 1; i >= 0; i--) { const x = this.live[i]; x.age += dt; const k = 1 - x.age / x.life; if (k <= 0) { this.end(x); this.live.splice(i, 1) } else x.mat.uniforms.uFade.value.x = k * k }
  }
  get count() { return this.live.length }
  clear() { for (const x of this.live) this.end(x); this.live.length = 0; this.orders.length = 0 }
}
