// Whole buildings put together from the village kit, so that a town needs no building work: cottages, houses, tavern, smithy, chapel, towers, mill.
import { Site } from '../lib/build.mjs'
/** Letters of a wall line, from left to right as seen from outside. */
const LETTER = { '.': '', '-': '_plain', '<': '_brace_left', '>': '_brace_right', w: '_window', W: '_window', f: '_window_framed', F: '_window_framed', r: '_window_round', t: '_window_thin', l: '_lattice', D: '_door', O: '_door_round' }
const YAW = { front: 0, right: 90, back: 180, left: 270 }, FLOOR = 3
/** Roof, plaster and timber in other colours, so that a street is not all the same. */
const LOOK = {
  house_small_2: [[0.62, 0.52, 0.5], null, [0.75, 0.68, 0.62]], house_small_3: [[0.85, 0.72, 0.6], [1, 0.86, 0.66], null], house_2: [[0.5, 0.46, 0.5], [0.96, 0.98, 1], [0.42, 0.34, 0.3]], house_3: [[0.9, 0.66, 0.6], [0.72, 0.84, 0.92], [0.7, 0.6, 0.55]], house_4: [[0.66, 0.56, 0.52], [1, 0.8, 0.6], [0.5, 0.42, 0.38]],
  tavern: [[0.78, 0.6, 0.54], [1, 0.94, 0.84], [0.5, 0.4, 0.34]], smithy: [[0.55, 0.5, 0.52], null, [0.62, 0.55, 0.5]], tower_watch: [[0.5, 0.52, 0.62], null, [0.6, 0.52, 0.48]], chapel: [[0.5, 0.52, 0.62], null, [0.55, 0.48, 0.44]], warehouse: [[0.7, 0.6, 0.55], [0.9, 0.84, 0.74], [0.6, 0.52, 0.46]], gatehouse: [[0.5, 0.52, 0.62], null, [0.6, 0.52, 0.48]], windmill: [[0.62, 0.5, 0.46], [1, 0.97, 0.92], [0.62, 0.55, 0.5]],
}
export class Home extends Site {
  /** Walls around a rectangle of w x d cells of 2 m whose middle is at [x, z]. lines: { front, right, back, left }, each a word of letters; _ leaves a gap. open: one walks in where a line is missing (solids.mjs). */
  async storey(kind, level, w, d, lines, { x = 0, z = 0, lit = 0.35, leaf = 'door_wood_2', corners = true } = {}) {
    const y = level * FLOOR
    for (const [side, line] of Object.entries(lines)) {
      const yaw = YAW[side], n = line.length, deep = side === 'front' || side === 'back' ? d : w, a = yaw * Math.PI / 180, at = (lx, ly, lz) => [x + Math.cos(a) * lx + Math.sin(a) * (deep + lz), y + ly, z - Math.sin(a) * lx + Math.cos(a) * (deep + lz)]
      for (const [i, c] of [...line].entries()) {
        if (c === '_') continue; const lx = -n + 1 + i * 2, put = (name, dx = 0, dy = 0, dz = 0, turn = 0, o) => this.put(name, at(lx + dx, dy, dz), yaw + turn, o), glow = () => this.rand() < lit
        await put(`wall_${kind}${kind === 'stone' && '-<>.'.includes(c) ? '' : LETTER[c].replace('_window_framed', kind === 'stone' ? '_window' : '_window_framed')}`, 0, 0, 0, 0, { front: true, mid: c === 'l' ? 60 : undefined, far: `wall_${kind}` })
        if ('wWfF'.includes(c)) { await put('window_wood', 0, 0, 0, 0, { far: null }); await this.pane(1.3, 1.45, at(lx, 1.76, -0.22), yaw, glow()); if (c === 'W' || c === 'F') await put('shutters', 0, 0, 0, 0, { far: null }) }
        if (c === 'r') { await put('window_wood_round', 0, 0, 0, 0, { max: 220, far: null }); await this.pane(1.25, 1.6, at(lx, 1.82, -0.2), yaw, glow()) }
        if (c === 't') { await put('window_wood_thin', 0, 0, 0, 0, { max: 200, far: null }); await this.pane(0.75, 1.55, at(lx, 1.8, -0.2), yaw, glow()) }
        if (c === 'l') await this.pane(1.8, 2.1, at(lx, 1.9, -0.2), yaw, true)
        if (c === 'D') { await put(kind === 'stone' ? 'door_frame_stone' : 'door_frame_wood', 0, 0, 0, 0, { max: 260, far: null }); await put(leaf, -0.51, 0, -0.08, 0, { max: 420, far: null }); await this.quads([[[-0.55, 0, 0], [0.55, 0, 0], [0.55, 2.1, 0], [-0.55, 2.1, 0]]], '#5a3a22', 'matte', at(lx, 0, 0.12), yaw, [2]) }
        if (c === 'O') { await put(kind === 'stone' ? 'door_frame_stone_round' : 'door_frame_wood_round', 0, 0, 0, 0, { max: 300, far: null }); await put(leaf + '_round', -0.51, 0, -0.08, 0, { max: 420, far: null }); await this.quads([[[-0.55, 0, 0], [0.55, 0, 0], [0.55, 2.2, 0], [-0.55, 2.2, 0]]], '#5a3a22', 'matte', at(lx, 0, 0.12), yaw, [2]) }
      }
    }
    if (corners) for (const [sx, sz, yaw] of [[1, 1, 0], [1, -1, 90], [-1, -1, 180], [-1, 1, 270]]) await this.put(kind === 'stone' ? 'corner_stone' : 'corner_wood_wide', [x + sx * w, y, z + sz * d], yaw, { max: 260, error: 0.03, mid: 60, far: 10 })
    return this
  }
  /** A tiled roof with its gables over w x d cells. ridge: 'z' runs front to back, 'x' from side to side. */
  async roof(level, w, d, ridge, { x = 0, z = 0, gables = [1, 1], max } = {}) {
    const y = level * FLOOR, [across, long] = ridge === 'z' ? [w, d] : [d, w], yaw = ridge === 'z' ? 0 : 90; await this.put(`roof_tile_${across * 2}x${long * 2}`, [x, y, z], yaw, { max: max ?? 2600, error: 0.012, mid: 700, far: 120 })
    for (const [k, s] of [[0, 1], [1, -1]]) if (gables[k]) await this.put(`roof_gable_${across * 2}`, ridge === 'z' ? [x, y, z + s * d] : [x + s * w, y, z], ridge === 'z' ? (s > 0 ? 0 : 180) : (s > 0 ? 90 : 270))
    return this
  }
  /** A row of stone edging along the foot of the walls. */
  async curb(w, d, { x = 0, z = 0, skip = [] } = {}) {
    for (const side of Object.keys(YAW)) { if (skip.includes(side)) continue; const yaw = YAW[side], a = yaw * Math.PI / 180, n = side === 'front' || side === 'back' ? w : d, deep = side === 'front' || side === 'back' ? d : w; for (let i = 0; i < n; i++) { const lx = -n + 1 + i * 2; await this.put(`curb_stone_${1 + (i % 2)}`, [x + Math.cos(a) * lx + Math.sin(a) * deep, 0, z - Math.sin(a) * lx + Math.cos(a) * deep], yaw) } }
    return this
  }
}
export const PLANS = {
  house_small_1: [{ tags: 'cottage hut home' }, async (h) => { await h.storey('plaster', 0, 2, 2, { front: 'DW', right: '.t', back: 'w<', left: '>.' }); await h.roof(1, 2, 2, 'x'); await h.put('chimney_stone', [1.1, 3.6, -0.9], 90, { max: 300 }); await h.curb(2, 2, { skip: ['front'] }); await h.put('vine_2', [2.02, 1.6, 0.4], 90) }],
  house_small_2: [{ tags: 'cottage hut home stone' }, async (h) => { await h.storey('stone', 0, 2, 3, { front: 'Ot', right: 'w.w', back: '.w', left: '.w.' }); await h.roof(1, 2, 3, 'z'); await h.put('chimney_cobble', [-1.2, 3.4, -1.6], 0, { max: 300 }) }],
  house_small_3: [{ tags: 'cottage hut home farm' }, async (h) => {
    await h.storey('plaster', 0, 3, 2, { front: '>D<', right: '.w', back: 'w.w', left: '..' }, { leaf: 'door_wood_1' }); await h.roof(1, 3, 2, 'x'); await h.put('chimney_stone', [-1.7, 3.9, -0.8], 90, { max: 300 }); await h.curb(3, 2, { skip: ['front', 'left'] })
    for (const z of [-1, 1]) await h.put('roof_wood', [-3, 1.9, z], 270); for (const z of [-1.9, 1.9]) await h.put('corner_wood', [-4.4, -1, z], 0)
  }],
  house_1: [{ tags: 'home town two storeys' }, async (h) => { await h.storey('stone', 0, 3, 3, { front: 'wOw', right: '.w.', back: 'w.w', left: '.w.' }); await h.storey('plaster', 1, 3, 3, { front: 'FlF', right: '>w<', back: 'w.w', left: '>w<' }); await h.roof(2, 3, 3, 'z'); await h.put('chimney_stone', [1.7, 7.6, -1.6], 0, { max: 300 }); await h.put('roof_dormer', [1.55, 6.35, 0.6], 0, { max: 800 }); await h.put('vine_1', [-2.2, 1.7, 3.1], 0) }],
  house_2: [{ tags: 'home town two storeys merchant' }, async (h) => {
    await h.storey('plaster', 0, 4, 3, { front: 'WDwW', right: '.w.', back: '.ww.', left: '.w.' }, { leaf: 'door_wood_3' }); await h.storey('plaster', 1, 4, 3, { front: '>ff<', right: '>w<', back: 'w..w', left: '>w<' }); await h.roof(2, 4, 3, 'x', { max: 3200 }); await h.put('chimney_stone', [-2.6, 7.7, -1.2], 90, { max: 300 }); await h.curb(4, 3, { skip: ['front'] })
    for (const x of [-1, 1]) { await h.put('balcony', [x, 3.12, 3], 0, { max: 380 }); await h.put('floor_wood', [x, 3.06, 4], 0); await h.put('roof_bracket', [x, 3, 3.1], 0) }
  }],
  house_3: [{ tags: 'home town narrow tall three storeys' }, async (h) => { await h.storey('stone', 0, 2, 3, { front: 'Dw', right: '...', back: '.w', left: '.w.' }, { leaf: 'door_wood_4' }); await h.storey('plaster', 1, 2, 3, { front: 'WW', right: '>.<', back: 'w.', left: '>w<' }); await h.storey('plaster', 2, 2, 3, { front: 'll', right: '.w.', back: '.w', left: '...' }); await h.roof(3, 2, 3, 'z'); await h.put('chimney_cobble', [-1.1, 9.8, -1.6], 0, { max: 300 }); await h.put('lantern_wall', [0, 2.3, 3.12], 0, { max: 400 }) }],
  house_4: [{ tags: 'home town manor wing large' }, async (h) => {
    await h.storey('stone', 0, 3, 4, { front: 'w.w', right: '.w.w', back: 'w.w', left: 'w.w.' }); await h.storey('plaster', 1, 3, 4, { front: 'WlW', right: '>w.<', back: 'w.w', left: '>ww<' }); await h.roof(2, 3, 4, 'z', { max: 3000 })
    await h.storey('stone', 0, 2, 2, { front: 'Dw', right: '.w', back: '.w' }, { x: 5, z: 1, leaf: 'door_wood_3' }); await h.roof(1, 3, 2, 'x', { x: 4, z: 1, gables: [1, 0] }); await h.put('chimney_stone', [-1.7, 7.6, -2.4], 0, { max: 300 }); await h.put('vine_3', [0.2, 1.8, 4.12], 0)
  }],
  tavern: [{ tags: 'inn pub bar beer town' }, async (h) => {
    await h.storey('stone', 0, 4, 4, { front: 'WwOW', right: '.ww.', back: 'w..w', left: '.ww.' }, { lit: 0.7 }); await h.storey('plaster', 1, 4, 4, { front: 'fllf', right: '>ww<', back: 'w..w', left: '>ww<' }, { lit: 0.5 }); await h.roof(2, 4, 4, 'z', { max: 3200 }); await h.put('chimney_stone', [2.4, 7.8, -2], 0, { max: 300 }); await h.put('roof_dormer', [2.1, 6.4, 0.9], 0, { max: 800 }); await h.put('roof_dormer', [-2.1, 6.4, 0.9], 180, { max: 800 })
    for (const x of [-3, -1, 1, 3]) await h.put('roof_wood', [x, 2.05, 4.1], 0, { scale: [1, 0.75, 1] }); for (const [x, y] of [[0, 2.2], [2.05, 2.2]]) await h.put('lantern_wall', [x, y - 0.4, 4.1], 0, { max: 380 }); await h.put('banner_red_arm', [-3.9, 5.2, 4.1], 0, { max: 300 })
    await h.put('barrel', [3.6, 0, 4.7], 0, { max: 380 }); await h.put('barrel', [2.9, 0, 5.1], 40, { max: 380 }); await h.put('table_large', [-2.6, 0, 5.6], 0, { max: 300, scale: 0.85 }); await h.put('bench', [-2.6, 0, 6.5], 0, { max: 260 })
  }],
  smithy: [{ tags: 'blacksmith forge workshop town' }, async (h) => {
    await h.storey('stone', 0, 2, 3, { front: 'Dw', right: '...', back: 'w.', left: '.w.' }, { x: -2 }); await h.roof(1, 2, 3, 'z', { x: -2 }); await h.put('chimney_cobble', [-0.6, 3.2, -1.2], 0, { max: 300, scale: [1.5, 1.35, 1.5] })
    for (const z of [-2, 0, 2]) for (const [k, x] of [0, 1].entries()) await h.put('roof_wood', [0 + x * 1.45, 2.35 - k * 1.02, z], 90, { scale: [1, 0.95, 1.0] }); for (const z of [-2.8, 2.8]) { await h.put('corner_wood_wide', [2.75, -1.25, z], 0); await h.put('beam_brace', [2.75, -1.4, z], z > 0 ? 180 : 0, { scale: 0.8 }) }
    await h.put('anvil_log', [1.5, 0, 1.6], 90, { max: 500 }); await h.put('grindstone', [1.6, 0, -1.9], 30, { max: 700 }); await h.put('weapon_rack', [0.55, 0, 0.3], 90, { max: 900 }); await h.put('bucket_metal', [2.2, 0, 0.6], 0, { max: 250 }); await h.put('barrel', [2.2, 0, -0.8], 0, { max: 380 })
  }],
  tower_watch: [{ tags: 'guard lookout castle keep fortification' }, async (h) => { for (const l of [0, 1, 2, 3]) await h.storey('stone', l, 2, 2, l === 0 ? { front: '.D', right: '..', back: '..', left: '..' } : l === 3 ? { front: 'rr', right: 'rr', back: 'rr', left: 'rr' } : { front: 't.', right: '.t', back: 't.', left: '.t' }, { lit: l === 3 ? 0.6 : 0.3 }); await h.put('roof_tower', [0, 12, 0], 0, { max: 2600, scale: [1, 1.05, 1] }); await h.put('banner_blue', [1, 8.6, 2.12], 0, { max: 200 }) }],
  chapel: [{ tags: 'church temple religion town' }, async (h) => {
    await h.storey('stone', 0, 3, 5, { right: 'r.r.r', back: '.r.', left: 'r.r.r' }, { lit: 0.6 }); await h.storey('stone', 1, 3, 5, { right: '.....', back: '.r.', left: '.....' }, { lit: 0.8 }); await h.roof(2, 3, 5, 'z', { gables: [1, 1], max: 3200 })
    for (const l of [0, 1, 2, 3]) await h.storey('stone', l, 2, 2, l === 0 ? { front: 'OO', right: 't.', back: '..', left: '.t' } : l === 3 ? { front: 'rr', right: 'rr', back: 'rr', left: 'rr' } : { front: l === 1 ? 'tt' : '..', right: '..', back: '..', left: '..' }, { z: 6, lit: 0.6 }); await h.put('roof_tower', [0, 12, 6], 0, { max: 2600, scale: [1, 1.5, 1] })
    for (const s of [-1, 1]) await h.storey('stone', 0, 1, 5, {}, { corners: false }); await h.curb(3, 5, { skip: ['front'] })
  }],
  stable: [{ tags: 'barn horse farm shed' }, async (h) => {
    await h.storey('plaster', 0, 4, 2, { right: '..', back: '.w.w', left: '..' }, { open: true }); await h.roof(1, 4, 2, 'x', { max: 2600 }); for (const x of [-1.33, 1.33]) { await h.put('corner_wood_wide', [x, 0, 2], 0); await h.put('beam_brace', [x, 0, 2], 90, { scale: 0.7 }) } for (const x of [-4, -2, 0, 2]) await h.put('floor_beam', [x + 1, 2.95, 1], 0, {})
    for (const x of [-2.6, 2.6]) await h.put('fence_wood', [x, 0, 1.9], 0, { max: 300 }); await h.put('barrel', [3.5, 0, 0.8], 0, { max: 380 }); await h.put('sack', [-3.3, 0, 0.3], 20, { max: 300 }); await h.put('sack', [-2.8, 0, -0.4], 80, { max: 300 }); await h.put('bucket_wood', [0.6, 0, 2.6], 0, { max: 260 }); await h.put('cart', [6.1, 0, 0.4], 0, { max: 1200 })
  }],
  warehouse: [{ tags: 'barn storage depot trade harbour' }, async (h) => { await h.storey('plaster', 0, 4, 5, { front: '.OO.', right: '.w.w.', back: '.ww.', left: '.w.w.' }, { lit: 0.15 }); await h.storey('plaster', 1, 4, 5, { front: '>ll<', right: '>.w.<', back: '>..<', left: '>.w.<' }, { lit: 0.15 }); await h.roof(2, 4, 5, 'z', { max: 3200 }); await h.curb(4, 5, { skip: ['front'] }); await h.put('crate_large', [3.2, 0, 6], 8, { max: 500 }); await h.put('crate_wood', [-3.2, 0, 5.8], 30, { max: 400 }); await h.put('barrel', [-2.4, 0, 6.2], 0, { max: 380 }) }],
  gatehouse: [{ tags: 'gate town wall castle entrance fortification' }, async (h) => {
    for (const s of [-1, 1]) { for (const l of [0, 1, 2]) await h.storey('stone', l, 2, 2, l ? { front: 't.', right: '..', back: '.t', left: '..' } : { front: '..', right: '..', back: '..', left: '..' }, { x: s * 5 }); await h.put('roof_tower', [s * 5, 9, 0], 0, { max: 2000 }); await h.put('torch_wall', [s * 3.6, 1.7, 2.12], 0, { max: 300 }); await h.put(s < 0 ? 'banner_red' : 'banner_blue', [s * 5, 5.6, 2.14], 0, { max: 200 }) }
    await h.storey('stone', 1.35, 3, 1, { front: '.w.', back: '.w.' }, { corners: false, lit: 1 }); await h.roof(2.35, 3, 2, 'x', { gables: [0, 0], max: 2000 }); for (const z of [-1, 1]) for (const x of [-2, 0, 2]) await h.put('floor_beam', [x, 4.02, z * 1 + 1], 0)
  }],
  windmill: [{ tags: 'mill farm grain flour', spin: { part: 'blades', axis: 'z' } }, async (h, o) => {
    await h.storey('stone', 0, 2, 2, { front: '.O', right: 'w.', back: '..', left: '.w' }); for (const l of [1, 2]) await h.storey('plaster', l, 2, 2, l === 1 ? { front: 'W<', right: '>.', back: 'w<', left: '>w' } : { front: '..', right: '.w', back: '..', left: 'w.' }); await h.roof(3, 2, 2, 'z')
    const c = [0, 9.7, 3.35], beam = (r, roll, dz = 0) => h.put('floor_beam', [c[0] - Math.sin(roll * Math.PI / 180) * r, c[1] + Math.cos(roll * Math.PI / 180) * r, c[2] + dz], 0, { roll: roll + 90, part: 'blades', scale: [1, 0.8, 0.8] })
    for (let k = 0; k < 4; k++) { const a = k * 90 + 20; for (const r of [1, 3, 5]) await beam(r, a, 0.95); for (const r of [2.2, 3.5, 4.8]) { const t = a * Math.PI / 180, off = 0.52, x = c[0] - Math.sin(t) * r + Math.cos(t) * off, y = c[1] + Math.cos(t) * r + Math.sin(t) * off; await h.put('roof_wood_flat', [x, y, c[2] - 1.05], 0, { roll: a, pitch: 90, part: 'blades', scale: [0.44, 1, 0.6], max: 40 }) } }
    o.pivots = { blades: { at: c } }; await h.put('sack', [-1.2, 0, 2.7], 0, { max: 300 }); await h.put('sack', [-1.7, 0, 2.9], 60, { max: 300 })
  }],
}
export default {
  family: 'hero', credit: 'medieval-village-megakit', tags: 'building medieval village house fantasy town',
  async build(pack) {
    const only = process.env.PLAN
    for (const [name, [o, plan]] of Object.entries(PLANS)) { if (only && !new RegExp(only).test(name)) continue; const h = new Home(pack, name), more = { ...o }; await plan(h, more); const [roof, plaster, wood] = LOOK[name] ?? []; if (roof) h.dye(/^village\/roof/, roof); if (plaster) h.dye(/^village\/plaster/, plaster); if (wood) h.dye(/^village\/wood/, wood); h.geos = h.geos.filter((g) => g.mat !== 'glass'); await h.plain(/\/(iron|metal)$/, '#3b3d42', 'metal'); h.trim(); await pack.add(name, h.geos, { origin: 'keep', col: 'mesh', max: 14000, keepError: 0.002, ...more }); console.log(`   ${name}: ${h.trimmed.join(' / ')} triangles`) }
  },
}
