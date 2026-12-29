// After-images: the pose of a thing, frozen and glowing for a moment.
import { Color, CustomBlending, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, Scene, Skeleton, SkinnedMesh, Vector3, Vector4, type Bone } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { Shader } from '../gpu/shader'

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
/** look: its colour and how much of it is left. how: its strength, and how many metres behind its place it counts as lying: a little, and as far as the one who left it has gone away from the camera since, so it never covers him. All its meshes share both. */
interface Ghost { of: Entity; at: Vector3; near: number; meshes: Mesh[]; age: number; life: number; look: Vector4; how: Vector4 }

const CODE = /* wgsl */`#include corner
struct In {
  position: vec3f,
  normal: vec3f,
#if SKIN
  skinIndex: vec4u,
  skinWeight: vec4f,
#endif
  slot: u32,
}
struct Vary { at: vec3f, n: vec3f, @flat look: vec4f, @flat power: f32 }
@vertex fn corner(in: In) -> Vary {
  let o = thing(in.slot);
#if SKIN
  let B = bent(o.more.y, in.skinIndex, in.skinWeight); let q = vec4f(in.position, 1); let at = vec3f(dot(B.a, q), dot(B.b, q), dot(B.c, q)); let n = vec3f(dot(B.a.xyz, in.normal), dot(B.b.xyz, in.normal), dot(B.c.xyz, in.normal));
#else
  let at = place(o, in.position); let n = face(o, in.normal);
#endif
  // It always lies behind whoever left it: as deep as if it stood a little farther away.
  var clip = g.viewProj * vec4f(at, 1); let back = g.viewProj * vec4f(at + g.look * o.flash.y, 1); clip.z = back.z / back.w * clip.w; return Vary(clip, at, n, o.tint, o.flash.x);
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let to = g.eye - v.at; let far = length(to); let rim = pow(1.0 - abs(dot(normalize(v.n), to / far)), 1.5); let a = v.look.a * smoothstep(0.15, 0.6, far) * min(0.85, (0.2 + rim * 0.34) * v.power); return vec4f(mix(v.look.rgb, vec3f(1), rim * 0.12) * a, a);
}`
const _c = new Color(), _v = new Vector3(), _w = new Vector3()

export class Ghosts {
  private orders: Order[] = []; private live: Ghost[] = []; /** Copies that are not in use, by what they are copies of. */ private spare = new WeakMap<Mesh, Mesh[]>()
  private material = new Shader({ name: 'ghost', code: CODE, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  constructor(readonly g: Game, readonly scene: Scene) {}
  /** Takes a note; the copy is made before the next drawing. */
  ask(e: Entity, o: GhostOptions = {}) {
    check(o, 'GhostOptions', 'g.ghost'); if (!(e instanceof Entity)) fail('g.ghost() needs an entity first.', "Example: g.ghost(hero, { color: 'cyan', count: 5 }).")
    if (this.orders.length < 40) this.orders.push({ e, o, left: Math.max(1, Math.round(o.count ?? 1)), wait: 0 })
  }
  /** Takes a copy of every player away again at once, while a scene is made ready, and has its shaders translated behind those of the first picture: so the first dash of each has its after-images, whatever they look like. */
  ready() {
    const { g } = this, all: Mesh[] = []
    for (const { entity: e } of g.players) { if (!e) continue; this.copy(e, {}); for (const m of this.live.pop()?.meshes ?? []) { m.removeFromParent(); const of = m.userData.of as Mesh | undefined; if (of) this.spare.set(of, [m]); all.push(m) } }
    if (all.length) void g.render.pipeline.foresee(all, g.camera.three)
  }
  private copy(e: Entity, o: GhostOptions) {
    const g = this.g, most = g.render.quality.name === 'low' ? 4 : 14; while (this.live.length >= most) this.end(this.live.shift()!)
    const { r, g: green, b } = toColor(o.color ?? '#7fc8ff', _c), x = e as any, own = e._alone(), ob = own ?? e._ob, near = Math.max(0.25, (x.radius ?? 0.4) * 1.8), ghost: Ghost = { of: e, at: e._ob.position.clone(), near, meshes: [], age: 0, life: o.seconds ?? 0.35, look: new Vector4(r, green, b, 1), how: new Vector4(o.power ?? 1, near) }; if (!own) ob.updateWorldMatrix(true, true) /* its bones stand where they were in the last picture */
    const add = (c: Mesh) => { (c as any).paint = { tint: ghost.look, flash: ghost.how }; c.frustumCulled = c.castShadow = false; c.renderOrder = 40; this.scene.add(c); ghost.meshes.push(c) }
    ob.traverseVisible((n) => {
      const m = n as SkinnedMesh; if (!m.isMesh || /_lod\d$/.test(m.name) || !(m.layers.mask & 1) || !m.geometry.attributes.normal) return; const a = m.material as any; if (!Array.isArray(a) && (a.transparent || a.visible === false)) return
      let c: any = this.spare.get(m)?.pop()
      if (!c) { if (m.isSkinnedMesh) { c = new SkinnedMesh(m.geometry, this.material); c.bindMode = m.bindMode; c.bind(new Skeleton(m.skeleton.bones.map((b) => ({ matrixWorld: b.matrixWorld.clone() }) as Bone), m.skeleton.boneInverses), m.bindMatrix) } else c = new Mesh(m.geometry, this.material); c.matrixAutoUpdate = false; c.userData.of = m }
      if (m.isSkinnedMesh) { m.skeleton.bones.forEach((b, i) => c.skeleton.bones[i].matrixWorld.copy(b.matrixWorld)); c.bindMatrixInverse.copy(m.bindMatrixInverse) }
      if (own) { m.updateMatrixWorld(); e._ob.updateMatrix(); c.matrix.multiplyMatrices(e._ob.matrix, m.matrixWorld) } else c.matrix.copy(m.matrixWorld)
      c.matrixWorldNeedsUpdate = true; add(c)
    })
    // Creatures are drawn all together: a still copy of one stands in for it.
    if (!ghost.meshes.length && x.still) { const c = x.still(this.material) as Mesh; c.userData.own = true; add(c) }
    if (ghost.meshes.length) this.live.push(ghost)
  }
  private end(x: Ghost) { for (const m of x.meshes) { m.removeFromParent(); const of = m.userData.of as Mesh | undefined; if (of) (this.spare.get(of) ?? this.spare.set(of, []).get(of)!).push(m); else if (m.userData.own) m.geometry.dispose() } }
  frame(dt: number) {
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const q = this.orders[i]; if (!q.e.alive) { this.orders.splice(i, 1); continue }
      q.wait -= dt; if (q.wait > 0) continue; if (this.g.fx.system.eye(q.e.pos).distanceTo(q.e.pos) < 90) this.copy(q.e, q.o); q.wait += q.o.every ?? 0.045; if (--q.left <= 0) this.orders.splice(i, 1)
    }
    if (this.live.length) this.g.camera.three.getWorldDirection(_v)
    for (let i = this.live.length - 1; i >= 0; i--) { const x = this.live[i]; x.age += dt; x.how.y = x.near + clamp(_w.subVectors(x.of._ob.position, x.at).dot(_v), 0, 6); const k = 1 - x.age / x.life; if (k <= 0) { this.end(x); this.live.splice(i, 1) } else x.look.w = k * k }
  }
  get count() { return this.live.length }
  clear() { for (const x of this.live) this.end(x); this.live.length = 0; this.orders.length = 0 }
}
