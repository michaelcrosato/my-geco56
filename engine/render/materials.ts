import { Box3, BoxGeometry, Color, DoubleSide, FrontSide, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, RepeatWrapping, Texture, Vector2, Vector3, Vector4 } from 'three'
import type { Paint } from '../gpu/draw'
import { hook } from '../gpu/shader'
import { WEAR } from '../gpu/surface'
import { cards, leafy, sway } from './leafy'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, fail, closest } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { worldNoise } from '../world/bake'

/** How a surface looks. */
export interface MaterialOptions {
  /** A library material to start from, such as 'brick_red'. Search: ./geco find --kind material brick */
  base?: string
  color?: Tint
  /** 0 is a mirror, 1 is chalk. */
  rough?: number
  /** 0 or 1: is it bare metal? */
  metal?: number
  /** Shines by itself: a colour. */
  glow?: Tint
  /** Strength of the glow. Above 1 it blooms. */
  power?: number
  /** Below 1 it is see-through. */
  opacity?: number
  /** Clear like glass. */
  glass?: boolean
  /** Lacquer on top, as on cars. 0..1 */
  coat?: number
  /** Metres covered by one repeat of the texture. */
  tile?: number
  /** Ignores light, always this colour. */
  flat?: boolean
  /** Flat facets instead of smooth shading. */
  facets?: boolean
  /** Your own three.js texture for the colour. */
  map?: Texture
  /** Draw both sides. */
  both?: boolean
}
/** A colour, a library material name, options, or your own three.js material. */
export type MaterialLike = Tint | MaterialOptions | Material

const NAMED = /^(#|rgb|hsl)/i, WORN = { name: 'age', vary: 'old: vec3f', world: 'v.old = (m.wearM * vec4f(w, 1)).xyz;', defs: WEAR, worn: 's = worn(s, v.old, spot.flat.y);' }, _c = new Color(), _b = new Box3(), _m = new Matrix4().makeScale(0, 0, 0), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3()
export class Materials {
  private cache = new Map<string, Material>(); /** What the scene before has asked for: whoever starts again asks for the same. Nothing older is kept, for a game may bring a new picture or a new colour every time. */ private before = new Map<string, Material>()
  constructor(readonly g: Game) {}
  /** @internal Is that a surface of this game, or a colour? base: only the first will do. */
  knows(name: string, base = false) { return this.g.assets.has('material', name) || !base && (NAMED.test(name) || name.toLowerCase() in Color.NAMES) }
  /** Turns any description into a material. The same description always gives the same material, so it is cheap to repeat. */
  get(m: MaterialLike | undefined, where = 'mat'): Material {
    if (m instanceof Material) return m
    if (m === undefined) return this.get('#cfcfcf')
    if (typeof m === 'object' && !(m instanceof Color)) { check(m, 'MaterialOptions', where); const { map, ...rest } = m as MaterialOptions; return this.cached(JSON.stringify(rest) + (map?.uuid ?? ''), () => this.build(m as MaterialOptions, where)) }
    return this.cached(String(m instanceof Color ? m.getHexString() + '!' : m), () => {
      if (typeof m === 'string' && this.g.assets.has('material', m)) return this.build({ base: m }, where)
      if (typeof m === 'string' && !this.knows(m)) {
        const all: string[] = this.g.tool.catalog?.material ?? this.g.assets.names('material')
        if (all.includes(m)) throw this.g.assets.missing('material', m, where)
        const near = closest(m, [...all, ...Object.keys(Color.NAMES)])
        fail(`${where}: "${m}" is neither a library material nor a colour.`, `${near.length ? `Did you mean ${near.map((x) => `"${x}"`).join(', ')}? ` : ''}Use a colour like '#c08040' or search: ./geco find --kind material ${m.split('_')[0]}`)
      }
      return this.build({ color: m as Tint }, where)
    })
  }
  private cached(key: string, make: () => Material) { let m = this.cache.get(key); if (!m) { const was = this.before.get(key), fresh = make(); this.cache.set(key, m = was && untouched(was, fresh) ? was : fresh) } return m }
  private build(o: MaterialOptions, where: string): Material {
    const color = toColor(o.color ?? '#ffffff', new Color()), side = o.both ? DoubleSide : FrontSide
    if (o.flat) return new MeshBasicMaterial({ color, map: o.map ?? null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side })
    const phys = o.glass || o.coat
    const m: any = phys ? new MeshPhysicalMaterial() : new MeshStandardMaterial()
    m.color.copy(color); m.roughness = o.rough ?? 0.78; m.metalness = o.metal ?? 0; m.side = side; m.flatShading = !!o.facets
    if (o.base) {
      const lib = this.g.assets.need('material', o.base, where), tex = (k: string) => { const t = this.g.assets.has('texture', `${o.base}/${k}`) ? this.g.assets.texture(`${o.base}/${k}`) : null; return t }
      m.map = tex('color'); m.normalMap = tex('normal'); const orm = tex('orm'); if (orm) { m.aoMap = m.roughnessMap = m.metalnessMap = orm; m.roughness = o.rough ?? 1; m.metalness = o.metal ?? (lib.metal ? 1 : 0) }
      m.normalScale = new Vector2(1, 1).multiplyScalar(lib.bump ?? 1); m.userData.tile = o.tile ?? lib.tile ?? 2; if (orm) m.userData.rough = lib.rough
      const glow = tex('glow'); if (glow) { m.emissiveMap = glow; m.emissive.set('#ffffff'); m.emissiveIntensity = o.power ?? lib.glow ?? 1.6 }
      if (lib.cut) { m.alphaToCoverage = true; m.alphaTest = lib.cut /* where a pixel has one sample only: the player may change the quality at any time */; m.side = DoubleSide }
    }
    if (o.map) { m.map = o.map; m.map.wrapS = m.map.wrapT = RepeatWrapping; if (o.map.userData.whole) m.userData.tile = 0 }
    if (o.tile) m.userData.tile = o.tile
    if (o.glow !== undefined) { toColor(o.glow, m.emissive); m.emissiveIntensity = o.power ?? 1.6 }
    if ((o.opacity ?? 1) < 1) { m.transparent = true; m.opacity = o.opacity }
    if (o.glass) { m.transparent = true; m.opacity = o.opacity ?? 0.28; m.roughness = o.rough ?? 0.05; m.clearcoat = 1; m.envMapIntensity = 1.6; m.depthWrite = false; m.userData.skin = true /* a surface, and yet fire behind it is seen */ }
    if (o.coat) { m.clearcoat = o.coat; m.clearcoatRoughness = 0.12 }
    m.name = o.base ?? 'plain'; return m
  }
  /** Gives a thing its own copy of its materials, for changes that no other wearer should see. Tints and flashes do not need it. */
  own(object: Object3D) {
    if (object.userData.ownMaterials) return; object.userData.ownMaterials = true; const seen = new Map<Material, Material>()
    /** A picture that is drawn anew all the time, such as the light of an engine, cannot be copied with its material. */ const live = (m: any) => Object.values(m.uniforms ?? {}).some((u: any) => u?.value?.isRenderTargetTexture || u?.value?.isSheet)
    const copy = (m: Material) => { if (live(m)) return m; let c = seen.get(m); if (!c) { c = m.clone(); c.userData = { ...m.userData }; seen.set(m, c) } return c }
    object.traverse((o) => { const m = o as Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(copy) : copy(m.material) })
  }
  private each(e: Entity, fn: (m: any) => void) { e.object.traverse((o) => { const m = (o as Mesh).material as any; if (m) for (const x of Array.isArray(m) ? m : [m]) fn(x) }) }
  private paints = new WeakMap<Object3D, Paint & { tint: Vector4; flash: Vector4 }>()
  /** What an entity wears over its materials. All its meshes share it; no material is copied for it. */
  paint(object: Object3D): Paint & { tint: Vector4; flash: Vector4 } { let p = this.paints.get(object); if (!p) this.paints.set(object, p = { tint: new Vector4(0, 0, 0, 0), flash: new Vector4(0, 0, 0, 0), fill: 0 }); object.traverse((o) => { if ((o as Mesh).isMesh) (o as any).paint ??= p }); return p }
  private dye(e: Entity, key: 'tint' | 'flash', c: Tint | null, amount: number) { const col = c === null ? null : toColor(c, _c); this.paint(e.object)[key].set(col?.r ?? 0, col?.g ?? 0, col?.b ?? 0, col ? amount : 0) }
  tint(e: Entity, c: Tint | null, amount: number) { this.dye(e, 'tint', c, amount) }
  private lit = new Map<Entity, { left: number; seconds: number; amount: number }>()
  flash(e: Entity, c: Tint | null, amount: number, seconds: number) { this.dye(e, 'flash', c, amount); if (c === null) this.lit.delete(e); else this.lit.set(e, { left: seconds, seconds, amount }) }
  private worn = new Map<Entity, Matrix4>()
  wear(e: Entity, amount: number) {
    if (!(amount >= 0 && amount <= 1)) fail(`${e.label}.wear(${amount}) is out of range.`, '0 is new, 0.5 weathered, 1 a ruin.'); if (!amount && !this.worn.has(e)) return
    const was = this.worn.get(e); if (was) { this.each(e, (x) => { if (x.userData.wear) x.userData.wear.value.x = amount }); return }
    const M = new Matrix4(); this.own(e.object); this.worn.set(e, M); e.object.updateWorldMatrix(true, true); this.place(e, M)
    const box = _b.setFromObject(e.object), tall = Math.max(0.1, box.max.y - box.min.y), wide = Math.max(tall, box.max.x - box.min.x, box.max.z - box.min.z), noise = { value: worldNoise(this.g) }, wear = { value: new Vector4(amount, clamp(tall * 0.22, 0.05, 1), clamp(5 / wide, 0.5, 6), (e.id * 0.37) % 7) }
    const old = { ...WORN, uniforms: { wear, wearM: { value: M }, wearNoise: noise } }; this.each(e, (x) => { if (x.isMeshBasicMaterial || x.isShader || x.userData.wear) return; x.userData.wear = wear; hook(x, old) })
  }
  /** Its stains stay on it when it moves. */
  private place(e: Entity, M: Matrix4) { e._ob.matrixWorld.decompose(_p, _q, _s); M.compose(_p, _q, _s.set(1, 1, 1)).invert() }
  /** @internal */ frame(dt: number) {
    for (const [e, f] of this.lit) { f.left -= dt; const a = !e.alive && !e._ob.parent || f.left <= 0 ? 0 : f.amount * Math.min(1, f.left / f.seconds * 2.5 || 1); if (f.seconds !== Infinity || !a) this.paint(e.object).flash.w = a; if (!a) this.lit.delete(e) }
    for (const [e, M] of this.worn) if (e._ob.parent) { e._ob.updateWorldMatrix(true, false); if (!e._ob.matrixWorld.equals(e._ob.userData.wornAt ?? _m)) { (e._ob.userData.wornAt ??= new Matrix4()).copy(e._ob.matrixWorld); this.place(e, M) } } else if (!e.alive) this.worn.delete(e)
  }
  /** @internal */ clear() { this.before = this.cache; this.cache = new Map(); this.lit.clear(); this.worn.clear() }
}
/** Is it as it was made? A game may have painted it, faded it out or hung a hook on it: whoever starts again wants none of that. */
const untouched = (a: any, b: any): boolean => !a.hooks && Object.keys(b).every((k) => k === 'uuid' || k === 'defines' || a[k] === b[k] || (k === 'userData' ? Object.keys(a[k]).length === Object.keys(b[k]).length && untouched(a[k], b[k]) : !!a[k]?.equals?.(b[k])))
const ANY = new BoxGeometry()
declare module '../game' { interface Game { materials: Materials; /** Makes a material from a colour, a library name or options. */ mat(m: MaterialLike): Material } }
export const materialsPlugin: Plugin = {
  name: 'materials',
  install(g) {
    g.materials = new Materials(g); g.mat = (m) => g.materials.get(m, 'g.mat'); g._tint = (e, c, a) => g.materials.tint(e, c, a); g._flash = (e, c, a, s) => g.materials.flash(e, c, a, s); g._wear = (e, a) => g.materials.wear(e, a)
    // Models of a kit share one texture, so they can share one material and be drawn together.
    const shared = new Map<string, Material>()
    g.assets.eachModel((md) => {
      md.root.traverse((o) => {
        const mesh = o as Mesh; if (!mesh.isMesh) return
        mesh.receiveShadow = true; mesh.castShadow = ![mesh.material].flat().every((m: any) => m.transparent) // glass and wire throw no solid shadow
        const sways = mesh.geometry.attributes._gsway; if (sways) mesh.geometry.setAttribute('gSway', sways)
        const fix = (m: any) => {
          const x = m.userData ?? {}, key = [x.map ?? '', !!sways, m.name, m.color?.getHexString(), m.emissive?.getHexString(), m.emissiveIntensity, m.opacity, m.transparent, m.side, m.alphaTest, m.vertexColors, !!mesh.geometry.attributes.color, !!m.map].join('|')
          if (m.map) return m
          let s = shared.get(key) as any
          if (!s) {
            s = m; shared.set(key, s)
            const t = (k: string) => x[k] && g.assets.has('texture', x[k]) ? g.assets.texture(x[k]) : null
            s.map = t('map') ?? s.map; s.normalMap = t('normalMap') ?? s.normalMap; const orm = t('ormMap'); if (orm) { s.roughnessMap = s.metalnessMap = orm; s.aoMap = orm }
            s.emissiveMap = t('emissiveMap') ?? s.emissiveMap
            if (s.alphaTest > 0 && (x.leaf || /^real\/.*(fern|grass|nettle|celandine|shrub|dandelion|periwinkle|gazania)/.test(x.map ?? ''))) shared.set(key, s = leafy(s, { sway: !!sways, shaded: !!mesh.geometry.attributes.color }))
            else { if (s.alphaTest > 0) { s.alphaToCoverage = true; s.transparent = false; s.side = DoubleSide; cards(s) } if (sways) sway(s, 0.35) }
          }
          return s
        }
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fix) : fix(mesh.material)
      })
    })
  },
  /** Shots, loot, crates: whatever a game makes in play of a colour and a ready shape has its shader from the start, smooth, with facets, or as one of many. */
  sceneReady(g) { const m = g.mat('#888888'); void g.render.pipeline.foresee([new Mesh(ANY, m), new Mesh(ANY, g.mat({ color: '#888888', facets: true })), new InstancedMesh(ANY, m, 1)].map((x) => Object.assign(x, { castShadow: true })), g.camera.three) },
  frame(g, dt) { g.materials.frame(dt) }, sceneEnd(g) { g.materials.clear() },
}
