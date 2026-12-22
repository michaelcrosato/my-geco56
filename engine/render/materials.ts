import { Color, DoubleSide, FrontSide, Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, RepeatWrapping, Texture, Vector2, Vector4 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, fail, closest } from '../core/errors'
import { toColor, type Tint } from '../core/math'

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

const NAMED = /^(#|rgb|hsl)/i
export class Materials {
  private cache = new Map<string, Material>()
  constructor(readonly g: Game) {}
  /** Turns any description into a material. The same description always gives the same material, so it is cheap to repeat. */
  get(m: MaterialLike | undefined, where = 'mat'): Material {
    if (m instanceof Material) return m
    if (m === undefined) return this.get('#cfcfcf')
    if (typeof m === 'object' && !(m instanceof Color)) { check(m, 'MaterialOptions', where); const { map, ...rest } = m as MaterialOptions; return this.cached(JSON.stringify(rest) + (map?.uuid ?? ''), () => this.build(m as MaterialOptions, where)) }
    return this.cached(String(m instanceof Color ? m.getHexString() + '!' : m), () => {
      if (typeof m === 'string' && this.g.assets.has('material', m)) return this.build({ base: m }, where)
      if (typeof m === 'string' && !NAMED.test(m) && !(m.toLowerCase() in Color.NAMES)) {
        const all: string[] = this.g.tool.catalog?.material ?? this.g.assets.names('material')
        if (all.includes(m)) throw this.g.assets.missing('material', m, where)
        const near = closest(m, [...all, ...Object.keys(Color.NAMES)])
        fail(`${where}: "${m}" is neither a library material nor a colour.`, `${near.length ? `Did you mean ${near.map((x) => `"${x}"`).join(', ')}? ` : ''}Use a colour like '#c08040' or search: ./geco find --kind material ${m.split('_')[0]}`)
      }
      return this.build({ color: m as Tint }, where)
    })
  }
  private cached(key: string, make: () => Material) { let m = this.cache.get(key); if (!m) this.cache.set(key, m = make()); return m }
  private build(o: MaterialOptions, where: string): Material {
    const color = toColor(o.color ?? '#ffffff', new Color()), side = o.both ? DoubleSide : FrontSide
    if (o.flat) return new MeshBasicMaterial({ color, map: o.map ?? null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side })
    const phys = o.glass || o.coat
    const m: any = phys ? new MeshPhysicalMaterial() : new MeshStandardMaterial()
    m.color.copy(color); m.roughness = o.rough ?? 0.78; m.metalness = o.metal ?? 0; m.side = side; m.flatShading = !!o.facets
    if (o.base) {
      const lib = this.g.assets.need('material', o.base, where), tex = (k: string) => { const t = this.g.assets.has('texture', `${o.base}/${k}`) ? this.g.assets.texture(`${o.base}/${k}`) : null; return t }
      m.map = tex('color'); m.normalMap = tex('normal'); const orm = tex('orm'); if (orm) { m.aoMap = m.roughnessMap = m.metalnessMap = orm; m.roughness = o.rough ?? 1; m.metalness = o.metal ?? (lib.metal ? 1 : 0) }
      m.normalScale = new Vector2(1, 1).multiplyScalar(lib.bump ?? 1); m.userData.tile = o.tile ?? lib.tile ?? 2
      const glow = tex('glow'); if (glow) { m.emissiveMap = glow; m.emissive.set('#ffffff'); m.emissiveIntensity = o.power ?? lib.glow ?? 1.6 }
      if (lib.cut) { const fine = this.g.render.quality.msaa > 0; m.alphaToCoverage = fine; m.alphaTest = fine ? 0 : lib.cut; m.side = DoubleSide }
    }
    if (o.map) { m.map = o.map; m.map.wrapS = m.map.wrapT = RepeatWrapping }
    if (o.tile) m.userData.tile = o.tile
    if (o.glow !== undefined) { toColor(o.glow, m.emissive); m.emissiveIntensity = o.power ?? 1.6 }
    if ((o.opacity ?? 1) < 1) { m.transparent = true; m.opacity = o.opacity }
    if (o.glass) { m.transparent = true; m.opacity = o.opacity ?? 0.28; m.roughness = o.rough ?? 0.05; m.clearcoat = 1; m.envMapIntensity = 1.6 }
    if (o.coat) { m.clearcoat = o.coat; m.clearcoatRoughness = 0.12 }
    m.name = o.base ?? 'plain'; return m
  }
  /** Gives a thing its own copy of its materials, so it can be tinted alone. */
  own(object: Object3D) {
    if (object.userData.ownMaterials) return; object.userData.ownMaterials = true; const seen = new Map<Material, Material>()
    const copy = (m: Material) => { let c = seen.get(m); if (!c) { c = m.clone(); c.userData = { ...m.userData, gTint: { value: new Vector4(0, 0, 0, 0) } }; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; if ((m as any).defines) (c as any).defines = { ...(m as any).defines }; seen.set(m, c) } return c }
    object.traverse((o) => { const m = o as Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(copy) : copy(m.material) })
  }
  tint(e: Entity, c: Tint | null, amount: number) {
    this.own(e.object); const col = c === null ? null : toColor(c, new Color())
    e.object.traverse((o) => { const m = (o as Mesh).material as any; if (!m) return; for (const x of Array.isArray(m) ? m : [m]) x.userData.gTint?.value.set(col?.r ?? 0, col?.g ?? 0, col?.b ?? 0, col ? amount : 0) })
  }
}
declare module '../game' { interface Game { materials: Materials; /** Makes a material from a colour, a library name or options. */ mat(m: MaterialLike): Material } }
export const materialsPlugin: Plugin = {
  name: 'materials',
  install(g) {
    g.materials = new Materials(g); g.mat = (m) => g.materials.get(m, 'g.mat'); g._tint = (e, c, a) => g.materials.tint(e, c, a)
    // Models of a kit share one texture, so they can share one material and be drawn together.
    const shared = new Map<string, Material>()
    g.assets.eachModel((md) => {
      md.root.traverse((o) => {
        const mesh = o as Mesh; if (!mesh.isMesh) return
        mesh.castShadow = mesh.receiveShadow = true
        const sway = mesh.geometry.attributes._gsway; if (sway) mesh.geometry.setAttribute('gSway', sway)
        const fix = (m: any) => {
          const x = m.userData ?? {}, key = [x.map ?? '', !!sway, m.name, m.color?.getHexString(), m.emissive?.getHexString(), m.emissiveIntensity, m.opacity, m.transparent, m.side, m.alphaTest, m.vertexColors, !!mesh.geometry.attributes.color, !!m.map].join('|')
          if (m.map) return m
          let s = shared.get(key) as any
          if (!s) {
            s = m; shared.set(key, s)
            const t = (k: string) => x[k] && g.assets.has('texture', x[k]) ? g.assets.texture(x[k]) : null
            s.map = t('map') ?? s.map; s.normalMap = t('normalMap') ?? s.normalMap; const orm = t('ormMap'); if (orm) { s.roughnessMap = s.metalnessMap = orm; s.aoMap = orm }
            s.emissiveMap = t('emissiveMap') ?? s.emissiveMap
            if (sway) s.defines = { ...s.defines, GECO_WIND: '0.35' }
            if (s.alphaTest > 0) { s.alphaToCoverage = true; s.transparent = false; s.side = DoubleSide }
          }
          return s
        }
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fix) : fix(mesh.material)
      })
    })
  },
}
