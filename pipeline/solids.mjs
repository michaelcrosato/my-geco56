// What is solid of the library's houses: a few boxes and convex pieces for each, laid out by the very plans that build what one sees of them
// (packs/homes.mjs, packs/buildings.mjs). Roofs follow the crests of their tiles, so feet stand on them and hands find the eaves.
//   node pipeline/solids.mjs              works all of them out anew and writes them into the catalogue, as `solid` of each model
//   node pipeline/solids.mjs --off chapel how far they are from what one sees: looks from all sides and from above that meet the one and the other
// A piece of six numbers is a box, from its lowest corner to its highest; one of more is the convex hull of its points. Metres, in the space of the model.
import fs from 'node:fs'
import path from 'node:path'
import { read } from './lib/glb.mjs'
import * as M from './lib/mesh.mjs'
import { Block, PLANS as CITY } from './packs/buildings.mjs'
import { Home, PLANS as VILLAGE } from './packs/homes.mjs'

const MODELS = new URL('../assets/models/', import.meta.url).pathname, NOTHING = { useFlat() {}, paint() {}, note() {}, materials: {} }
const files = new Map(), round = (v) => +v.toFixed(2) || 0
/** A finished model from close by, and rays for it. */
const model = (name) => { if (!files.has(name)) files.set(name, (async () => { const dir = fs.readdirSync(MODELS).find((d) => fs.existsSync(path.join(MODELS, d, name + '.glb'))), { geos } = await read(path.join(MODELS, dir, name + '.glb')), near = geos.filter((g) => !/_lod\d$/.test(g.path.at(-1))); return { geos: near, box: M.bounds(near), rays: new M.Rays(near) } })()); return files.get(name) }

// ---- pieces ----
/** The eight corners of a box. */
const box = (x0, y0, z0, x1, y1, z1) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => [x, y, z])))
/** A shape with a line of points round it, x and y, drawn out along z. */
const prism = (line, z0, z1) => line.flatMap(([x, y]) => [[x, y, z0], [x, y, z1]])
/** Rings of so many corners one over the other: [radius, height]. */
const lathe = (rings, n = 8) => rings.flatMap(([r, y]) => r ? Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r] }) : [[0, y, 0]])
/** As its numbers go into the catalogue. */
const packed = (pts) => {
  const lo = [0, 1, 2].map((k) => round(Math.min(...pts.map((p) => p[k])))), hi = [0, 1, 2].map((k) => round(Math.max(...pts.map((p) => p[k])))), is = pts.map((p) => p.map(round))
  return pts.length === 8 && is.every((p) => p.every((v, k) => Math.abs(v - lo[k]) < 0.011 || Math.abs(v - hi[k]) < 0.011)) ? [...lo, ...hi] : is.flat()
}
/** Which height a tiled roof has x metres beside its ridge: where most of its crests are, for boots stand on those. */
async function crests(name) {
  const { box: b, rays } = await model(name), top = (x) => { const l = []; for (let z = b.lo[2] * 0.7; z < b.hi[2] * 0.7; z += 0.05) { const h = rays.cast(x, 30, z, 0, -1, 0, 60); if (h) l.push(30 - h.t) } return l.sort((p, q) => p - q)[Math.floor(l.length * 0.6)] }
  // It is hollow, steeper the higher up: two straight pieces with the bend where they are off the least.
  const out = b.hi[0] - 0.02, edge = top(out - 0.14) - (top(out - 0.34) - top(out - 0.14)) * 0.7, near = 0.42, high = top(near); let best = Infinity, at = 0
  for (let x = near + 0.4; x < out - 0.4; x += 0.05) { const y = top(x); let off = 0; for (let q = near; q < out - 0.2; q += 0.1) off = Math.max(off, Math.abs((q < x ? high + (y - high) * (q - near) / (x - near) : y + (edge - y) * (q - x) / (out - x)) - top(q))); if (off < best) { best = off; at = x } }
  return { line: [[out, edge], [at, top(at)], [near, high]], ridge: top(0), z: [b.lo[2], b.hi[2]] }
}
/** Metres that a roof is thick at its eaves and further up, and that walls stand out over their line: as far as their timber. */
const THICK = [0.28, 0.5], FACE = 0.08

// ---- the plans once more, for what is solid ----
/** What a thing of the library is, by its name: a box, a convex piece, or something round so wide and so high. All else only decorates. */
const KINDS = [[/^(chimney|crate|bench|table|weapon_rack|fence|air_conditioner|grindstone|corner_wood)/, 'box'], [/^(sack|cart|anvil)/, 'hull'], [/^barrel/, 'round'], [/^column_iron_thin/, 'box']]
const solid = (Plan) => class extends Plan {
  parts = []; floors = []
  add(pts, [x, y, z] = [0, 0, 0], yaw = 0, o = {}) { const s = [o.scale ?? 1].flat(), m = M.multiply(M.translation(x, y, z), M.multiply(M.rotation('y', yaw), M.multiply(M.rotation('z', o.roll ?? 0), M.scaling(s[0], s[1] ?? s[0], s[2] ?? s[0])))); this.parts.push(pts.map((p) => M.point(m, p))); return this }
  async quads() { return this } async pane() { return this } async curb() { return this }
  /** So much of a floor is walled in: floors that lie over each other are one piece. */
  walls(x0, y0, z0, x1, y1, z1) { const f = this.floors.find((q) => Math.abs(q[4] - y0) < 0.02 && [0, 2, 3, 5].every((k) => Math.abs(q[k] - [x0, y0, z0, x1, y1, z1][k]) < 0.02)); if (f) f[4] = y1; else this.floors.push([x0, y0, z0, x1, y1, z1]) }
  async put(name, at, yaw = 0, o = {}) {
    if (o.part) return this // sails turn
    if (name === 'roof_tower') return this.add([...box(-2.68, -0.35, -2.62, 2.68, -0.1, 2.62), ...box(-0.8, 2.6, -0.8, 0.8, 2.9, 0.8)], at, yaw, o).add(lathe([[0.86, 2.8], [0, 4.9]]), at, yaw, o)
    if (name === 'roof_dormer') return this.add([[0, 0], [1.24, 0.98], [0, 2.68], [-1.24, 0.98]].flatMap(([z, y]) => [[-0.1, y, z], [1.84, y, z]]), at, yaw, o).add(box(0, 0, -0.76, 1.72, 1.2, 0.76), at, yaw, o)
    if (name === 'shutters') return at[1] < 1 ? this.add(box(-1.24, 0.85, 0, 1.24, 2.6, 0.42), at, yaw, o) : this // higher up nobody walks into them
    if (name.startsWith('plinth')) { const { w, d } = this; if (!this.floors.length) this.walls(-w - 0.2, 0, -d - 0.2, w + 0.2, 1.01, d + 0.2); return this } if (name === 'column_limestone_top') return this; if (name === 'column_limestone_base') return this.add(box(-0.36, 0, -0.36, 0.36, 6, 0.36), at, yaw, o)
    if (name === 'roof_wood') return this.add([[0, 1.04], [1.5, -0.04], [1.5, -0.16], [0, 0.9]].flatMap(([z, y]) => [[-1.02, y, z], [1.02, y, z]]), at, yaw, o)
    if (name === 'balcony') return this.add(box(-1, -0.16, 0, 1, -0.05, 2), at, yaw, o).add(box(-1, -0.16, 0.92, 1, 1.1, 1.08), at, yaw, o)
    if (name === 'stairs_concrete') { for (let i = 0; i < 5; i++) this.add(box(-1, 0, 0, 1, 1.01 - i * 0.2, 0.44 + i * 0.39), at, yaw, o); return this }
    const kind = KINDS.find(([is]) => is.test(name))?.[1]; if (!kind) return this; const { geos, box: { lo, hi, mid } } = await model(name); if (kind === 'box') return this.add(box(...lo, ...hi), at, yaw, o)
    if (kind === 'round') { const r = (hi[0] - lo[0]) / 2; return this.add(lathe([[r, lo[1]], [r, hi[1]]]), at, yaw, o) } void mid
    // The corners that lie furthest out, looked at from all round.
    const pts = new Map(); for (let up = -2; up <= 2; up++) for (let a = 0; a < (Math.abs(up) === 2 ? 4 : 8); a++) { const e = up * 0.6, w = (a + (up & 1) / 2) * Math.PI / (Math.abs(up) === 2 ? 2 : 4), d = [Math.sin(w) * Math.cos(e), Math.sin(e), Math.cos(w) * Math.cos(e)]; let far = -Infinity, best; for (const g of geos) for (let i = 0; i < g.pos.length; i += 3) { const s = g.pos[i] * d[0] + g.pos[i + 1] * d[1] + g.pos[i + 2] * d[2]; if (s > far + 1e-4) { far = s; best = [g.pos[i], g.pos[i + 1], g.pos[i + 2]] } } pts.set(best.map(round).join(), best) }
    return this.add([...pts.values()], at, yaw, o)
  }
  /** Everything, for the catalogue. Walls go on into the ground, which is not level everywhere. */ get list() { return [...this.floors.map(([x, y, ...more]) => [x, y || -0.3, ...more].map(round)), ...this.parts.map(packed)] }
}
class House extends solid(Home) {
  async storey(kind, level, w, d, lines, { x = 0, z = 0, open, corners = true } = {}) {
    const sides = Object.keys(lines); if (!sides.length) return this; const y = level * 3, W = w + FACE, D = d + FACE, T = 0.3; for (const [side, line] of Object.entries(lines)) for (const [i, c] of [...line].entries()) if ('WF'.includes(c)) { const a = { front: 0, right: 90, back: 180, left: 270 }[side], s = Math.sin(a * Math.PI / 180), k = Math.cos(a * Math.PI / 180), deep = a % 180 ? w : d, lx = -line.length + 1 + i * 2; await this.put('shutters', [x + k * lx + s * deep, y, z - s * lx + k * deep], a) }
    if (kind === 'stone' && corners) for (const s of [-1, 1]) for (const e of [-1, 1]) { const X = x + s * (w - 0.03), Z = z + e * (d - 0.03), r = 0.27; this.walls(X - r, y, Z - r, X + r, y + 3, Z + r) }
    if (!open) { this.walls(x - W, y, z - D, x + W, y + 3, z + D); return this }
    if (lines.front) this.walls(x - W, y, z + D - T, x + W, y + 3, z + D); if (lines.back) this.walls(x - W, y, z - D, x + W, y + 3, z - D + T); if (lines.left) this.walls(x - W, y, z - D, x - W + T, y + 3, z + D); if (lines.right) this.walls(x + W - T, y, z - D, x + W, y + 3, z + D); return this
  }
  /** Four boards of tiles, the ridge, and what the gables shut in. */
  async roof(level, w, d, ridge, { x = 0, z = 0 } = {}) {
    const [across, long] = ridge === 'z' ? [w, d] : [d, w], { line: [a, b, c], ridge: top, z: [z0, z1] } = await crests(`roof_tile_${across * 2}x${long * 2}`), at = [x, level * 3, z], yaw = ridge === 'z' ? 0 : 90, [thin, thick] = THICK
    for (const s of [-1, 1]) { this.add(prism([[s * a[0], a[1]], [s * b[0], b[1]], [s * b[0], b[1] - thick], [s * a[0], a[1] - thin]], z0, z1), at, yaw); this.add(prism([[s * b[0], b[1]], [s * c[0], c[1]], [s * c[0], c[1] - thick], [s * b[0], b[1] - thick]], z0, z1), at, yaw) }
    const W = across + FACE, D = long + FACE; this.add(prism([[-0.42, c[1] - 0.2], [-0.2, top], [0.2, top], [0.42, c[1] - 0.2]], z0, z1), at, yaw); this.add(prism([[-W, 0], [W, 0], [0, c[1]]], -D, D), at, yaw); return this
  }
}
class Tower extends solid(Block) {
  foot = 0
  async storey(_lines, { high = 3 } = {}) { this.walls(-this.w - 0.03, this.y, -this.d - 0.03, this.w + 0.03, this.y + high, this.d + 0.03); this.y += high; return this }
  async corners() { return this } async flat() { return this } async shutter() { return this }
  /** A rim round something flat: from so far in to so far out of the walls. */
  rim(inner, outer, y0, y1) { const { w, d } = this, a = w + outer, b = d + outer, t = outer - inner; for (const s of [-1, 1]) this.add(box(-a, y0, s * b, a, y1, s * (b - t))).add(box(s * a, y0, -b, s * (a - t), y1, b)) }
  async cornice(kind) {
    const y = this.y, { w, d } = this; this.walls(-w - 0.03, y, -d - 0.03, w + 0.03, y + 0.8, d + 0.03); if (kind === 'stone') { this.add([...box(-w - 0.12, y + 0.45, -d - 0.12, w + 0.12, y + 0.5, d + 0.12), ...box(-w - 0.48, y + 0.75, -d - 0.48, w + 0.48, y + 0.8, d + 0.48)]); this.rim(-0.1, 0.51, y + 0.8, y + 1) } else if (kind === 'brick') this.rim(-0.4, 0.03, y + 0.6, y + 1); else this.rim(-0.1, 0.1, y, y + 1)
    this.y += 1; return this
  }
  async mansard() { const { w, d, y } = this; this.add([...box(-w, y - 0.18, -d, w, y, d), ...box(-w + 1, y + 2.8, -d + 1, w - 1, y + 3, d - 1)]); this.rim(-1.1, -0.7, y + 2.8, y + 3.2); this.y += 3.2; return this }
  async awning(side, x, wide, y, _a, _b, out = 1.25) { const w = wide - 0.08; return this.add(prism([[0, 0.75], [out, 0.22], [out, 0.1], [0, 0.6]], -w, w), this.at(side, x, y, 0.03), { front: 270, right: 0, back: 90, left: 180 }[side]) }
  async tank(x, y, z, r = 1.3, h = 2.9) { return this.add(lathe([[r, 0], [r * 1.16, h - 0.05], [0, h + 1.05]], 10), [x, y, z]) }
}

// ---- what stands about between houses ----
/** A shape with a line of points round it, z and y, drawn out along x. */
const across = (line, x0, x1) => line.flatMap(([z, y]) => [[x0, y, z], [x1, y, z]])
/** The canvas over a stall, which carries whoever leaps on to it, and its table. */
const STALL = [across([[-0.44, 2.33], [0.44, 2.6], [0.44, 2.45], [-0.44, 2.16]], -0.91, 0.91), box(-0.91, 0, -0.42, 0.91, 0.84, 0.42)], both = (f) => [-1, 1].map(f)
/** A plain block with a rim round its flat roof: from corner to corner on the ground, how high its roof lies, how far the rim stands out, and from where up. */
const block = (x0, z0, x1, z1, high, out, from) => [box(x0, -0.3, z0, x1, high, z1), ...[[x0 - out, z0 - out, x1 + out, z0 + 0.13], [x0 - out, z1 - 0.13, x1 + out, z1 + out], [x0 - out, z0, x0 + 0.13, z1], [x1 - 0.13, z0, x1 + out, z1]].map(([a, b, c, d]) => box(a, from, b, c, high + 0.2, d))]
/** By hand: stalls and carts, beside whose handles and bars there is only air, and three blocks that came whole from another kit. */
const THINGS = {
  building_brick_small: [...block(-7.04, -12.04, 5.04, 0.04, 16.81, 0.08, 16.4), ...Array.from({ length: 5 }, (_, i) => box(-1, 0, 0, 1, 1.01 - i * 0.2, 0.44 + i * 0.39))],
  building_brick_medium: [...block(-7, -11.96, 7, 0.04, 24.81, 0.45, 24.3), box(-7, 5.1, 0, 7, 6.01, 0.4)],
  building_brick_large: block(-9, -16, 11, 0, 27.8, 0.08, 27.4),
  market_stall: [...STALL, ...both((s) => box(s * 0.85, 0.84, -0.41, s * 0.92, 2.4, 0.4))],
  market_cart: [...STALL, ...[-0.37, 0.36].flatMap((z) => both((s) => box(s * 0.84, 0.84, z - 0.04, s * 0.9, 2.4, z + 0.04))), box(-0.4, 0, -0.51, 0.4, 0.76, 0.51), box(-2.11, 0.64, -0.28, -0.91, 0.92, 0.28)],
  // It lies on its bars: the bed comes down to them.
  cart: [across([[-3.1, 0.82], [-0.54, 0.29], [-0.54, 0.17], [-3.1, 0.6]], -0.7, 0.7), ...both((s) => across([[-3.02, 1.54], [-0.42, 1.05], [-0.42, 0.17], [-3.02, 0.57]], s * 0.63, s * 0.74)), across([[-2.99, 1.27], [-2.87, 1.25], [-2.87, 0.6], [-2.99, 0.6]], -0.66, 0.66),
    ...both((s) => Array.from({ length: 8 }, (_, i) => (i + 0.5) * Math.PI / 4).flatMap((a) => [0.81, 0.93].map((x) => [s * x, 0.555 + 0.59 * Math.cos(a), -2.36 + 0.59 * Math.sin(a)]))), ...both((s) => across([[-0.5, 0.37], [0.87, 0.14], [0.87, 0], [-0.5, 0.17]], s * 0.64, s * 0.76))],
}

/** The pieces of every house and thing, by its name. */
export async function solids(only = '') {
  const all = new Map(); for (const [name, [, plan]] of Object.entries(VILLAGE)) if (name.includes(only)) { const h = new House(NOTHING, name); await plan(h, {}); all.set(name, h.list) }
  for (const [name, [[w, d], , plan]] of Object.entries(CITY)) if (name.includes(only)) { const b = new Tower(NOTHING, name, w, d); await plan(b); all.set(name, b.list) }
  for (const [name, list] of Object.entries(THINGS)) if (name.includes(only)) all.set(name, list.map(packed)); return all
}

// ---- how far off they are ----
/** The planes that shut in a convex piece: a normal outwards and how far off it lies. */
function planes(l) {
  if (l.length === 6) return [0, 1, 2].flatMap((k) => [[...[0, 1, 2].map((i) => +(i === k)), l[k + 3]], [...[0, 1, 2].map((i) => -(i === k)), -l[k]]]); const p = []; for (let i = 0; i < l.length; i += 3) p.push(l.slice(i, i + 3)); const out = new Map()
  for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) for (let c = b + 1; c < p.length; c++) {
    const u = p[b].map((v, k) => v - p[a][k]), v = p[c].map((w, k) => w - p[a][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = Math.hypot(...n); if (s < 1e-4) continue
    for (const e of [1, -1]) { const m = n.map((w) => e * w / s), d = m[0] * p[a][0] + m[1] * p[a][1] + m[2] * p[a][2]; if (p.every((q) => m[0] * q[0] + m[1] * q[1] + m[2] * q[2] < d + 0.012)) out.set([...m, d].map((w) => w.toFixed(1)).join(), [...m, d]) }
  } return [...out.values()]
}
/** Metres to where a look from o along d meets one of them. */
function meets(all, o, d) {
  let best = Infinity; for (const f of all) { let near = 0, far = Infinity; for (const [x, y, z, w] of f) { const t = w - x * o[0] - y * o[1] - z * o[2], v = x * d[0] + y * d[1] + z * d[2]; if (Math.abs(v) < 1e-9) { if (t < 0) { near = Infinity; break } } else if (v < 0) near = Math.max(near, t / v); else far = Math.min(far, t / v) } if (near < far && near < best) best = near } return best
}
/** Looks at a house from above and from sixteen sides, and tells what of it one meets where one sees it. Above 0: one gets further than one sees. Gives back, from above and from the sides, how far off 90 of 100 looks are, and the shares that meet what nobody sees or nothing at all. */
export async function off(name, list, say = console.log) {
  const { geos, box: b } = await model(name), rays = new M.Rays(geos.filter((g) => !g.path.includes('blades'))), all = list.map(planes), tell = (what, looks) => {
    const l = [], air = [], gone = []; for (const [o, d] of looks) { const v = rays.cast(...o, ...d, 90)?.t ?? Infinity, s = meets(all, o, d); if (v === Infinity && s === Infinity) continue; const at = (t) => o.map((q, k) => (q + d[k] * t).toFixed(1)).join(' '); if (v === Infinity || s < v - 0.35) air.push([Math.min(9, v - s), at(s)]); else if (s === Infinity || s > v + 0.35) gone.push([Math.min(9, s - v), at(v)]); else l.push(s - v) }
    l.sort((p, q) => p - q); const n = l.length + air.length + gone.length, q = (k) => l[Math.floor(k * (l.length - 1))]?.toFixed(2), some = (g) => g.sort((p, r) => r[0] - p[0]).filter((_, i) => i % Math.ceil(g.length / 4) === 0).map(([m, p]) => `${m.toFixed(1)} at ${p}`).join(' · ')
    say(`${name} ${what}: ${n} looks, from ${q(0.05)} to ${q(0.95)} m off, ${(100 * air.length / n).toFixed(1)}% meet nothing that one sees${air.length ? ` (${some(air)})` : ''}, ${(100 * gone.length / n).toFixed(1)}% get further in${gone.length ? ` (${some(gone)})` : ''}`); return { low: l[Math.floor(0.05 * (l.length - 1))], high: l[Math.floor(0.95 * (l.length - 1))], air: air.length / n, gone: gone.length / n }
  }, R = 40, down = [], round = []; for (let x = b.lo[0]; x < b.hi[0]; x += 0.17) for (let z = b.lo[2]; z < b.hi[2]; z += 0.17) down.push([[x, R, z], [0, -1, 0]])
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + 0.01, s = Math.sin(a), c = Math.cos(a), w = Math.hypot(b.size[0], b.size[2]) / 2; for (let y = 0.25; y < b.hi[1]; y += 0.3) for (let u = -w; u < w; u += 0.3) round.push([[b.mid[0] + s * R + c * u, y, b.mid[2] + c * R - s * u], [-s, 0, -c]]) }
  return [tell('from above', down), tell('from all sides', round)]
}

/** Buildings and tall things of other kits that are no box: nobody runs into the air round a mast, under a tower on legs or beside a roof. They are solid by their own few triangles. */
const NETS = /^(toy_building_\d|toy_wind_turbine_\w+|toy_tent_circus|toy_mini_castle_\w+|toy_floodlight|toy_wall_(cross|tee|corner|corner_small|corner_scaffold)|low_silo|low_water_tower|real_crane_overhead)$/
/** Writes all of it into the catalogue. */
export async function mark() {
  const all = await solids(), dir = path.join(MODELS, '..', 'catalog'); let nets = 0; for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('models-'))) {
    const at = path.join(dir, f), was = fs.readFileSync(at, 'utf8'), now = was.split('\n').map((line) => { const [, name] = /^"model:(\w+)": /.exec(line) ?? [], own = all.get(name); if (!own && !NETS.test(name)) return line; nets += own ? 0 : 1; const { solid: _, ...m } = JSON.parse(line.slice(line.indexOf('{')).replace(/,$/, '')); void _; return `"model:${name}": ${JSON.stringify(own ? { ...m, solid: own } : { ...m, col: 'mesh' })}${line.endsWith(',') ? ',' : ''}` }).join('\n'); if (now !== was) fs.writeFileSync(at, now)
  } console.log(`${all.size} houses and things are solid by ${[...all.values()].flat().length} pieces, ${nets} models by their own shape`)
}

if (process.argv[1] === import.meta.filename) { const i = process.argv.indexOf('--off'); if (i > 0) for (const [name, list] of await solids(process.argv[i + 1])) await off(name, list); else await mark() }
