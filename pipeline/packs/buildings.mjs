// Whole city buildings put together from the downtown kit: shops, flats, offices, a bank, a depot. Walls are 2 m wide, storeys 3 m high.
import { Site } from '../lib/build.mjs'
import { hex } from '../lib/flat.mjs'
import { clone, merge } from '../lib/mesh.mjs'
/** Letters of a storey, from left to right as seen from outside: piece, width in cells, most triangles. */
const L = {
  '.': ['wall_brick', 1], b: ['wall_brick_base', 1, 24], n: ['wall_brick_band', 1, 20], T: ['wall_brick_top', 1, 20], w: ['wall_brick_window', 1, 90], o: ['wall_brick_window_ornate', 1, 150], t: ['wall_brick_window_tall', 1, 170], D: ['wall_brick_window_double', 2, 230], A: ['wall_brick_window_arched_wide', 2, 260], P: ['wall_brick_panel_window', 2, 170], R: ['wall_brick_panel_window_arched', 2, 200], S: ['wall_brick_panel_window_small', 2, 170], B: ['wall_brick_panel', 2, 40],
  ',': ['wall_limestone', 1, 24], ';': ['wall_limestone_base', 1, 40], i: ['wall_limestone_window', 1, 190], s: ['wall_limestone_shop', 1, 150], d: ['wall_limestone_door', 1, 220], '-': ['wall_shopfront', 1, 18], _: ['wall_shopfront_base', 1, 30], h: ['wall_shopfront_window_half', 1, 110], k: ['wall_shopfront_window_base', 1, 110], f: ['wall_shopfront_window', 1, 100], F: ['wall_shopfront_window_wide', 2, 150], e: ['wall_shopfront_door', 1, 180], ' ': [null, 1],
}
/** From far away a window is a plain wall with dark panes on it: [across, up, width, height]. */
const FAR = Object.fromEntries([...['window', 'window_ornate', 'window_tall'].map((n) => ['wall_brick_' + n, 'wall_brick']), ['wall_limestone_window', 'wall_limestone'], ['wall_shopfront_window', 'wall_shopfront'], ['wall_shopfront_window_half', 'wall_shopfront'], ['wall_shopfront_window_base', 'wall_shopfront'], ['wall_brick_window_double', 'wall_brick_panel'], ['wall_brick_window_arched_wide', 'wall_brick_panel'], ['wall_brick_panel_window', 'wall_brick_panel'], ['wall_brick_panel_window_arched', 'wall_brick_panel'], ['wall_brick_panel_window_small', 'wall_brick_panel'], ['wall_shopfront_window_wide', 'wall_brick_panel']])
const PANES = { wall_brick_window: [[0, 0.9, 0.55, 1.3]], wall_brick_window_ornate: [[0, 0.75, 0.7, 1.45]], wall_brick_window_tall: [[0, 0.55, 1, 1.9]], wall_limestone_window: [[0, 1, 0.9, 1.2]], wall_shopfront_window: [[0, 0.5, 1.8, 2]], wall_shopfront_window_half: [[0, 1.4, 1.8, 1.1]], wall_shopfront_window_base: [[0, 0.6, 1.8, 2]], wall_shopfront_window_wide: [[0, 0.3, 3, 2.2]], wall_brick_window_double: [[-0.65, 0.6, 0.8, 1.7], [0.65, 0.6, 0.8, 1.7]], wall_brick_window_arched_wide: [[0, 0.9, 1.7, 1.6]], wall_brick_panel_window: [[0, 0.9, 1.5, 1.3]], wall_brick_panel_window_arched: [[0, 0.9, 1.5, 1.4]], wall_brick_panel_window_small: [[0, 0.9, 0.8, 1.2]] }
const YAW = { front: 0, right: 90, back: 180, left: 270 }
export class Block extends Site {
  constructor(pack, seed, w, d) { super(pack, seed); this.w = w; this.d = d; this.y = 0 }
  at(side, lx, ly = 0, lz = 0) { const a = YAW[side] * Math.PI / 180, deep = side === 'front' || side === 'back' ? this.d : this.w; return [Math.cos(a) * lx + Math.sin(a) * (deep + lz), ly, -Math.sin(a) * lx + Math.cos(a) * (deep + lz)] }
  cells(side) { return side === 'front' || side === 'back' ? this.w : this.d }
  /** One storey all around. lines: { front, right, back, left }. */
  async storey(lines, { tint, high = 3 } = {}) {
    for (const [side, line] of Object.entries(lines)) {
      let x = -this.cells(side); for (const c of line) { const [name, wide, max] = L[c]; if (name) await this.put(name, this.at(side, x + wide, this.y), YAW[side], { max, front: true, tint, far: FAR[name] ?? undefined }); for (const [px, py, w, h] of PANES[name] ?? []) await this.quads([[[-w / 2, py, 0], [w / 2, py, 0], [w / 2, py + h, 0], [-w / 2, py + h, 0]]], this.rand() < 0.3 ? [0.32, 0.27, 0.18] : [0.03, 0.035, 0.05], 'satin', this.at(side, x + wide + px, this.y, 0.03), YAW[side], [2]); if (c === 'd' || c === 'e') await this.put('door_city_' + (c === 'd' ? 1 : 2), this.at(side, x + wide + 0.5, this.y, -0.12), YAW[side], { max: 160, far: null }); x += wide * 2 }
      if (Math.abs(x - this.cells(side)) > 0.01) this.pack.note(`a ${side} line "${line}" covers ${(x + this.cells(side)) / 2} of ${this.cells(side)} cells`)
    }
    this.y += high; return this
  }
  /** Columns on the four corners of the storeys from..to. */
  async corners(name, from, to, { cap, base, max = 60 } = {}) { for (let l = from; l < to; l++) for (const side of Object.keys(YAW)) await this.put(l === from && base ? base : l === to - 1 && cap ? cap : name, this.at(side, /quoins/.test(name) ? -this.cells(side) : this.cells(side), l * 3), YAW[side], { max }); return this }
  async cornice(kind) { for (const side of Object.keys(YAW)) { const n = this.cells(side); for (let i = 0; i < n; i++) await this.put(`cornice_${kind}${i === 0 ? '_left' : i === n - 1 ? '_right' : ''}`, this.at(side, -n + 1 + i * 2, this.y), YAW[side], { max: 50, error: 0.02 }) } this.y += 1; return this }
  /** A flat roof, in 4 m pieces where it can. */
  async flat(inset = 0, drop = 0) { const w = this.w - inset, d = this.d - inset; for (let x = 0; x < w;) { const sx = w - x >= 2 ? 2 : 1; for (let z = 0; z < d;) { const sz = d - z >= 2 ? 2 : 1; await this.put('roof_flat_2x2', [-w + x * 2 + sx, this.y - drop, -d + z * 2 + sz], 0, { scale: [sx, 1, sz] }); z += sz } x += sx } return this }
  /** A steep slate storey with windows and a flat top. line: s for slate, w for a window; the corners come by themselves. */
  async mansard(lines) {
    for (const [side, line] of Object.entries(lines)) { const n = this.cells(side); await this.put('roof_slate_cornice_corner', this.at(side, -n + 1, this.y), YAW[side], { max: 70 }); for (const [i, c] of [...line].entries()) await this.put(c === 'w' ? 'roof_slate_cornice_window' : 'roof_slate_cornice', this.at(side, -n + 3 + i * 2, this.y), YAW[side], { max: 200, error: 0.012 }) }
    this.y += 3.2; await this.flat(2); return this
  }
  /** A striped awning over the pavement: from cell x, some cells wide. */
  async awning(side, x, wide, y, a, b, out = 1.25) {
    await this.pack.useFlat(); const n = Math.round(wide * 2 / 0.4), list = [], w = wide * 2 - 0.16
    for (let k = 0; k < n; k++) {
      const l = -w / 2 + w * k / n, r = -w / 2 + w * (k + 1) / n, top = [0, 0.75], tip = [out, 0.22], low = [out, 0], pos = [], nor = [], idx = [], quad = (p, q, nrm) => { const o = pos.length / 3; for (const [px, [pz, py]] of [[l, q], [r, q], [r, p], [l, p]]) { pos.push(px, py, pz); nor.push(...nrm) } idx.push(o, o + 1, o + 2, o, o + 2, o + 3) }
      quad(top, tip, [0, 0.92, 0.39]); quad(tip, low, [0, 0, 1]); const g = { mat: 'flat', path: ['awning'], pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(pos.length / 3 * 2), col: null, idx: Uint32Array.from(idx) }; this.pack.paint(g, hex(k % 2 ? a : b)); list.push(g)
    }
    const g = merge(list); g.mat = 'flat'; g.path = ['awning']; const back = { ...g, pos: g.pos.slice(), nor: g.nor.map((v) => -v), uv: g.uv.slice(), idx: g.idx.slice() }; for (let i = 0; i < back.idx.length; i += 3) [back.idx[i], back.idx[i + 1]] = [back.idx[i + 1], back.idx[i]]
    const p = this.at(side, x, y, 0.03), yaw = YAW[side] * Math.PI / 180; for (const h of [g, back]) { for (let i = 0; i < h.pos.length; i += 3) { const [px, py, pz] = [h.pos[i], h.pos[i + 1], h.pos[i + 2]], [nx, ny, nz] = [h.nor[i], h.nor[i + 1], h.nor[i + 2]]; h.pos.set([p[0] + Math.cos(yaw) * px + Math.sin(yaw) * pz, p[1] + py, p[2] - Math.sin(yaw) * px + Math.cos(yaw) * pz], i); h.nor.set([Math.cos(yaw) * nx + Math.sin(yaw) * nz, ny, -Math.sin(yaw) * nx + Math.cos(yaw) * nz], i) } for (const level of [0, 1, 2]) this.geos.push({ ...clone(h), level }) }
    return this
  }
  /** A wooden water tank with iron hoops and a pointed lid. */
  async tank(x, y, z, r = 1.3, h = 2.9, n = 14) {
    const ring = (k, rr, yy) => [Math.cos(k / n * Math.PI * 2) * rr, yy, -Math.sin(k / n * Math.PI * 2) * rr], wall = (r0, y0, r1, y1, from = 0, step = 1) => { const q = []; for (let k = from; k < n; k += step) q.push([ring(k, r0, y0), ring(k + 1, r0, y0), ring(k + 1, r1, y1), ring(k, r1, y1)]); return q }
    await this.quads(wall(r, 0, r * 0.97, h, 0, 2), '#6b5442', 'matte', [x, y, z]); await this.quads(wall(r, 0, r * 0.97, h, 1, 2), '#5d4838', 'matte', [x, y, z]); for (const t of [0.12, 0.42, 0.72]) await this.quads(wall(r * 1.015, h * t, r * 1.012, h * t + 0.09), '#2f2f33', 'satin', [x, y, z])
    await this.quads(wall(r * 1.16, h - 0.05, 0.05, h + 1.05), '#3d3f45', 'matte', [x, y, z]); await this.quads([Array.from({ length: n }, (_, k) => ring(n - 1 - k, r, 0))], '#4a3a2e', 'matte', [x, y, z]); return this
  }
  /** A steel roller door. */
  async shutter(side, x, wide, high, color) { const w = wide / 2, n = 12, a = [], b = []; for (let k = 0; k < n; k++) { const y0 = high * k / n, y1 = high * (k + 0.72) / n, y2 = high * (k + 1) / n; a.push([[-w, y0, 0.03], [w, y0, 0.03], [w, y1, 0.075], [-w, y1, 0.075]]); b.push([[-w, y1, 0.075], [w, y1, 0.075], [w, y2, 0.03], [-w, y2, 0.03]]) } const at = this.at(side, x, 0, 0.02); await this.quads(a, color, 'satin', at, YAW[side]); await this.quads(b, color, 'satin', at, YAW[side]); await this.quads([[[-w - 0.1, high, 0.3], [w + 0.1, high, 0.3], [w + 0.1, high + 0.35, 0.3], [-w - 0.1, high + 0.35, 0.3]], [[-w - 0.1, high + 0.35, 0.3], [w + 0.1, high + 0.35, 0.3], [w + 0.1, high + 0.35, 0], [-w - 0.1, high + 0.35, 0]], [[-w - 0.1, high, 0], [w + 0.1, high, 0], [w + 0.1, high, 0.3], [-w - 0.1, high, 0.3]], [[-w - 0.1, high, 0], [-w - 0.1, high, 0.3], [-w - 0.1, high + 0.35, 0.3], [-w - 0.1, high + 0.35, 0]], [[w + 0.1, high, 0.3], [w + 0.1, high, 0], [w + 0.1, high + 0.35, 0], [w + 0.1, high + 0.35, 0.3]]], '#4b4e55', 'satin', at, YAW[side]); return this }
  /** Things that stand on a roof. */
  async rooftop(list) { for (const [name, x, z, yaw = 0] of list) { if (name === 'tank') { for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) await this.put('column_iron_thin', [x + sx * 0.8, this.y - 0.2, z + sz * 0.8], 0, { scale: [1, 0.8, 1], max: 12 }); await this.tank(x, this.y + 2.2, z) } else await this.put(name, [x, this.y - 0.2, z], yaw, { max: 180, scale: name === 'air_conditioner' ? 1.7 : 1 }) } return this }
}
const four = (front, right, back = right, left = right) => ({ front, right, back, left })
/** One brick colour for each house: the pieces come in two reds. */
const BRICK = { red: [0.92, 0.84, 0.8], building_shop_1: [0.78, 0.66, 0.62], building_shop_2: [1, 0.94, 0.86], building_flats_1: [0.86, 0.72, 0.66], building_office_1: [0.62, 0.48, 0.46], building_office_2: [1, 0.9, 0.76], building_depot: [0.6, 0.62, 0.7], building_corner: [0.9, 0.78, 0.7] }
export const PLANS = {
  building_shop_1: [[3, 4], 'store row house flat small', async (b) => { await b.storey(four('Fe', 'b..b', 'b.b', 'b..b')); await b.storey(four('ooo', '.w.w', 'w.w', 'w.w.')); await b.storey(four('ooo', '.w.w', 'w.w', 'w.w.')); await b.corners('column_brick_quoins', 1, 3, { max: 70 }); await b.cornice('brick'); await b.flat(0, 0); await b.awning('front', -1, 2, 2.25, '#b3322c', '#efe6d6'); await b.rooftop([['air_conditioner', 1.2, -1.5, 90], ['chimney_stone', -1.8, -2]]) }],
  building_shop_2: [[4, 4], 'store cafe bakery flat', async (b) => { await b.storey(four('sdss', ';,,;', ';,,;', ';,,;')); await b.storey(four('PP', '.w.w', '.ww.', 'w.w.')); await b.storey(four('PP', '.w.w', '.ww.', 'w.w.')); await b.storey(four('RR', 'TwwT', 'TTTT', 'TwwT')); await b.cornice('stone'); await b.flat(); await b.awning('front', 2, 2, 2.3, '#2f6e4f', '#eee7d8'); await b.awning('front', -3, 1, 2.3, '#2f6e4f', '#eee7d8'); await b.rooftop([['air_conditioner', 2, -2, 0], ['air_conditioner', -1, -2.4, 0]]) }],
  building_flats_1: [[4, 5], 'apartment tenement town house high-rise block', async (b) => { await b.storey(four('bwwb', 'bw.wb', 'bwwb')); for (let l = 0; l < 4; l++) await b.storey(four('tttt', '.w.w.', 'w..w')); await b.storey(four('oTTo', 'TwTwT', 'wTTw')); await b.corners('column_brick_quoins', 0, 6, { max: 60 }); await b.cornice('stone'); await b.flat(); await b.rooftop([['tank', 1.6, -2.4], ['air_conditioner', -2, 1, 90]]) }],
  building_flats_2: [[5, 5], 'apartment mansard paris haussmann', async (b) => { await b.storey(four(';idi;', ';i,i;')); for (let l = 0; l < 3; l++) await b.storey(four('i,i,i', ',i,i,')); await b.storey(four('i,i,i', ',i,i,')); await b.cornice('stone'); b.y -= 0.02; await b.mansard({ front: 'wsw', right: 'wsw', back: 'sss', left: 'wsw' }); await b.rooftop([['chimney_stone', 1.5, 1.6], ['chimney_stone', -1.5, -1.6]]) }],
  building_office_1: [[5, 5], 'glass loft agency skyscraper tower high-rise', async (b) => { await b.storey(four('keFk', 'kkkkk', '__e__', 'kkkkk')); for (let l = 0; l < 5; l++) await b.storey(four('fFF', 'ffhff', 'f-f-f', 'ffhff')); await b.corners('column_iron', 0, 6, { base: 'column_iron_base', cap: 'column_iron_top', max: 40 }); await b.cornice('metal'); await b.flat(); await b.rooftop([['air_conditioner', 2, 2], ['air_conditioner', 0, 2], ['air_conditioner', -2, 2], ['tank', -2, -2.2]]) }],
  building_office_2: [[6, 5], 'brick factory loft high-rise block', async (b) => { await b.storey(four('kkekkk', '_kk__', '__e___', '__kk_')); for (let l = 0; l < 4; l++) await b.storey(four('DDD', '.DD', 'A.A.', 'DD.')); await b.corners('column_corner_brick', 1, 5, { base: 'column_corner_brick_base', cap: 'column_corner_brick_top', max: 60 }); await b.cornice('metal'); await b.flat(); await b.rooftop([['tank', 3, -2], ['air_conditioner', -3, 1, 90], ['air_conditioner', -3, -1.5, 90]]) }],
  building_bank: [[5, 4], 'museum courthouse town hall limestone', async (b) => {
    for (const [side, n] of [['front', 5], ['right', 4], ['back', 5], ['left', 4]]) for (let i = 0; i < n; i++) await b.put('plinth_concrete_2x1', b.at(side, -n + 1 + i * 2, 0, -0.8), YAW[side]); await b.put('stairs_concrete', b.at('front', 0, 0, 0.2), 0, { scale: [1.5, 1, 1] }); b.y = 1
    await b.storey(four(';idi;', ';ii;', ';,,,;', ';ii;')); await b.storey(four(',i,i,', ',ii,', ',i,i,')); await b.cornice('stone'); await b.flat(); for (const x of [-3.4, -1.45, 1.45, 3.4]) for (const l of [0, 1]) await b.put(l ? 'column_limestone_top' : 'column_limestone_base', b.at('front', x, 1 + l * 3, 0.36), 0, { max: 120 }); await b.rooftop([['air_conditioner', 2, -1.5]])
  }],
  building_depot: [[6, 7], 'warehouse factory storage industrial', async (b) => { await b.storey(four('b____b', 'bb.b.bb', 'bbbbbb')); await b.storey({ front: 'AAA', right: '.AAA', back: 'A..A', left: 'AAA.' }); await b.storey({ front: 'AAA', right: '.AAA', back: 'A..A', left: 'AAA.' }); await b.cornice('brick'); await b.flat(); for (const x of [-2, 2]) await b.shutter('front', x, 3.2, 2.5, '#7d8a94'); await b.rooftop([['air_conditioner', 3, 3], ['air_conditioner', 3, 0.5], ['tank', -3, -4]]) }],
  building_corner: [[4, 4], 'shop restaurant diner bar', async (b) => { await b.storey(four('kFe', 'kFk', '____', '__k_')); await b.storey(four('SS', 'SS', '.w.w', 'w.w.')); await b.storey(four('SS', 'SS', '.w.w', 'w.w.')); await b.corners('column_corner_brick', 1, 3, { cap: 'column_corner_brick_top', max: 60 }); await b.cornice('metal'); await b.flat(); await b.awning('front', 0, 2, 2.35, '#23456e', '#e9e4d8'); await b.awning('right', 0, 2, 2.35, '#23456e', '#e9e4d8'); await b.rooftop([['air_conditioner', -1.5, -1.5], ['tank', 1.8, -1.6]]) }],
}
export default {
  family: 'hero', credit: 'downtown-city-megakit', tags: 'building city street urban modern new york downtown',
  async build(pack) {
    const only = process.env.PLAN
    for (const [name, [[w, d], tags, plan]] of Object.entries(PLANS)) { if (only && !new RegExp(only).test(name)) continue; const b = new Block(pack, name, w, d); await plan(b); b.dye(/^city\/brick$/, BRICK[name] ?? BRICK.red, true); b.trim(); await pack.add(name, b.geos, { origin: 'keep', col: 'mesh', max: 21000, tags }); console.log(`   ${name}: ${b.trimmed.join(' / ')} triangles`) }
  },
}
