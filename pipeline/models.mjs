// Builds the static model library from the raw packs in .cache/src.
//   node pipeline/models.mjs                 everything
//   node pipeline/models.mjs village props   only these packs; the others keep their last result
//   --only 'wall_*'  only models whose new name fits (for trying things out)      --jobs 10
// Each pack is described in pipeline/packs/<pack>.mjs. Results: assets/models/<pack>/*.glb, assets/textures/<pack>/*.webp, assets/catalog/models-<family>.json.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FINISH, flatMaterial, flatTextures, flatUv } from './lib/flat.mjs'
import { read, write } from './lib/glb.mjs'
import { BEST } from './best.mjs'
import { mark } from './solids.mjs'
import { fewer } from './lib/leaves.mjs'
import * as M from './lib/mesh.mjs'
import { Textures } from './lib/textures.mjs'
import { tagsFor } from './lib/words.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, '.cache', 'src'), OUT = path.join(ROOT, '.cache', 'models', 'out')
export const PREFIX = { hero: '', toy: 'toy_', low: 'low_', real: 'real_' }
const round = (x, d = 3) => +x.toFixed(d), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase().replace(/^_+|_+$/g, '')

/** What a pack's build functions work with. */
export class Pack {
  constructor(id, def) { this.id = id; this.def = def; this.tex = new Textures(id); this.materials = {}; this.assets = {}; this.notes = []; this.seen = new Map(); this.flat = false }
  note(text) { this.notes.push(text) }
  files(pattern) { return fs.globSync(pattern, { cwd: SRC }).sort(new Intl.Collator('en', { numeric: true }).compare).map((f) => path.join(SRC, f)) }

  /** Registers a material: a glTF material object whose extras name shared textures. Returns its name. */
  material(name, def) { const full = name.includes('/') || name === 'flat' || name.startsWith('glass') ? name : `${this.id}/${name}`; this.materials[full] ??= { pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 }, ...def }; return full }
  async useFlat() { if (!this.flat) { this.flat = true; const t = new Textures('flat'); await flatTextures(t); Object.assign(this.tex.assets, t.assets); this.materials.flat = flatMaterial } return 'flat' }

  /** Works out the library material for a source material and stores it on the geometry. */
  async assign(g, file) {
    const m = g.src, name = (m?.getName() ?? 'none').replace(/\.\d+$/, ''), own = await this.def.material?.(this, name, g, file)
    if (own) { if (typeof own === 'string') g.mat = own; else { g.mat = own.mat; if (own.uv) for (let i = 0; i < g.uv.length; i += 2) g.uv.set(own.uv(g.uv[i], g.uv[i + 1]), i); if (own.flat) this.paint(g, own.flat, own.finish) } if (own.color === false) g.col = null; if (own.tint) { g.col = new Float32Array(g.pos.length); for (let i = 0; i < g.col.length; i++) g.col[i] = own.tint[i % 3] } return g }
    const set = this.def.uvSet?.(name, file); if (set !== undefined && g.uvs[set]) g.uv = g.uvs[set].slice()
    const t = m?.getBaseColorTexture(), c = m?.getBaseColorFactor() ?? [1, 1, 1, 1]
    if (!t) { // a plain colour
      if (m?.getAlphaMode() === 'BLEND' && c[3] < 0.9) { g.mat = this.glass(); g.col = null; return g }
      await this.useFlat(); const e = m?.getEmissiveFactor() ?? [0, 0, 0], glow = Math.max(...e) > 0.05, metal = /metal|steel|iron|gold|coin|silver|chrome|copper|bronze|gun/i.test(name) && !/dark_?wood/i.test(name)
      this.paint(g, glow ? e : /gold|coin/i.test(name) ? c.slice(0, 3).map((x) => Math.min(1, x * 1.55)) : this.def.tone?.(c.slice(0, 3), name) ?? c.slice(0, 3), glow ? 'glow' : (this.def.finish?.(name, c) ?? (metal ? 'metal' : (m?.getRoughnessFactor() ?? 1) < 0.35 ? 'satin' : 'matte'))); g.mat = 'flat'; g.col = null; return g
    }
    const uri = t.getURI(), key = uri ? path.join(path.dirname(file), decodeURIComponent(uri)) : t, img = uri ? path.join(path.dirname(file), decodeURIComponent(uri)) : Buffer.from(t.getImage()), base = snake(path.basename(uri || t.getName() || name, path.extname(uri || '')).replace(/_?(BaseColor|Diffuse|diff|texture|_png)\b/gi, ''))
    const alpha = m.getAlphaMode(), short = this.def.rename?.(base, file) ?? base, id = short + (alpha === 'BLEND' ? '_clear' : '') + (m.getEmissiveTexture() && !m.getNormalTexture() ? '_glow' : '')
    if (!this.seen.has(id)) this.seen.set(id, (async () => {
      const near = (tt) => tt?.getURI() && path.join(path.dirname(file), decodeURIComponent(tt.getURI())), o = this.def.texture?.(short, uri ?? t.getName()) ?? {}, extras = { map: await this.tex.color(short + (this.def.apart && alpha === 'BLEND' ? '_clear' : '') /* one picture, once with and once without its transparency */, img, { size: 1024, alpha: alpha === 'MASK' || (alpha === 'BLEND' && c[3] > 0.99), ...o }) }
      const n = o.normal ?? near(m.getNormalTexture()), r = o.orm ?? near(m.getMetallicRoughnessTexture()), e = o.glow ?? (m.getEmissiveTexture() ? (near(m.getEmissiveTexture()) ?? Buffer.from(m.getEmissiveTexture().getImage())) : null)
      if (n) extras.normalMap = await this.tex.normal(`${short}_n`, n, { flip: o.flip, size: o.normalSize ?? o.size })
      if (r) extras.ormMap = await this.tex.orm(`${short}_orm`, { orm: r, metalness: m.getMetallicFactor() === 0 && !o.orm ? 0 : undefined, size: o.ormSize, metalScale: o.metalScale })
      if (e) extras.emissiveMap = typeof e === 'string' ? await this.tex.color(`${short}_glow`, e, { size: o.glowSize ?? 512, quality: 80 }) : extras.map
      const def = { pbrMetallicRoughness: { metallicFactor: r ? 1 : (o.metal ?? 0), roughnessFactor: r ? 1 : round(o.rough ?? m.getRoughnessFactor(), 2) }, extras }
      if (alpha === 'MASK') Object.assign(def, { alphaMode: 'MASK', alphaCutoff: round(m.getAlphaCutoff(), 2) }); if (alpha === 'BLEND') def.alphaMode = 'BLEND'; if (c.some((x) => x < 0.99)) def.pbrMetallicRoughness.baseColorFactor = c.map((x) => round(x))
      if (e) { def.emissiveFactor = [1, 1, 1]; def.extensions = { KHR_materials_emissive_strength: { emissiveStrength: o.glowPower ?? 2.4 } } }
      return this.material(id, def)
    })())
    g.mat = await this.seen.get(id); void key
    if (this.def.colors === false) g.col = null
    return g
  }
  /** A material from image files: { map, normal, orm, glow, … }. The images become <pack>/<name>, _n, _orm and _glow. */
  async textured(name, { map, normal, orm, glow, size = 1024, flip, alpha, cutoff = 0.3, normalSize, ormSize = 512, metalScale, glowSize = 512, glowPower = 2.4, rough = 0.8, metal = 0, ...o }) {
    if (!this.seen.has(name)) this.seen.set(name, (async () => {
      const extras = { map: await this.tex.color(name, map, { size, alpha: !!alpha, ...o }) }
      if (normal) extras.normalMap = await this.tex.normal(`${name}_n`, normal, { flip, size: normalSize ?? size }); if (orm) extras.ormMap = await this.tex.orm(`${name}_orm`, { orm, size: ormSize, metalScale }); if (glow) extras.emissiveMap = await this.tex.color(`${name}_glow`, glow, { size: glowSize, quality: 80 })
      return this.material(name, { pbrMetallicRoughness: { metallicFactor: orm ? 1 : metal, roughnessFactor: orm ? 1 : rough }, extras, ...(alpha ? { alphaMode: 'MASK', alphaCutoff: cutoff } : {}), ...(glow ? { emissiveFactor: [1, 1, 1], extensions: { KHR_materials_emissive_strength: { emissiveStrength: glowPower } } } : {}) })
    })())
    return this.seen.get(name)
  }
  box(geos) { return M.bounds(geos) }
  move(g, by) { return M.transform(g, M.translation(...by)) }
  /** Turns geometry by degrees about an axis through a point. */
  turn(g, axis, deg, about = [0, 0, 0]) { return M.transform(g, M.multiply(M.translation(...about), M.multiply(M.rotation(axis, deg), M.translation(...about.map((x) => -x))))) }
  glass() { return this.material('glass', { pbrMetallicRoughness: { baseColorFactor: [0.75, 0.9, 1, 0.22], metallicFactor: 0, roughnessFactor: 0.06 }, alphaMode: 'BLEND' }) }
  /** Gives geometry one plain colour. */
  paint(g, color, finish = 'matte') { const [u, v] = flatUv(color, finish); for (let i = 0; i < g.uv.length; i += 2) { g.uv[i] = u; g.uv[i + 1] = v } void FINISH; return g }

  /** Reads a source file: every mesh in model space with its library material. keep: only those, so that nothing unused comes along. */
  async load(file, keep) { const r = await read(file); if (keep) r.geos = r.geos.filter(keep); for (const g of r.geos) await this.assign(g, file); r.geos = r.geos.filter((g) => g.mat !== 'drop'); return r }

  /**
   * Finishes one model and writes it. geos: geometry with mat (and part, if it moves). o: see docs in packs.
   * o.pivots: { part: { at: [x, y, z], parent } } in the same space as the geometry.
   */
  async add(name, geos, o = {}) {
    const full = (PREFIX[this.def.family] + name).replace(/__+/g, '_').replace(/_$/, ''), only = arg('only'); if (only && !new RegExp('^' + only.replace(/\*/g, '.*') + '$').test(full)) return
    if (!/^[a-z][a-z0-9_]*$/.test(full)) throw new Error(`${this.id}: "${full}" is not a good name`); if (this.assets['model:' + full]) throw new Error(`${this.id}: two models are called ${full}`)
    const kit = o.kit === false ? null : o.kit ?? this.def.kit, scale = (o.long ? o.long / Math.max(...M.bounds(geos).size) : 1) * (o.scale ?? 1) * (this.def.scale ?? 1); geos = geos.filter((g) => g.idx.length)
    if (!geos.length) { this.note(`${full}: nothing to show`); return }
    // place it
    let m = M.scaling(scale); for (const [axis, deg] of [...(this.def.turn ?? []), ...(o.turn ?? [])]) m = M.multiply(M.rotation(axis, deg), m)
    geos = geos.map((g) => M.transform(M.clone(g), m)); let b = M.bounds(geos.filter((g) => !g.level)); const pivots = Object.fromEntries(Object.entries(o.pivots ?? {}).map(([k, p]) => [k, { ...p, at: M.point(m, p.at) }]))
    const origin = o.origin ?? this.def.origin ?? 'drop', shift = origin === 'keep' ? [0, 0, 0] : origin === 'drop' ? [0, Math.abs(b.lo[1]) > 0.004 ? -b.lo[1] : 0, 0] : origin === 'ground' ? [-b.mid[0], -b.lo[1], -b.mid[2]] : origin === 'center' ? b.mid.map((x) => -x) : origin === 'top' ? [-b.mid[0], -b.hi[1], -b.mid[2]] : origin === 'back' ? [-b.mid[0], -b.mid[1], -b.lo[2]] : origin.map((x) => -x * scale)
    if (o.shift) o.shift.forEach((x, k) => { shift[k] += x })
    if (shift.some((x) => x)) { const t = M.translation(...shift); geos.forEach((g) => M.transform(g, t)); for (const p of Object.values(pivots)) p.at = M.point(t, p.at) }
    if (/^(floor|street)$/.test(o.role) && Math.abs(M.bounds(geos).hi[1]) < 0.003) geos.forEach((g) => M.transform(g, M.translation(0, 0.012, 0))) // a floor on level ground must not flicker through it
    if (o.edit) geos = o.edit(geos, o) ?? geos
    if (o.sway) bend(geos, o.sway === true ? undefined : o.sway)
    // one drawable per part and material
    const key = (g) => `${g.part ?? ''}|${g.mat}`, groups = new Map(), simpler = new Map(), sort = (to, g) => (to.get(key(g)) ?? to.set(key(g), []).get(key(g))).push(g); for (const g of geos) if (!g.level) sort(groups, g); else { const m = simpler.get(g.level) ?? simpler.set(g.level, new Map()).get(g.level); sort(m, g) }
    let list = [...groups.values()].map((gs) => M.weld(M.merge(gs))).filter((g) => g.idx.length); b = M.bounds(list); const extent = Math.max(...b.size), before = M.tris(list)
    for (const g of list) if (g.col && g.col.every((x) => x > 0.985)) g.col = null
    list = list.map((g) => g.col ? M.weld(g) : g)
    for (const g of list) if (!this.materials[g.mat]) throw new Error(`${full}: there is no material ${g.mat}, only ${Object.keys(this.materials).join(' ')}`)
    // which materials need both sides
    const double = new Map(), hidden = M.backs(list, !!o.below); list.forEach((g, i) => { const cut = this.materials[g.mat].alphaMode === 'MASK'; if (cut || (o.double ?? hidden[i] > 0.02)) double.set(g.mat, true) })
    // too much detail for its size
    const planes = kit ? [0, 1, 2].flatMap((k) => [[k, b.lo[k]], [k, b.hi[k]]]) : null, budget = o.max ?? this.def.max ?? (extent < 0.35 ? 900 : extent < 1.2 ? 2200 : extent < 4 ? 4000 : extent < 9 ? 7000 : 12000)
    if (before > budget && !o.foliage) list = list.map((g) => { const t = g.idx.length / 3; return M.compact({ ...g, idx: M.simplify(g, t * budget / before, o.keepError ?? 0.0025, { planes, size: extent, hard: true }) }) }).filter((g) => g.idx.length)
    if (o.foliage) list = list.map((g) => { const t = g.idx.length / 3, top = o.woodMax ?? 900; return this.materials[g.mat].alphaMode === 'MASK' || t <= top ? g : M.compact({ ...g, idx: M.simplify(g, top, 0.006, { size: extent, hard: true, border: false }) }) })
    // a material that only the simpler versions use: from close by it is one triangle without a size
    for (const m of simpler.values()) for (const [k, gs] of m) if (!list.some((g) => key(g) === k)) { const v = gs[0].idx[0], at = [...gs[0].pos.subarray(v * 3, v * 3 + 3)]; list.push({ ...gs[0], level: 0, pos: Float32Array.from([...at, ...at, ...at]), nor: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0]), uv: new Float32Array(6), col: null, sway: null, idx: Uint32Array.of(0, 1, 2) }) }
    const total = M.tris(list), meshes = [], errors = [0, 0], names = new Set(), base = (g) => { const s = g.mat.split('/').pop().replace(/[^a-z0-9]+/g, '_'); return s }
    list.sort((x, y) => (x.part ? 1 : 0) - (y.part ? 1 : 0) || y.idx.length - x.idx.length)
    for (const g of list) {
      let id = g.part ? `${g.part}_mesh` : list.filter((x) => !x.part).length === 1 ? 'body' : base(g); for (let i = 2, s = id; names.has(id); i++) id = `${s}${i}`; names.add(id)
      const t = g.idx.length / 3, lods = []
      if (simpler.size) for (const level of [1, 2]) { // somebody made the simpler versions by hand
        const from = simpler.get(level)?.get(key(g)); if (!from) { lods.push(Object.assign(Uint32Array.of(0, 0, 0), { error: 0 })); continue }
        const x = M.weld(M.merge(from)), at = M.count(g), join = (a, c, fill, n) => { if (!a && !c) return null; const out = new Float32Array((at + M.count(x)) * n).fill(fill); if (a) out.set(a); if (c) out.set(c, at * n); return out }
        g.col = join(g.col, x.col, 1, 3); g.nor = join(g.nor, x.nor, 0, 3); g.uv = join(g.uv, x.uv, 0, 2); g.pos = join(g.pos, x.pos, 0, 3); lods.push(x.idx.map((v) => v + at)); lods.at(-1).error = extent * [0.004, 0.012][level - 1]
      }
      else if (o.foliage && this.materials[g.mat].alphaMode === 'MASK') { // many small cards: keep fewer and larger ones; a few large ones: simplify them
        if (t > 40 && M.pieces(g, 1e-6).n > 200) for (const [i, [share, grow]] of o.foliage.entries()) { lods.push(fewer(g, share, grow, full + i)); lods.at(-1).error = extent * [0.005, 0.014][i] }
        else if (t > 120) for (const [share, error] of [[0.45, 0.03], [0.2, 0.09]]) { const l = M.simplify(g, t * share, error, { size: extent, border: false, hard: true }); if (l.length < (lods.at(-1)?.length ?? g.idx.length) * 0.85) lods.push(l) }
      }
      else if (total > 500 && o.lod !== false && t > 60) for (const [share, error] of [[0.35, 0.012], [0.1, 0.045]]) { const l = M.simplify(g, t * share, error, { planes, size: extent, hard: true }); if (l.length >= 3 && l.length < (lods.at(-1)?.length ?? g.idx.length) * 0.8) lods.push(l); else break }
      lods.forEach((l, i) => { errors[i] = Math.max(errors[i], l.error ?? M.gap(g, l)) })
      const r = M.reorder(g, lods); meshes.push({ name: id, geo: r.geo, lods: r.extra.map(M.cacheOrder), material: g.mat + (double.get(g.mat) ? ' both' : ''), parent: g.part, pivot: g.part ? pivots[g.part]?.at ?? [0, 0, 0] : undefined, fine: o.fine })
    }
    const off = errors.map((e) => round(Math.max(0.001, e))); for (const x of meshes) x.off = off
    const mats = {}; for (const x of meshes) { const plain = x.material.replace(/ both$/, ''); mats[x.material] = { ...this.materials[plain], name: plain, ...(x.material !== plain ? { doubleSided: true } : {}) } }
    const parts = [...new Set(list.map((g) => g.part).filter(Boolean))], glb = write({ meshes, groups: [...new Set([...parts, ...parts.map((p) => pivots[p]?.parent).filter(Boolean)])].map((p) => ({ name: p, at: pivots[p]?.at ?? [0, 0, 0], parent: pivots[p]?.parent })), materials: mats })
    const file = `models/${this.id}/${full}.glb`, abs = path.join(ROOT, 'assets', file); fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, glb)
    // what the catalogue says
    const needs = [...new Set(meshes.flatMap((x) => Object.values(this.materials[x.material.replace(/ both$/, '')].extras ?? {})))].filter((t) => typeof t === 'string').sort().map((t) => 'texture:' + t), size = b.size.map((x) => round(x)), [w, h, d] = size
    const meta = { f: file, t: 'glb', b: glb.length, src: this.def.credit, style: this.def.family, type: o.type ?? 'prop', size, tris: total, col: o.col ?? guessShape(full, size), tags: tagsFor(full, [o.tags, this.def.tags], this.def.family), needs }
    if (b.lo[1] < -0.02 * h || b.lo[1] > 0.02 * h + 0.01) meta.low = round(b.lo[1]) // where its lowest point is, when that is not the ground
    if (errors[0]) meta.lod = errors.filter((e) => e).map((e) => round(Math.max(0.001, e))) // how far, in metres, the simpler versions are off (98 of 100 points): draw one when that is about a pixel
    if (parts.length) meta.parts = parts
    if (kit && o.role !== null) { meta.kit = kit.name; meta.grid = o.grid ?? kit.grid; if (kit.scheme) meta.scheme = kit.scheme; if (o.role) { meta.role = o.role; meta.type = o.type ?? 'tile' } }
    if (/^(stairs|slope)$/.test(o.role) || /(^|_)(ramp|slope|stairs)(_|$)/.test(name)) { const r = rise(list, b); if (r) meta.rise = r }
    for (const k of ['trunk', 'slide', 'hinge', 'press', 'spin', 'muzzle', 'tip', 'light', 'mount', 'hold', 'edges', 'human', 'scheme', 'motor']) if (o[k] !== undefined) meta[k] = typeof o[k] === 'function' ? o[k](list, b) : o[k]
    if (w * h * d === 0 && !(o.flat || Math.min(w, h, d) === 0)) this.note(`${full}: flat? ${size}`)
    this.assets['model:' + full] = meta; return meta
  }
}
/**
 * How far each point moves in the wind: 0 at the root, growing with height. 1 means about 0.35 m at normal wind (sway(material, 0.35)),
 * so small plants end below 1. It depends on the position only, so leaves never leave their branch.
 */
export function bend(geos, tip) {
  const b = M.bounds(geos), y0 = Math.max(0, b.lo[1]), h = b.hi[1] - y0, tree = h > 2.6, max = tip ?? (tree ? 1 : Math.min(1, 0.1 + h * 0.32)), from = tree ? 0.18 : 0
  for (const g of geos) { g.sway = new Float32Array(M.count(g)); for (let i = 0; i < g.sway.length; i++) { const t = ((g.pos[i * 3 + 1] - y0) / h - from) / (1 - from); g.sway[i] = max * Math.max(0, Math.min(1, t)) ** 1.5 } }
}
/** The side that stairs or a slope climb to: n is -Z, e is +X, s is +Z, w is -X. Nothing for corners and pieces that are level. */
function rise(list, b) {
  const rays = new M.Rays(list), at = (x, z) => { let y = -Infinity; for (const o of [0.35, 0.5, 0.65]) { const h = rays.cast(x === null ? b.lo[0] + b.size[0] * o : x, b.hi[1] + 1, z === null ? b.lo[2] + b.size[2] * o : z, 0, -1, 0); if (h) y = Math.max(y, b.hi[1] + 1 - h.t) } return y }, e = 0.06
  const [n, s, r, l] = [at(null, b.lo[2] + b.size[2] * e), at(null, b.hi[2] - b.size[2] * e), at(b.hi[0] - b.size[0] * e, null), at(b.lo[0] + b.size[0] * e, null)], v = n - s, u = r - l, big = Math.max(Math.abs(u), Math.abs(v)), small = Math.min(Math.abs(u), Math.abs(v))
  return Number.isFinite(big) && big > 0.18 * b.size[1] && small < 0.6 * big ? (Math.abs(v) > Math.abs(u) ? (v > 0 ? 'n' : 's') : (u > 0 ? 'e' : 'w')) : undefined
}
/** A collision shape from the name and proportions, when the pack does not say. */
function guessShape(name, [w, h, d]) {
  if (/grass|flower|clover|petal|decal|road_mark|rug|carpet|cobweb|path_|vine|leaf/.test(name)) return 'none'
  if (h < 0.35 && Math.max(w, d) < 0.55) return 'none'
  if (/barrel|pillar|column|keg|bucket|pot(_|$)|vase|bollard|drum|jar|can(_|$)|pipe_straight/.test(name) && Math.abs(w - d) < 0.25 * Math.max(w, d)) return 'cylinder'
  if (/stairs|ramp|arch|door_frame|window|doorway|gate|slope|building|house|barn|tower|cave|bridge|tunnel|pipe/.test(name)) return 'mesh'
  if (/rock|boulder|stone_|rubble|pile|bush|sack|bag|ship|statue/.test(name)) return 'hull'
  return 'box'
}

/** The usual way: one library model per source file, described by def.model(name). */
async function plain(pack, def) {
  pack.def = def
  for (const file of [def.files].flat().flatMap((f) => pack.files(f))) {
    const src = path.basename(file).replace(/\.(glb|gltf)+$/i, '').replace(/\.gltf$/i, ''), o = def.model(src, file); if (!o) continue
    try {
      const { geos, nodes } = await pack.load(file), pivots = {}
      for (const g of geos) {
        g.part = undefined
        for (let i = g.path.length - 1; i >= 0; i--) { const p = o.part?.(g.path[i], src) ?? def.part?.(g.path[i], src, o.name); if (p) { g.part = p; const up = g.path.slice(0, i).reverse().map((n) => o.part?.(n, src) ?? def.part?.(n, src, o.name)).find((x) => x && x !== p); pivots[p] = { at: nodes[g.path[i]].slice(12, 15), parent: up }; break } }
      }
      for (const [p, v] of Object.entries(pivots)) { // things that turn, turn about their middle; hinges must touch what they hold
        const b = M.bounds(geos.filter((g) => g.part === p)), out = v.at.some((x, k) => x < b.lo[k] - 0.05 * Math.max(...b.size) || x > b.hi[k] + 0.05 * Math.max(...b.size))
        if (/^wheel|^blades|^saw|^fan|^button/.test(p)) v.at = b.mid; else if (out && !o.pivots?.[p]) { pack.note(`${o.name}: the hinge of ${p} was off, put on its left edge`); v.at = [b.lo[0], b.lo[1], b.mid[2]] }
      }
      for (const [suffix, more] of o.variants ?? [['', {}]]) await pack.add(o.name + suffix, o.pick ? o.pick(geos) : geos, { ...o, ...more, pivots: { ...pivots, ...o.pivots } })
    } catch (e) { pack.note(`${src}: ${e.stack.split('\n').slice(0, 3).join(' ')}`) }
  }
}

/** FBX files become GLB files in .cache/models/fbx/<pack>, once. */
function convert(id, files) {
  const dir = path.join(ROOT, '.cache', 'models', 'fbx', id), todo = files.filter((f) => !fs.existsSync(path.join(dir, path.basename(f, '.fbx') + '.glb'))); if (!todo.length) return
  if (!fs.existsSync(path.join(ROOT, '.cache', 'pylib', 'numpy'))) spawnSync('uv', ['pip', 'install', '--python', '/usr/bin/python3', '--target', path.join(ROOT, '.cache', 'pylib'), 'numpy'], { stdio: 'inherit' })
  const r = spawnSync('blender', ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', path.join(import.meta.dirname, 'fbx.py'), '--', dir, ...todo], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(`Blender could not convert the FBX files of ${id}:\n${(r.stderr || r.stdout || String(r.error)).slice(-1500)}`)
}
async function buildPack(id) {
  const def = (await import(`./packs/${id}.mjs`)).default, pack = new Pack(id, def), t0 = performance.now()
  if (def.fbx) convert(id, pack.files(def.fbx))
  if (!arg('only')) for (const d of ['models', 'textures']) fs.rmSync(path.join(ROOT, 'assets', d, id), { recursive: true, force: true })
  await (def.build ? def.build(pack, plain) : plain(pack, def))
  const models = Object.values(pack.assets), bytes = models.reduce((n, m) => n + m.b, 0), tb = Object.values(pack.tex.assets).reduce((n, m) => n + (m.b ?? 0), 0)
  for (const a of Object.values(pack.tex.assets)) a.src = def.credit
  fs.mkdirSync(OUT, { recursive: true }); if (!arg('only')) fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify({ family: def.family, credit: def.credit, assets: { ...pack.tex.assets, ...pack.assets } }))
  else { const f = path.join(OUT, id + '.json'), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { family: def.family, credit: def.credit, assets: {} }; Object.assign(old.assets, pack.tex.assets, pack.assets); fs.writeFileSync(f, JSON.stringify(old)) }
  console.log(`${id.padEnd(12)} ${String(models.length).padStart(4)} models ${(bytes / 1024).toFixed(0).padStart(6)} KB, ${Object.keys(pack.tex.assets).length} textures ${(tb / 1024).toFixed(0)} KB, ${(models.reduce((n, m) => n + m.tris, 0) / 1000).toFixed(0)}k tris, ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  for (const n of pack.notes) console.log('   ! ' + n)
}
/** Joins the results of all packs into one catalogue per style family. */
function mergeCatalogs() {
  const manifests = Object.fromEntries(['quaternius', 'kaykit', 'kenney'].flatMap((s) => { const f = path.join(SRC, s, 'MANIFEST.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).map((p) => [`${s}:${p.id}`, { ...p, maker: s }]) : [] }))
  const by = {}, dir = path.join(ROOT, 'assets', 'catalog'); fs.mkdirSync(dir, { recursive: true })
  const order = fs.existsSync(path.join(import.meta.dirname, 'packs')) ? packs() : []
  for (const id of order) {
    const f = path.join(OUT, id + '.json'); if (!fs.existsSync(f)) continue
    const j = JSON.parse(fs.readFileSync(f, 'utf8')), c = by[j.family] ??= { sources: {}, assets: {} }
    for (const [k, m] of Object.entries(j.assets)) { if (k.startsWith('model:') && c.assets[k]) console.log(`   ! ${k} comes from two packs, ${c.assets[k].f} and ${m.f}`); c.assets[k] = m; for (const s of [m.src].flat()) c.sources[s] ??= credit(s, manifests) }
  }
  const lost = BEST.filter((n) => { const m = Object.values(by).map((c) => c.assets['model:' + n]).find(Boolean); if (m) m.best = true; return !m }); if (lost.length) console.log(`   ! best.mjs names models that do not exist: ${lost.join(' ')}`)
  // the shared flat palette belongs to whoever needs it: keep it in one file only
  let total = 0, n = 0; const seen = new Set()
  for (const [family, c] of Object.entries(by)) {
    for (const k of Object.keys(c.assets)) if (k.startsWith('texture:flat/')) { if (seen.has(k)) delete c.assets[k]; seen.add(k) }
    const sorted = Object.fromEntries(Object.entries(c.assets).sort(([a], [b]) => a < b ? -1 : 1)); fs.writeFileSync(path.join(dir, `models-${family}.json`), '{\n"sources": ' + JSON.stringify(c.sources) + ',\n"assets": {\n' + Object.entries(sorted).map(([k, m]) => `${JSON.stringify(k)}: ${JSON.stringify(m)}`).join(',\n') + '\n}\n}\n')
    const models = Object.keys(sorted).filter((k) => k.startsWith('model:')).length, size = Object.values(sorted).reduce((s, m) => s + (m.b ?? 0), 0); total += size; n += models
    console.log(`models-${family}.json  ${models} models, ${Object.keys(sorted).length - models} textures, ${(size / 1048576).toFixed(1)} MB`)
  }
  console.log(`${n} models, ${(total / 1048576).toFixed(1)} MB`)
}
const OURS = {
  woods: ['Realistic trees, painted from scanned leaves and bark of ambientCG and Poly Haven', 'geco56; scans by Lennart Demes and Poly Haven', 'CC0-1.0', 'https://ambientcg.com'], motors: ['geco56 vehicles', 'Made by this engine’s pipeline', 'CC0-1.0', ''], ambientcg: ['ambientCG', 'Lennart Demes', 'CC0-1.0', 'https://ambientcg.com'] }
const MAKERS = { quaternius: ['Quaternius', 'https://quaternius.com'], kaykit: ['Kay Lousberg', 'https://kaylousberg.com'], kenney: ['Kenney', 'https://kenney.nl'] }
function credit(id, manifests) {
  if (OURS[id]) { const [name, author, licence, url] = OURS[id]; return { name, author, licence, url } }
  const m = Object.values(manifests).find((p) => p.id === id); if (!m) return id.startsWith('polyhaven') ? { name: 'Poly Haven models', author: 'Poly Haven', licence: 'CC0-1.0', url: 'https://polyhaven.com/models' } : id === 'mesh2motion' ? { name: 'Mesh2Motion props', author: 'Mesh2Motion', licence: 'CC0-1.0', url: 'https://github.com/scottpetrovic/mesh2motion-app' } : { name: id, author: 'geco56', licence: 'MIT', url: '' }
  return { name: m.name.replace(/\s*\[Standard\]|\(Superseded\)\s*|\(Legacy\)\s*/g, '').trim(), author: MAKERS[m.maker][0], licence: m.licence, url: m.page }
}
export const packs = () => fs.readdirSync(path.join(import.meta.dirname, 'packs')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort()

/** Packs made out of the finished models of other packs. */
const LAST = ['homes', 'buildings']
if (process.argv[1] === import.meta.filename) {
  const one = arg('pack')
  if (one) await buildPack(one)
  else {
    const flags = new Set(['--only', '--jobs']), wanted = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !flags.has(l[i - 1])), list = wanted.length ? wanted : packs(), jobs = +arg('jobs', Math.max(2, Math.min(10, Math.floor(os.cpus().length / 3)))), queue = list.filter((p) => !LAST.includes(p)), late = list.filter((p) => LAST.includes(p)); let failed = 0
    const run = async (from) => { while (from.length) { const id = from.shift(); await new Promise((ok) => { const c = spawn(process.execPath, [import.meta.filename, '--pack', id, ...(arg('only') ? ['--only', arg('only')] : [])], { stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''; c.stdout.on('data', (d) => t += d); c.stderr.on('data', (d) => t += d); c.on('close', (code) => { process.stdout.write(t); if (code) { failed++; console.log(`   ! pack ${id} failed`) } ok() }) }) } }
    for (const q of [queue, late]) await Promise.all(Array.from({ length: jobs }, () => run(q))); mergeCatalogs(); await mark(); process.exitCode = failed ? 1 : 0
  }
}
