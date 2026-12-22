// Puts plants, rocks and landmarks where they would grow: in clumps, by the water, under trees, away from paths.
import { BufferAttribute, BufferGeometry, Matrix4, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game } from '../game'
import { fail } from '../core/errors'
import { Rng, clamp, noise2, smooth } from '../core/math'
import { partsOf } from '../render/batch'
import { Crowd, type CrowdItem, type CrowdKind } from './crowd'
import { crystalMaterial, floraMaterial, rockMaterial } from './flora'
import type { Ground } from './ground'
import type { Land } from './land'
import { SPECIES, type Species } from './species'
import type { Terrain } from './terrain'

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
}
/** A circle of ground that is taken. */
export interface Taken { x: number; z: number; r: number; tree?: boolean; rock?: boolean; item?: CrowdItem; body?: any }
const _m = new Matrix4(), _q = new Quaternion(), _q2 = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), _n = new Vector3()

export class Plants {
  readonly crowd: Crowd; readonly taken: Taken[] = []
  private grid = new Map<number, Taken[]>(); private flora: { material: Material; depth: Material }; private stone: Material; private crystal: Material; private mats: Material[] = []
  constructor(readonly g: Game, readonly terrain: Terrain, ground: Ground | null, o: { crystals?: [string, string, string]; mossy?: number; glow?: number } = {}) {
    this.crowd = new Crowd(g); g.scene.add(this.crowd.root); this.flora = floraMaterial(g, o.glow ?? 0.6); this.stone = rockMaterial(ground, { top: o.mossy ?? 0.6 }); this.crystal = crystalMaterial(o.crystals ?? ['#2a3aa8', '#5a8cff', '#d8f4ff'], 1.6); this.mats.push(this.flora.material, this.flora.depth, this.stone, this.crystal)
    // Shadows are cast by copies of their own that only the lamps see.
    g.render.sun.shadow.camera.layers.enable(1)
  }
  private kind(sp: Species, variant: number): CrowdKind {
    const m = sp.skin === 'stone' ? { material: this.stone } : sp.skin === 'crystal' ? { material: this.crystal } : this.flora
    const lods = [0, 1, 2].map((l) => [{ geo: sp.make(variant, l), ...m }]); return { lods, radius: lods[0][0].geo.boundingSphere!.radius, shadow: sp.shadow, far: sp.far, detail: sp.detail, tinted: !!sp.vary }
  }
  /** A library model as a crowd: its nodes flattened, its simpler versions as levels of detail. */
  model(name: string): CrowdKind {
    const md = this.g.assets.model(name, 'g.scatter'), parts = partsOf(md.root), n = Math.max(1, ...parts.map((p) => p.lods.length)), lods = Array.from({ length: n }, (_, l) => parts.map((p) => ({ geo: flat(p.lods[Math.min(l, p.lods.length - 1)], p.local), material: p.material as Material })))
    let r = 0.1; for (const p of lods[0]) { const b = p.geo.boundingSphere!; r = Math.max(r, b.center.length() * 0.5 + b.radius) } return { lods, radius: r }
  }
  private key(x: number, z: number) { return (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096 }
  /** Marks ground as taken. */
  take(t: Taken) { this.taken.push(t); const k = this.key(t.x, t.z); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(t); return t }
  private untake(t: Taken) { const i = this.taken.indexOf(t); if (i >= 0) this.taken.splice(i, 1); const c = this.grid.get(this.key(t.x, t.z)); if (c) { const j = c.indexOf(t); if (j >= 0) c.splice(j, 1) } }
  /** Is a circle of ground free? */
  free(x: number, z: number, r: number) { const n = Math.ceil((r + 7) / 8); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = this.grid.get(this.key(x + i * 8, z + j * 8)); if (c) for (const t of c) { const d = r + t.r, dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < d * d) return false } } return true }

  /** Sets one plant or rock down. */
  put(name: string, x: number, z: number, rng: Rng, o: { scale?: number; yaw?: number; solid?: boolean; variant?: number; y?: number } = {}): Taken {
    const sp = SPECIES[name]; if (!sp) fail(`There is no plant called "${name}".`, 'See ./geco docs world for the list.')
    const v = o.variant ?? rng.int(0, (sp.variants ?? 1) - 1), scale = o.scale ?? 1, y = o.y ?? this.terrain.height(x, z), yaw = o.yaw ?? Math.round(rng.next() * 6283) / 1000
    _q.setFromAxisAngle(UP, yaw); if (sp.tilt) { const g = this.terrain.gradient(x, z); _n.set(-g.x, 1, -g.z).normalize().lerp(UP, 1 - sp.tilt).normalize(); _q.premultiply(_q2.setFromUnitVectors(UP, _n)) }
    const w = scale * (1 + (rng.next() - 0.5) * 0.12); _m.compose(_p.set(x, y - (sp.sink ?? 0) * scale, z), _q, _s.set(w, scale, w))
    const k = sp.vary ?? 0, a = rng.next() - 0.5, b = rng.next() - 0.5, tint: [number, number, number] = [1 + (a * 2 + b * 0.8) * k, 1 + a * 1.6 * k, 1 + (a - b * 1.2) * k]
    const item = this.crowd.add(`${name}/${v}`, () => this.kind(sp, v), _m, tint), t: Taken = { x, z, r: (sp.room ?? 0.4) * scale, item, tree: !!sp.solid && !sp.hull && sp.skin === undefined, rock: sp.skin === 'stone' }
    if (o.solid !== false && (sp.solid || sp.hull)) t.body = this.collide(sp, name, v, scale, w, y)
    return this.take(t)
  }
  private hulls = new Map<string, Float32Array>()
  private collide(sp: Species, name: string, v: number, scale: number, w: number, y: number) {
    const R = this.g.physics.R; let d
    if (sp.hull) { const k = `${name}/${v}`; let pts = this.hulls.get(k); if (!pts) { const a = sp.make(v, 2).attributes.position; this.hulls.set(k, pts = new Float32Array(a.array as any)) } const p = new Float32Array(pts.length); for (let i = 0; i < p.length; i += 3) { p[i] = pts[i] * w; p[i + 1] = pts[i + 1] * scale; p[i + 2] = pts[i + 2] * w } d = R.ColliderDesc.convexHull(p); if (!d) return; d.setTranslation(_p.x, _p.y, _p.z).setRotation(_q) }
    else { const h = (sp.high ?? 2) * scale / 2; d = R.ColliderDesc.cylinder(h, sp.solid! * scale).setTranslation(_p.x, y + h - 0.2, _p.z) }
    return this.g.physics.addWorld(d)
  }
  remove(t: Taken) { if (t.item) this.crowd.remove(t.item); if (t.body) { this.g.physics.world.removeCollider(t.body, false); this.g.physics.dirty = true; t.body = undefined } this.untake(t) }
  /** Takes away everything in a circle. */
  clear(x: number, z: number, r: number) { for (const t of this.taken.filter((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (r + t.r * 0.6) ** 2)) this.remove(t) }

  /** Grows a list of rules over the land, in order: later ones find room between earlier ones. */
  grow(rules: PlantRule[], land: Land, seed: number, amount: number) {
    const t = this.terrain, half = t.half, low = land.o.level ?? -1e9, dry = low < -1e8, reachOut = 64, g = { x: 0, z: 0 }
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
        const p = r.path ?? 1.2; if (p > 0 && out < 4 && (t.read(1, x, z) > 0.12 || (p > 1.5 && (t.read(1, x + p, z) > 0.2 || t.read(1, x - p, z) > 0.2 || t.read(1, x, z + p) > 0.2 || t.read(1, x, z - p) > 0.2)))) continue
        const sp = SPECIES[name]; if (!sp) fail(`There is no plant called "${name}".`, 'Check the biome table.')
        if (!this.free(x, z, (sp.room ?? 0.4) * size * 0.9)) continue
        this.put(name, x, z, rng, { scale: Math.round(size * 256) / 256, solid: out < 12 })
      }
    })
  }
  dispose() { this.crowd.clear(); this.crowd.root.removeFromParent(); for (const m of this.mats) m.dispose() }
}
/** A copy of a geometry with plain numbers and its place in the model worked in. */
function flat(g: BufferGeometry, local: Matrix4): BufferGeometry {
  const o = new BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = (a as any).getComponent(i, k); o.setAttribute(n, new BufferAttribute(f, a.itemSize)) }
  if (g.index) o.setIndex(g.index); o.applyMatrix4(local); o.computeBoundingSphere(); o.computeBoundingBox(); return o
}
void clamp; void Object3D
