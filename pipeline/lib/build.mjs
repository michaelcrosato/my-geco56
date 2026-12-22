// Puts finished library models together into larger ones: houses from wall pieces, shop fronts, windmills.
import fs from 'node:fs'
import path from 'node:path'
import { read } from './glb.mjs'
import { hex } from './flat.mjs'
import { rng } from './leaves.mjs'
import * as M from './mesh.mjs'
const MODELS = new URL('../../assets/models/', import.meta.url).pathname
const cache = new Map()
/** A finished model as geometry, and its materials made known to this pack. */
async function finished(pack, name) {
  if (!cache.has(name)) cache.set(name, (async () => {
    const dir = fs.readdirSync(MODELS).find((d) => fs.existsSync(path.join(MODELS, d, name + '.glb'))); if (!dir) throw new Error(`There is no model ${name} to build with. Build its pack first.`)
    const file = path.join(MODELS, dir, name + '.glb'), buf = fs.readFileSync(file), json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')), { geos } = await read(file)
    return { mats: Object.fromEntries((json.materials ?? []).map(({ doubleSided, ...m }) => (void doubleSided, [m.name, m]))), geos: geos.filter((g) => !/_lod\d$/.test(g.path.at(-1))) }
  })())
  const r = await cache.get(name); for (const [k, m] of Object.entries(r.mats)) { const { name: _, ...def } = m; void _; if (k === 'flat') await pack.useFlat(); else pack.materials[k] ??= def }
  return r.geos.map((g) => ({ ...M.clone(g), mat: g.src.getName(), part: undefined }))
}
/** Which triangles can be seen from some of the directions. Glass hides nothing; large triangles are looked at in many places. */
function seen(geos, dirs, far) {
  const rays = new M.Rays(geos.filter((g) => !/^glass/.test(g.mat)))
  return geos.map((g) => M.subset(g, (t) => {
    const v = [0, 1, 2].map((k) => { const i = g.idx[t * 3 + k] * 3; return [g.pos[i], g.pos[i + 1], g.pos[i + 2]] }), n = M.faceNormal(g.pos, g.idx[t * 3], g.idx[t * 3 + 1], g.idx[t * 3 + 2]), l = Math.hypot(...n)
    if (l < 1e-9) return false
    const spots = [[1 / 3, 1 / 3], [0.06, 0.06], [0.88, 0.06], [0.06, 0.88]]; for (let k = 1, m = Math.min(40, Math.round(l * 30)); k <= m; k++) { let a = (k * 0.7548777) % 1, c = (k * 0.5698403) % 1; if (a + c > 1) { a = 1 - a; c = 1 - c } spots.push([a, c]) }
    const open = dirs.filter((d) => (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l >= 0.03)
    for (const [a, c] of spots) { const p = [0, 1, 2].map((x) => v[0][x] * (1 - a - c) + v[1][x] * a + v[2][x] * c + n[x] / l * 0.002); for (const d of open) if (!rays.cast(p[0], p[1], p[2], d[0], d[1], d[2], far, true)) return true }
    return false
  })).filter((g) => g.idx.length)
}
/** Large pieces may not be further off than this, in metres. */
const limit = (error) => error > 0.05 ? 0.22 : 0.07
const ahead = M.sphere(120).filter((d) => d[2] > 0.12), fronts = new Map()
/** A finished wall piece without what lies behind it, cut down to some triangles. */
async function facing(pack, name, max, error) {
  const all = await finished(pack, name), key = `${name}|${max}|${error}`
  if (!fronts.has(key)) { let list = seen(all, ahead, 20); const total = M.tris(list), size = Math.max(...M.bounds(list).size); if (max && total > max) list = list.map((g) => M.compact({ ...g, idx: M.simplify(M.weld(g), g.idx.length / 3 * max / total, Math.min(error ?? 0.006, limit(error) / size), { size, border: !(error > 0.02), hard: error > 0.02 }) })); fronts.set(key, list) }
  return fronts.get(key).map((g) => ({ ...M.clone(g), mat: g.mat }))
}
const cut = (list, max, error) => { const total = M.tris(list), size = Math.max(...M.bounds(list).size); return !max || total <= max ? list : list.map((g) => M.compact({ ...g, idx: M.simplify(g, Math.max(2, g.idx.length / 3 * max / total), Math.min(error, limit(error) / size), { size, border: false, hard: true }) })).filter((g) => g.idx.length) }
export class Site {
  constructor(pack, seed) { this.pack = pack; this.geos = []; this.rand = rng(seed) }
  /**
   * Puts a library model at a place. yaw in degrees. o: scale, pitch, roll, tint, part, max (triangles from close by), front (nobody sees its back).
   * From further away: mid and far are triangles, another model's name, or null to leave it out. Small things are left out by themselves.
   */
  async put(name, [x, y, z], yaw = 0, o = {}) {
    const s = [o.scale ?? 1].flat(), m = M.multiply(M.translation(x, y, z), M.multiply(M.rotation('y', yaw), M.multiply(M.rotation('z', o.roll ?? 0), M.multiply(M.rotation('x', o.pitch ?? 0), M.scaling(s[0], s[1] ?? s[0], s[2] ?? s[0]))))), get = async (n, max, error) => o.front ? facing(this.pack, n, max, error) : cut(await finished(this.pack, n), max, error)
    const near = await get(name, o.max, o.error ?? (o.front ? 0.006 : 0.02)), n = M.tris(near), size = Math.max(...M.bounds(near).size) * Math.max(...s), step = async (level, want, max, error, small) => { if (want === null || (want === undefined && size < small)) return []; return (await (typeof want === 'string' ? get(want, 24, 0.03) : get(name, want ?? Math.max(4, Math.round(n * max)), error))).map((g) => ({ ...M.clone(g), mat: g.mat, level })) }
    for (const g of [...near.map((g) => ({ ...M.clone(g), mat: g.mat })), ...await step(1, o.mid, 0.36, 0.03, 0.5), ...await step(2, o.far, 0.09, 0.09, 1.7)]) { if (o.tint) { g.col ??= new Float32Array(g.pos.length).fill(1); for (let i = 0; i < g.col.length; i++) g.col[i] *= o.tint[i % 3] } M.transform(g, m); if (o.part) g.part = o.part; this.geos.push(g) }
    return this
  }
  /** Tints everything of a material (or several: a pattern). fresh: forget the colours it had. */
  dye(material, tint, fresh = false) { for (const g of this.geos) if (material.test(g.mat)) { if (fresh || !g.col) g.col = new Float32Array(g.pos.length).fill(1); for (let i = 0; i < g.col.length; i++) g.col[i] *= tint[i % 3] } return this }
  /** Gives everything of a material one plain colour, which saves a drawing step. */
  async plain(material, color, finish) { await this.pack.useFlat(); for (const g of this.geos) if (material.test(g.mat)) { g.mat = 'flat'; g.col = null; this.pack.paint(g, hex(color), finish) } return this }
  /** Your own triangles, before they are turned and moved. quads: [[corner, corner, corner, corner], …] against the clock. */
  async quads(quads, color, finish, at = [0, 0, 0], yaw = 0, levels = [0, 1, 2]) {
    await this.pack.useFlat(); const pos = [], nor = [], idx = []; for (const q of quads) { const o = pos.length / 3, n = M.faceNormal(Float32Array.from(q.flat()), 0, 1, 2), l = Math.hypot(...n) || 1; for (const p of q) { pos.push(...p); nor.push(...n.map((x) => x / l)) } for (let k = 2; k < q.length; k++) idx.push(o, o + k - 1, o + k) }
    const g = { mat: 'flat', path: ['quads'], pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(pos.length / 3 * 2), col: null, idx: Uint32Array.from(idx) }; this.pack.paint(g, typeof color === 'string' ? hex(color) : color, finish); M.transform(g, M.multiply(M.translation(...at), M.rotation('y', yaw))); for (const level of levels) this.geos.push({ ...M.clone(g), level }); return this
  }
  /** A flat pane that faces +Z before it is turned: dark glass, or a lit window. From far away it lies on the wall. */
  async pane(w, h, [x, y, z], yaw = 0, lit = false, out = 0.3) {
    const c = lit ? '#c9731f' : [0.016, 0.022, 0.032], f = lit ? 'glow' : 'satin', q = [[[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]]], a = yaw * Math.PI / 180
    await this.quads(q, c, f, [x, y, z], yaw, [0, 1]); return this.quads(q, c, f, [x + Math.sin(a) * out, y, z + Math.cos(a) * out], yaw, [2])
  }
  /** Throws away what nobody outside can see, and what is under the ground. */
  trim() {
    const out = [], n = []; for (const level of [0, 1, 2]) {
      const all = this.geos.filter((g) => (g.level ?? 0) === level), b = M.bounds(all)
      const kept = seen(all, M.sphere(90).filter((d) => d[1] > -0.3), Math.hypot(...b.size) * 1.2).map((g) => { const h = M.subset(g, (t) => [0, 1, 2].some((k) => g.pos[g.idx[t * 3 + k] * 3 + 1] > -0.02)); for (let i = 1; i < h.pos.length; i += 3) if (h.pos[i] < -0.02) h.pos[i] = -0.02; return h }).filter((g) => g.idx.length)
      out.push(...kept); n.push(M.tris(kept))
    }
    this.geos = out; this.trimmed = n; return this
  }
}
