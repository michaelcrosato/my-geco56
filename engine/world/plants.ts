// Puts plants, rocks and landmarks where they would grow: in clumps, by the water, under trees, away from paths.
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import * as plain from '../core/flat'
import { Kept } from '../core/kept'
import { Rng, clamp, noise2, smooth } from '../core/math'
import { partsOf, type Part } from '../render/batch'
import { Prop } from './props'
import { dropPictures, flatFrom, flatPicture } from './far'
import { Crowd, type CrowdItem, type CrowdKind } from './crowd'
import { crystalMaterial, floraMaterial, leafPictures, rockMaterial, Shape, type Stem } from './flora'
import { looseStone, type Ground } from './ground'
import type { Ember } from './glow'
import type { Land } from './land'
import { SPECIES, type Species } from './species'
import type { Terrain } from './terrain'
import { gearOf, type Bar, type Trunk } from '../char/skills'
import type { Woods } from './wide/woods'

export interface PlantRule {
  /** Species, or a list to mix. */ what: string | string[]
  /** How many to a hectare (100 by 100 metres) where they like it best. */ per: number
  scale?: [number, number]
  /** Steepest and least steep ground, as rise per metre. Default [0, 0.55]. */ slope?: [number, number]
  /** Metres above the water: [lowest, highest]. Default [0.5, 1000]. */ up?: [number, number]
  /** Grows in clumps: metres from clump to clump, and how much stays bare, 0..1. */ clump?: [number, number]; /** Shares its clumps with others of the same number. */ set?: number
  /** Only close to one of these. */ by?: 'tree' | 'rock'; /** Within this many metres of it. */ reach?: number
  /** Metres to keep from paths. Default 1.2. */ path?: number
  /** Density beyond the border of the play area, compared with inside: 0 none. */ beyond?: number; /** Only beyond the border, or only within. */ only?: 'edge' | 'inside'
  /** Metres to keep from the middle, where players start. */ clear?: number
  /** Lies on the water instead of the ground. */ float?: boolean
}
/** A circle of ground that is taken. */
export interface Taken { x: number; z: number; r: number; tree?: boolean; rock?: boolean; item?: CrowdItem; body?: any; entity?: Entity; /** How far below the ground it stands. */ sink?: number; /** Kept free for a building: only what the game itself puts there may stand on it. */ site?: boolean; /** Grew by itself; nobody placed it. */ wild?: boolean; /** Has a height of its own, whatever the ground under it does. */ high?: boolean; /** Lies on water, and rises and falls with it. */ afloat?: boolean; /** An entity: how high the ground was where it was set down. */ foot?: number; /** Is not there any more. */ gone?: boolean; /** Light it throws on the ground. */ ember?: Ember; /** Its trunk as it grew here, for whoever climbs it, and what that is to him once he is near. */ stem?: { of: Stem; yaw: number; wide: number; high: number; y: number }; pole?: Bar }
/** Shapes of plants and stones: a landscape has some two hundred. */ const grown = new Kept<BufferGeometry>(400, 'plant', plain.flat, plain.full), names = new Map<Species, number | string>()
const NONE: Taken[] = [], weed = (t: Taken) => !!t.wild && !t.tree && t.r < 1.3
const _m = new Matrix4(), _q = new Quaternion(), _q2 = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), _n = new Vector3()

/** Up to so many metres from its middle a thing is looked for in the cells round a place. */ const ROOMY = 7
/** A trunk as somebody climbs it: along the very pieces it is drawn of. */
function poleOf(t: Taken): Bar {
  const { of, yaw, wide, high, y: foot } = t.stem!, c = Math.cos(yaw) * wide, s = Math.sin(yaw) * wide, n = of.pieces, X: number[] = [], Y: number[] = [], Z: number[] = [], R: number[] = []
  for (let k = 0; k <= n; k++) { const [x, y, z] = k ? of.axis(k / n) : [0, -0.25, 0]; X.push(x * c + z * s); Y.push(y * high); Z.push(z * c - x * s); R.push(of.thick(k / n) * wide) }
  let i = 1, u = 0; const find = (y: number) => { i = 1; while (i < n && Y[i] < y) i++; u = clamp((y - Y[i - 1]) / (Y[i] - Y[i - 1])) }, mix = (a: number[]) => a[i - 1] + (a[i] - a[i - 1]) * u
  const trunk: Trunk = { leaf: of.leaf, thick(y) { find(y); return mix(R) }, at(y, out) { find(y); return out.set(mix(X), 0, mix(Z)) } }
  // What stands here is no entity: it only has a place, and is there until somebody fells it.
  const _ob = new Object3D(), e = { _ob, pos: _ob.position.set(t.x, foot, t.z), quat: _ob.quaternion, scale: _ob.scale, yaw: 0, data: { surface: 'wood' }, get alive() { return !t.gone } } as unknown as Entity
  return Object.freeze({ e, kind: 'pole', long: of.tall * high - of.under, half: R[1], rise: 0, every: 0, trunk })
}

export class Plants {
  readonly crowd: Crowd; readonly taken: Taken[] = []; /** What glows and lights the ground. */ readonly embers: Ember[] = []; private crystalLight: Color
  readonly flora: Material; readonly crystal: Material; /** Plain rounded shapes instead of leaves. */ readonly toy: boolean; /** Weak devices get one shape of each kind: fewer things to draw. */ /** @internal */ readonly plain: boolean; /** @internal Of a land of kilometres: what has grown there by itself. */ woods?: Woods
  private grid = new Map<number, Taken[]>(); /** What is too large for one of its cells: level sites. */ private broad: Taken[] = []; private mats: Material[] = []
  constructor(readonly g: Game, readonly terrain: Pick<Terrain, 'height' | 'gradient'>, ground: Ground | null, o: { crystals?: [string, string, string]; mossy?: number; glow?: number; toy?: boolean } = {}) {
    const light = o.crystals ?? ['#2a3aa8', '#5a8cff', '#d8f4ff']; this.crystalLight = new Color(light[1]).lerp(new Color(light[2]), 0.25); this.toy = !!o.toy; this.plain = g.render.quality.name === 'low' && !g.net?.enabled /* online, stones must have the same shape on every machine */
    this.crowd = new Crowd(g); g.scene.add(this.crowd.root); this.flora = floraMaterial(g, o.glow ?? 0.6); this.rock = () => rockMaterial(o.toy ? null : ground ?? looseStone(g), { top: o.mossy ?? 0.6, color: o.toy ? ground?.spec.layers.cliff.colors[1] : undefined }); this.crystal = crystalMaterial(light as [string, string, string], 0.95); this.mats.push(this.flora, this.crystal); gearOf(g).woods.push(this)
  }
  /** The first tree here that somebody can climb. Trunks lean, so those that stand a little further off count as well. */
  trunk<T>(x: number, z: number, who: T, ok: (who: T, r: Bar) => boolean): Bar | undefined {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of this.grid.get(this.key(x + i * 8, z + j * 8)) ?? NONE) if (t.stem && Math.abs(t.x - x) < 4 && Math.abs(t.z - z) < 4 && ok(who, t.pole ??= poleOf(t))) return t.pole
    return this.woods?.near(x, z, (t) => ok(who, t.pole ??= poleOf(t)))?.pole
  }
  private rock: () => Material; private _stone?: Material
  /** What rocks are made of. */
  get stone() { if (!this._stone) this.mats.push(this._stone = this.rock()); return this._stone }
  /** One plant's geometry, in the style of this world. */
  shape(sp: Species, variant: number, lod: number) {
    const bare = this.g.render.quality.name === 'low'; let n = names.get(sp); if (n === undefined) names.set(sp, n = Object.keys(SPECIES).find((k) => SPECIES[k] === sp) ?? names.size)
    Shape.toy = this.toy; Shape.bare = bare; try { return grown.get([n, variant, lod, this.toy, bare].join(), () => sp.make(variant, this.toy && sp.skin === 'stone' ? Math.min(2, lod + 1) : lod), typeof n === 'string') } finally { Shape.toy = Shape.bare = false /* also for what a landmark makes next, whether it was there already or not */ }
  }
  /** @internal */ kind(sp: Species, variant: number, name = ''): CrowdKind {
    if (sp.model) { const k = this.model(name); return { ...k, shadow: sp.shadow, far: sp.far ?? k.far, detail: sp.detail ?? k.detail, tinted: true } }
    const material = sp.skin === 'stone' ? this.stone : sp.skin === 'crystal' ? this.crystal : this.flora
    const lods: CrowdKind['lods'] = [0, 1, 2].map((l) => [{ geo: this.shape(sp, variant, l), material }]), radius = lods[0][0].geo.boundingSphere!.radius, k: CrowdKind = { lods, radius, shadow: sp.shadow, far: sp.far, detail: sp.detail, tinted: !!sp.vary, yields: !sp.skin && !sp.flat }
    // From where on a tree is no higher than its photo a photo does as well: the simplest shape is only left for shadows.
    if (name && !sp.skin && radius > 2.2) { k.mid = k.flat = flatFrom(this.g.render.quality, radius) * (sp.detail ?? 1); lods.push([flatPicture(this.g, `${name}/${variant}/${this.toy}`, lods[this.toy ? 1 : 0] /* as a toy it has knobs only close by */, leafPictures(this.g), this.crowd.horizon)]) } return k
  }
  /** A library model as a crowd: its nodes flattened, its simpler versions as levels of detail. */
  model(name: string): CrowdKind {
    const md = this.g.assets.model(name, 'g.scatter'), parts = partsOf(md.root), n = Math.max(1, ...parts.map((p) => p.lods.length)), lods = Array.from({ length: n }, (_, l) => parts.map((p) => ({ geo: flat(p.lods[Math.min(l, p.lods.length - 1)], p.local), material: p.material as Material })))
    let r = 0.1; for (const p of lods[0]) { const b = p.geo.boundingSphere!; r = Math.max(r, b.center.length() * 0.5 + b.radius) } const leafy = lods[0].some((p) => (p.material as any).userData.leaf); if (leafy && r > 2.2) return { lods: [...lods.slice(0, 3), [flatPicture(this.g, name, lods[0], undefined, this.crowd.horizon)]], radius: r, yields: true, flat: r * 5.6, detail: 0.2, far: 420 }
    return { lods, radius: r, yields: md.meta.col === 'trunk' }
  }
  private looks = new Map<string, Species>()
  /** A library model as something that grows: what it needs to know follows from its size and shape. */
  look(name: string): Species | undefined {
    const had = SPECIES[name] ?? this.looks.get(name); if (had) return had; const meta = this.g.assets.meta('model', name); if (!meta) return
    const [w, h, d] = meta.size ?? [1, 1, 1], wide = Math.max(w, d), tree = meta.col === 'trunk', stone = /rock|boulder|cliff/.test(name), solid = !['none', undefined].includes(meta.col as any), sp: Species = {
      make: () => { throw new Error(name) }, model: true, skin: stone ? 'stone' : undefined, solid: tree ? (meta as any).trunk?.[0] ?? 0.2 : solid ? wide * 0.4 : 0, high: tree ? h * 0.6 : h, hull: solid && !tree, room: tree ? clamp(wide * 0.2, 0.8, 2.1) : wide * (stone ? 0.4 : 0.32), shadow: h > 0.55, far: tree || wide > 3.5 ? undefined : h > 1 || stone || solid ? 130 : h * wide > 0.12 ? 46 : 30, detail: tree ? undefined : wide > 1.4 ? 0.6 : 0.5, vary: tree ? 0.09 : stone ? 0.06 : 0.12, tilt: tree ? 0 : stone ? 0.7 : 0.8, sink: stone ? h * 0.14 : name.includes('stump') || name.includes('fallen') ? 0.06 : 0 }
    this.looks.set(name, sp); return sp
  }
  private key(x: number, z: number) { return (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096 }
  /** Marks ground as taken: by a thing of the game for as long as that is there. */
  take(t: Taken) { if (t.entity) { t.foot = this.terrain.height(t.x, t.z); t.entity.on('remove', () => this.untake(t)) } this.taken.push(t); if (t.r > ROOMY) { this.broad.push(t); return t } const k = this.key(t.x, t.z); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(t); return t }
  /** Gives a glowing one its light. */
  private kindle(t: Taken, sp: Species, scale: number) { const e = sp.glow; if (e) this.embers.push(t.ember = { x: t.x, y: this.terrain.height(t.x, t.z), z: t.z, r: e[0] * scale, power: e[1], color: e[2] ? new Color(e[2]) : this.crystalLight }); return t }
  private untake(t: Taken) { t.gone = true; if (t.ember) { const i = this.embers.indexOf(t.ember); if (i >= 0) this.embers.splice(i, 1); t.ember = undefined } const i = this.taken.indexOf(t); if (i >= 0) this.taken.splice(i, 1); const b = this.broad.indexOf(t); if (b >= 0) this.broad.splice(b, 1); const c = this.grid.get(this.key(t.x, t.z)); if (c) { const j = c.indexOf(t); if (j >= 0) c.splice(j, 1) } }
  /** Is a circle of ground free? Building sites count as taken unless sites is false, and small wild plants unless weeds is false. */
  free(x: number, z: number, r: number, sites = true, weeds = true) { return this.apart(x, z, r, sites, weeds) && (!this.woods || this.woods.free(x, z, r, weeds)) }
  /** @internal The same without what grows on a land of kilometres by itself. */
  apart(x: number, z: number, r: number, sites = true, weeds = true) { const far = (l: Taken[]) => { for (const t of l) { if (t.site && !sites || !weeds && weed(t)) continue; const d = r + t.r, dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < d * d) return false } return true }; if (!far(this.broad)) return false; const n = Math.ceil((r + ROOMY) / 8); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = this.grid.get(this.key(x + i * 8, z + j * 8)); if (c && !far(c)) return false } return true }
  /** Takes away the small wild plants in a circle, for something the game itself puts there. */
  weed(x: number, z: number, r: number) { this.woods?.clear(x, z, r); const n = Math.ceil((r + 7) / 8), gone: Taken[] = []; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const t of this.grid.get(this.key(x + i * 8, z + j * 8)) ?? NONE) if (weed(t) && (t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r) ** 2) gone.push(t); for (const t of gone) this.remove(t) }

  /** Sets down one of the plants, or a library model. With a tag it becomes an entity. */
  set(name: string, x: number, z: number, rng: Rng, o: { scale?: number; solid?: boolean; tilt?: number; tag?: string; hp?: number; y?: number } = {}): Taken {
    const sp = SPECIES[name]; if (sp && !o.tag) return this.put(name, x, z, rng, o)
    if (sp) {
      const v = rng.int(0, (sp.variants ?? 1) - 1), k = this.kind(sp, v), p = k.lods[0][0], parts = (): Part[] => [{ lods: k.lods.map((l) => l[0].geo), material: p.material, local: new Matrix4(), shadow: sp.shadow !== false }], real = () => { const h = new Object3D(), m = new Mesh(p.geo, p.material); m.castShadow = m.receiveShadow = true; h.add(m); return h }
      const e = new Prop(this.g, { pos: [x, (o.y ?? this.terrain.height(x, z)) - (sp.sink ?? 0), z], rot: Math.round(rng.next() * 6283) / 1000, scale: o.scale, tag: o.tag, hp: o.hp, name }, `flora:${name}/${v}/${p.material.uuid}`, parts, real)
      if (o.solid !== false && (sp.solid || sp.hull)) { const s = (o.scale ?? 1), h = (sp.high ?? 1.5) * s, body = new Mesh(sp.hull ? this.shape(sp, v, 2) : new CylinderGeometry(sp.solid!, sp.solid!, h / s, 8).translate(0, h / s / 2, 0)); const hold = new Object3D(); hold.add(body); this.g.physics.add(e, { body: 'static', shape: sp.hull ? 'hull' : 'cylinder' }, hold) }
      e.tree = !sp.skin; e._batch(); const s = o.scale ?? 1; return this.take(this.kindle({ x, z, r: (sp.room ?? 0.4) * s, entity: e, high: o.y !== undefined, tree: !!sp.solid, stem: sp.stem && o.solid !== false ? { of: sp.stem(v), yaw: e.yaw, wide: s, high: s, y: e.pos.y + (sp.sink ?? 0) } : undefined }, sp, s))
    }
    const md = this.g.assets.model(name, 'g.scatter'), s = o.scale ?? 1, y = this.terrain.height(x, z), size = md.meta.size ?? [1, 1, 1], col = md.meta.col ?? 'hull', yaw = Math.round(rng.next() * 6283) / 1000, tilt = o.tilt ?? (col === 'trunk' || size[1] > 2.5 ? 0 : 0.5)
    _q.setFromAxisAngle(UP, yaw); if (tilt) { const g = this.terrain.gradient(x, z); _n.set(-g.x, 1, -g.z).normalize().lerp(UP, 1 - tilt).normalize(); _q.premultiply(_q2.setFromUnitVectors(UP, _n)) } _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s))
    const t: Taken = { x, z, r: Math.max(size[0], size[2]) * 0.42 * s, tree: col === 'trunk' }; t.item = this.crowd.add(`model:${name}`, () => this.model(name), _m)
    if (o.solid !== false && col !== 'none') { const R = this.g.physics.R, r = col === 'trunk' ? Math.min(0.5, Math.max(size[0], size[2]) * 0.08) : Math.min(size[0], size[2]) * 0.42, h = size[1] / 2; t.body = this.g.physics.addWorld((col === 'trunk' || col === 'cylinder' ? R.ColliderDesc.cylinder(h * s, r * s) : R.ColliderDesc.cuboid(size[0] / 2 * s, h * s, size[2] / 2 * s)).setTranslation(x, y + h * s, z).setRotation(_q), col === 'trunk') }
    return this.take(t)
  }
  /** Sets one plant or rock down. */
  put(name: string, x: number, z: number, rng: Rng, o: { scale?: number; yaw?: number; solid?: boolean; variant?: number; y?: number } = {}): Taken {
    const sp = this.look(name)!; if (!sp) fail(`There is no plant called "${name}".`, 'See ./geco docs world for the list.')
    const luck = o.variant ?? rng.int(0, (sp.variants ?? 1) - 1), v = this.plain ? 0 : luck, scale = o.scale ?? 1, y = o.y ?? this.terrain.height(x, z), yaw = o.yaw ?? Math.round(rng.next() * 6283) / 1000
    _q.setFromAxisAngle(UP, yaw); if (sp.tilt) { const g = this.terrain.gradient(x, z); _n.set(-g.x, 1, -g.z).normalize().lerp(UP, 1 - sp.tilt).normalize(); _q.premultiply(_q2.setFromUnitVectors(UP, _n)) }
    const w = scale * (1 + (rng.next() - 0.5) * 0.12); _m.compose(_p.set(x, y - (sp.sink ?? 0) * scale, z), _q, _s.set(w, scale, w))
    const k = sp.vary ?? 0, a = rng.next() - 0.5, b = rng.next() - 0.5, tint: [number, number, number] = [1 + (a * 2 + b * 0.8) * k, 1 + a * 1.6 * k, 1 + (a - b * 1.2) * k]
    const item = this.crowd.add(`${name}/${v}`, () => this.kind(sp, v, name), _m, tint), t: Taken = { x, z, r: (sp.room ?? 0.4) * scale, item, sink: (sp.sink ?? 0) * scale, high: o.y !== undefined, tree: !!sp.solid && !sp.hull && sp.skin === undefined, rock: sp.skin === 'stone' }
    if (o.solid !== false && (sp.solid || sp.hull)) { t.body = this.collide(sp, name, v, scale, w, y); if (sp.stem) t.stem = { of: sp.stem(v), yaw, wide: w, high: scale, y } }
    return this.take(this.kindle(t, sp, scale))
  }
  /** @internal Where the next one stands that firm() makes solid. */ lay(at: Vector3, turn: Quaternion) { _p.copy(at); _q.copy(turn) }
  /** @internal Solid until somebody takes it away with physics.leave(). */ firm(sp: Species, name: string, v: number, scale: number, w: number, y: number) { return this.collide(sp, name, v, scale, w, y, true) }
  /** @internal About how wide and high it is for whoever goes round it: half its width, its height. */ girth(sp: Species, name: string, v: number): [number, number] { if (!sp.hull) return [sp.solid!, sp.high ?? 2]; const p = this.hullOf(sp, name, v); let r = 0, h = 0; for (let i = 0; i < p.length; i += 3) { r = Math.max(r, p[i] * p[i] + p[i + 2] * p[i + 2]); h = Math.max(h, p[i + 1]) } return [Math.sqrt(r) * 0.84, h] }
  private hulls = new Map<string, Float32Array>()
  private hullOf(sp: Species, name: string, v: number) { const k = `${name}/${v}`; let p = this.hulls.get(k); if (!p) { const m = sp.model ? this.model(name).lods : null, a = (m ? m[m.length - 1][0].geo : this.shape(sp, v, 2)).attributes.position; this.hulls.set(k, p = new Float32Array(a.array as any)) } return p }
  private collide(sp: Species, name: string, v: number, scale: number, w: number, y: number, brief = false) {
    const R = this.g.physics.R; let d
    if (sp.hull) { const pts = this.hullOf(sp, name, v), p = new Float32Array(pts.length); for (let i = 0; i < p.length; i += 3) { p[i] = pts[i] * w; p[i + 1] = pts[i + 1] * scale; p[i + 2] = pts[i + 2] * w } d = R.ColliderDesc.convexHull(p); if (!d) return; d.setTranslation(_p.x, _p.y, _p.z).setRotation(_q) }
    else { const h = (sp.high ?? 2) * scale / 2; d = R.ColliderDesc.cylinder(h, sp.solid! * scale).setTranslation(_p.x, y + h - 0.2, _p.z) }
    return brief ? this.g.physics.visit(d, !sp.hull) : this.g.physics.addWorld(d, !sp.hull)
  }
  remove(t: Taken) { if (t.gone) return; if (t.item) this.crowd.remove(t.item); t.entity?.remove(); if (t.body) { this.g.physics.world.removeCollider(t.body, false); this.g.physics.dirty = true; t.body = undefined } this.untake(t) }
  /** Takes away everything in a circle. */
  clear(x: number, z: number, r: number) { this.woods?.clear(x, z, r); for (const t of this.taken.filter((t) => (t.item || t.entity) && (t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r * 0.6) ** 2)) this.remove(t) }
  /** Takes away whatever the test picks. */
  cut(test: (t: Taken) => boolean) { this.woods?.cut(test); for (const t of this.taken.filter((t) => (t.item || t.entity) && test(t))) this.remove(t) }
  /** Brings what stands in a circle back onto the ground after it changed. */
  settle(x: number, z: number, r: number) {
    this.woods?.settle(x, z, r)
    for (const t of this.taken) if ((t.item || t.entity) && !t.high && (t.x - x) ** 2 + (t.z - z) ** 2 < r * r) {
      const h = this.terrain.height(t.x, t.z), e = t.entity; if (e) { if (Math.abs(h - t.foot!) > 0.01 && e.pos.x === t.x && e.pos.z === t.z) this.lift(t, h - t.foot!); t.foot = h } else this.lift(t, h - (t.sink ?? 0) - this.lies(t))
    }
  }
  /** @internal At which height it stands. */ lies(t: Taken) { return t.entity?.pos.y ?? this.crowd.where(t.item!, _p).y }
  /** @internal Moves it up or down. */
  lift(t: Taken, by: number) { const e = t.entity; if (!e && Math.abs(by) < 0.01) return; if (t.stem) { t.stem.y += by; t.pole = undefined /* whoever climbs it next does so where it stands now */ } if (e) { e.pos.y += by; return } this.crowd.lift(t.item!, this.lies(t) + by); if (t.body) { const p = t.body.translation(); t.body.setTranslation({ x: p.x, y: p.y + by, z: p.z }); this.g.physics.dirty = true } }

  private trodden(x: number, z: number, p: number) { const t = this.terrain as Terrain; return t.read(1, x, z) > 0.12 || (p > 1.5 && (t.read(1, x + p, z) > 0.2 || t.read(1, x - p, z) > 0.2 || t.read(1, x, z + p) > 0.2 || t.read(1, x, z - p) > 0.2)) }
  /** A few tall ones around the middle, so the first view has something to look past. */
  frame(names: string[], n: number, land: Land, seed: number) {
    const rng = new Rng(`frame/${seed}`), t = this.terrain, low = land.o.level ?? -1e9, turn = rng.next() * 6.283
    for (let i = 0; i < n; i++) for (let k = 0; k < 24; k++) { const a = turn + (i + rng.range(-0.35, 0.35)) / n * 6.283, d = rng.range(11, 19 + k * 0.4), x = Math.round(Math.cos(a) * d * 256) / 256, z = Math.round(Math.sin(a) * d * 256) / 256, name = rng.pick(names), sp = this.look(name)!, size = Math.round(rng.range(0.95, 1.3) * 256) / 256; if ((z > 0 && Math.abs(x) < 5) || t.height(x, z) < low + 0.7 || this.trodden(x, z, 2.2) || !this.free(x, z, (sp.room ?? 1) * size)) continue; this.put(name, x, z, rng, { scale: size }).wild = true; break }
  }
  /** Grows a list of rules over the land, in order: later ones find room between earlier ones. */
  grow(rules: PlantRule[], land: Land, seed: number, amount: number) {
    const t = this.terrain as Terrain, half = t.half, low = land.o.level ?? -1e9, dry = low < -1e8, reachOut = t.reach - half - 5, g = { x: 0, z: 0 }
    rules.forEach((r, n) => {
      const rng = new Rng(`plants/${seed}/${n}`), names = Array.isArray(r.what) ? r.what : [r.what], sl = r.slope ?? [0, 0.55], up = r.up ?? [0.5, 1000], sc = r.scale ?? [0.8, 1.25], beyond = r.beyond ?? 0, L = beyond > 0 ? half + reachOut : half * 0.98, area = (2 * L) ** 2 / 1e4, tries = Math.round(r.per * area * amount * (r.by ? 1.6 : 1)), set = r.set ?? n * 5 + 3
      const spots = r.by ? this.taken.filter((x) => r.by === 'tree' ? x.tree : x.rock) : null; if (spots && !spots.length) return
      for (let i = 0; i < tries; i++) {
        let x: number, z: number; if (spots) { const s = spots[Math.floor(rng.next() * spots.length)], a = rng.next() * 6.283, d = s.r * 0.6 + 0.25 + rng.next() * (r.reach ?? 2.2); x = s.x + Math.cos(a) * d; z = s.z + Math.sin(a) * d } else { x = (rng.next() * 2 - 1) * L; z = (rng.next() * 2 - 1) * L }
        x = Math.round(x * 256) / 256; z = Math.round(z * 256) / 256; const luck = rng.next(), size = sc[0] + (sc[1] - sc[0]) * rng.next() ** 1.4, name = names[Math.floor(rng.next() * names.length)], out = land.out(x, z)
        let w = 1; if (r.only === 'edge' && out < -7) continue; if (r.only === 'inside' && out > -3) continue
        if (out > 0) w *= beyond; if (w <= 0) continue
        if (r.clump) { const v = noise2(x / r.clump[0] + set * 7.7, z / r.clump[0] - set * 3.1, set) * 0.75 + noise2(x / r.clump[0] * 2.7, z / r.clump[0] * 2.7, set + 1) * 0.25; w *= smooth(r.clump[1] * 1.5 - 0.7, r.clump[1] * 1.5 - 0.4, v) }
        if (luck > w) continue
        const keep = r.clear ?? 7; if (x * x + z * z < keep * keep) continue
        const y = t.height(x, z); if (!dry && (y - low < up[0] || y - low > up[1])) continue; if (dry && y > up[1]) continue
        t.gradient(x, z, g); const s = Math.sqrt(g.x * g.x + g.z * g.z); if (s < sl[0] || s > sl[1]) continue
        const sp = this.look(name)!; if (!sp) fail(`There is no plant called "${name}".`, 'Check the biome table.')
        const p = (r.path ?? 1.2) === 0 ? 0 : Math.max(r.path ?? 1.2, sp.skin === 'stone' ? (sp.room ?? 0) * size * 0.8 : 0); if (p > 0 && out < 4 && this.trodden(x, z, p)) continue
        if (!this.free(x, z, (sp.room ?? 0.4) * size * 0.9)) continue
        Object.assign(this.put(name, x, z, rng, { scale: Math.round(size * 256) / 256, solid: out < 12, y: r.float ? low + 0.035 : undefined }), { wild: true, afloat: r.float })
      }
    })
  }
  dispose() { this.crowd.clear(); dropPictures(); this.crowd.root.removeFromParent(); for (const m of this.mats) m.dispose() }
}
/** A copy of a geometry with plain numbers and its place in the model worked in, without what only the file calls by that name. */
function flat(g: BufferGeometry, local: Matrix4): BufferGeometry {
  const o = new BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { if (n[0] === '_') continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = (a as any).getComponent(i, k); o.setAttribute(n, new BufferAttribute(f, a.itemSize)) }
  if (g.index) o.setIndex(g.index); o.applyMatrix4(local); o.computeBoundingSphere(); o.computeBoundingBox(); return o
}
