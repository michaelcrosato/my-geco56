// Puts an example together for every modular kit and draws it: proof that the pieces fit, and pictures for pipeline/notes/kits.md.
//   node pipeline/kits.mjs [names…]      → pipeline/notes/kits/<kit>.jpg
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { closeBrowser } from '../tools/browser.mjs'
import { Site } from './lib/build.mjs'
import { write } from './lib/glb.mjs'
import * as M from './lib/mesh.mjs'
import { Pack } from './models.mjs'
import { drawSheets } from './sheets.mjs'
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.cache', 'kits'), DOC = path.join(ROOT, 'docs', 'dev', 'kits')
const N = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }, TURN = 'nwse' // a quarter turn (yaw +90) takes n to w, w to s, s to e, e to n
const turned = (edges, q) => edges.split(' ').map((e) => TURN[(TURN.indexOf(e) + q) % 4]).sort().join('')
/** The yaw that makes a piece with these open sides join these neighbours. */
const fit = (edges, want) => { const w = [...want].sort().join(''); for (let q = 0; q < 4; q++) if (turned(edges, q) === w) return q * 90; return null }
/** Draws a map of letters where walls fill whole cells and join their neighbours, as the dungeon and arena kits want it. */
async function walls(s, rows, cell, P) {
  const at = (c, r) => rows[r]?.[c] ?? ' ', solid = (x) => '#+o'.includes(x)
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    const x = at(c, r), p = [c * cell, 0, r * cell]; if (x === ' ') continue; if (P.floor) await s.put(P.floor, p)
    if (x === '.') continue; if (x === 'P') { await s.put(P.pillar, p); continue }
    const joins = Object.entries(N).filter(([, [dx, dz]]) => solid(at(c + dx, r + dz))).map(([k]) => k), line = joins.length <= 2 && (joins.every((j) => 'ns'.includes(j)) || joins.every((j) => 'ew'.includes(j)))
    if (line) await s.put(x === '+' ? P.door : x === 'o' ? P.window : P.wall, p, joins.every((j) => 'ns'.includes(j)) ? 90 : 0); else { const [name, edges] = joins.length === 2 ? P.corner : joins.length === 3 ? P.tee : P.cross; await s.put(name, p, fit(edges, joins)) }
  }
}
/** Roads by their open sides: { at: [column, row], name, edges, want }. */
const tile = (s, size, name, edges, c, r, want) => s.put(name, [c * size, 0, r * size], want ? fit(edges, want) : 0)
const EXAMPLES = {
  village: async (s) => { // 6 x 4 m, two storeys: walls on the edges of 2 m cells, facing out
    const W = 3, D = 2; for (const [l, kind, front, side] of [[0, 'stone', ['_window', '_door', '_window'], ['', '_window']], [1, 'plaster', ['_brace_left', '_window', '_brace_right'], ['_window', '']]]) for (const [yaw, list, half, deep] of [[0, front, W, D], [90, side, D, W], [180, front.map(() => ''), W, D], [270, side, D, W]]) for (const [i, x] of list.entries()) { const a = yaw * Math.PI / 180, lx = -half + 1 + i * 2; await s.put(`wall_${kind}${x}`, [Math.cos(a) * lx + Math.sin(a) * deep, l * 3, -Math.sin(a) * lx + Math.cos(a) * deep], yaw); if (x === '_window') await s.put('window_wood', [Math.cos(a) * lx + Math.sin(a) * deep, l * 3, -Math.sin(a) * lx + Math.cos(a) * deep], yaw); if (x === '_door') { await s.put('door_frame_stone', [lx, 0, deep]); await s.put('door_wood_2', [lx - 0.51, 0, deep - 0.08]) } }
    for (const [x, z, yaw] of [[1, 1, 0], [1, -1, 90], [-1, -1, 180], [-1, 1, 270]]) { await s.put('corner_stone', [x * W, 0, z * D], yaw); await s.put('corner_wood', [x * W, 3, z * D], yaw) } await s.put('roof_tile_4x6', [0, 6, 0], 90); await s.put('roof_gable_4', [W, 6, 0], 90); await s.put('roof_gable_4', [-W, 6, 0], 270); await s.put('chimney_stone', [-1.6, 7, -0.9], 90)
    for (const x of [-2, 0, 2]) for (const z of [3, 5]) await s.put('floor_cobble', [x, 0, z]); await s.put('stairs_stone_platform', [5, 0, 1]); await s.put('stairs_stone', [5, 0, 3], 180)
  },
  scifi: async (s) => { // a room of 3 x 2 tiles seen from the front: walls on the edges of 4 m tiles, facing in
    for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) await s.put(c === 1 ? 'floor_scifi_strip' : 'floor_scifi', [c * 4, 0, r * 4])
    const at = (c, r, side) => side === 'n' ? [[c * 4, 0, r * 4 - 2], 0] : side === 'w' ? [[c * 4 - 2, 0, r * 4], 90] : [[c * 4 + 2, 0, r * 4], 270]
    await s.put('wall_scifi_inner', [0, 0, 0], 90); await s.put('wall_scifi_inner', [8, 0, 0], 0); await s.put('door_frame_scifi', ...at(1, 0, 'n')); await s.put('wall_scifi_window', ...at(0, 1, 'w')); await s.put('wall_scifi', ...at(2, 1, 'e'))
    for (const [n, c, r, side] of [['wall_top_scifi_cables', 0, 1, 'w'], ['wall_top_scifi_cables', 2, 1, 'e']]) await s.put(n, ...at(c, r, side)); await s.put('wall_top_scifi_cables_inner', [0, 0, 0], 90); await s.put('wall_top_scifi_cables_inner', [8, 0, 0], 0)
    await s.put('floor_edge_scifi_inner', [0, 0, 0], 90); await s.put('floor_edge_scifi_inner', [8, 0, 0], 0); await s.put('floor_edge_scifi', ...at(0, 1, 'w')); await s.put('floor_edge_scifi', ...at(2, 1, 'e')); await s.put('stairs_scifi', [4, 0, 6], 180); await s.put('terminal_scifi', [6.6, 0, 1.2], 200); await s.put('barrel_scifi', [0.2, 0, 0.4]); await s.put('crate_scifi', [1.4, 0, 4.6], 20)
  },
  city: async (s) => { // the corner of a street: a four-lane crossing with its arms, a house on the block
    await s.put('street_crossing', [0, 0, 0]); for (const k of [0, 1]) { await s.put('street_4_lanes', [12 + k * 6, 0, 0]); await s.put('street_4_lanes', [0, 0, -12 - k * 6], 90) } await s.put('building_corner', [14, 0.1, -14], 270); await s.put('building_shop_2', [22.6, 0.1, -13], 0)
    for (const [n, x, z, yaw] of [['road_mark_yellow', 15, 0, 0], ['road_mark_dashes', 15, 3, 0], ['road_mark_dashes', 15, -3, 0], ['road_mark_arrow_forward', 14, 4.5, 270], ['bollard', 9.8, -7.4, 0], ['planter_railed', 13, -7.6, 0], ['manhole_cover', 3, 2, 0]]) await s.put(n, [x, n === 'planter_railed' || n === 'bollard' ? 0.17 : n === 'manhole_cover' ? 0.03 : 0, z], yaw); await s.put('tree_birch_3', [13, 0.6, -7.6], 0, { scale: 0.8 })
  },
  dungeon: (s) => walls(s, ['######  ', '#....###', '#.P..+.#', '#....###', '###o##  '], 4, { floor: 'toy_floor_stone_large', wall: 'toy_wall', door: 'toy_wall_doorway', window: 'toy_wall_window_arched_open', corner: ['toy_wall_corner', 'w s'], tee: ['toy_wall_tee', 'w e s'], cross: ['toy_wall_cross', 'n e s w'], pillar: 'toy_pillar' }),
  arena: async (s) => { await walls(s, ['#####', '#...#', '#...#', '##+##'], 4, { floor: 'toy_floor_sand', wall: 'toy_wall_arena', door: 'toy_wall_arena_gate', window: 'toy_wall_arena', corner: ['toy_wall_arena_corner', 'w n'], tee: ['toy_wall_arena', 'w e'], cross: ['toy_wall_arena', 'w e'] }); await s.put('toy_column_sandstone', [8, 0, 6]) },
  hexagon: async (s) => { const at = (c, r) => [c * 2 + (r % 2), 0, r * 1.732]
    const map = ['~~cc~~', '~ggfg~', 'rrRrg~', '~gghg~', '~~gg~~']; for (const [r, row] of map.entries()) for (const [c, x] of [...row].entries()) await s.put({ '~': 'toy_hex_water', g: 'toy_hex_grass', c: 'toy_hex_coast_b', f: 'toy_hex_grass', h: 'toy_hex_grass', r: 'toy_hex_road_a', R: 'toy_hex_road_a' }[x], at(c, r), x === 'c' ? 180 : 0)
    await s.put('toy_mini_castle_red', at(3, 1)); await s.put('toy_mini_house_1_red', at(1, 1), 30); await s.put('toy_mini_mountain_1_grass', at(3, 3)); await s.put('toy_mini_market_red', at(4, 2), -30); await s.put('toy_mini_hills_1_trees', at(2, 4)) },
  town: async (s) => { const E = { road_cross: 'n e s w', road_straight: 'n s', road_tee: 'n e s', road_curve: 'e s', road_crosswalk: 'n s' }, put = (n, c, r, want) => tile(s, 10, 'toy_' + n, E[n], c, r, want)
    await put('road_cross', 1, 1, 'nesw'); await put('road_crosswalk', 1, 0, 'ns'); await put('road_straight', 0, 1, 'ew'); await put('road_tee', 2, 1, 'wns'); await put('road_curve', 2, 2, 'nw'); await put('road_curve', 1, 2, 'ne'); await put('road_straight', 2, 0, 'ns')
    await s.put('toy_building_3_tile', [0, 0, 0], 0); await s.put('toy_building_5_tile', [0, 0, 20], 180); await s.put('toy_pavement', [30, 0, 10]); await s.put('toy_building_1_tile', [30, 0, 0], 270); await s.put('toy_building_7_tile', [30, 0, 20], 270); await s.put('toy_car_taxi', [12.2, 0.02, 4], 180) },
  citytiles: async (s) => { const E = { plot_road: 'n s', plot_road_corner: 's w', plot_road_cross: 'n e s w', plot_road_tee: 'e s w', plot_road_lamps: 'n s' }, put = (n, c, r, want) => tile(s, 10, 'toy_' + n, E[n], c, r, want)
    await put('plot_road_tee', 1, 1, 'esw'); await put('plot_road', 0, 1, 'ew'); await put('plot_road_lamps', 1, 2, 'ns'); await put('plot_road_corner', 2, 1, 'ws'); await put('plot_road', 2, 2, 'ns'); await s.put('toy_plot_house_1', [0, 0, 0]); await s.put('toy_plot_shop', [10, 0, 0]); await s.put('toy_plot_house_3', [20, 0, 0]); await s.put('toy_plot_fountain', [0, 0, 20]); await s.put('toy_plot_trees', [30, 0, 10]) },
  track: async (s) => { const E = { straight: 'n s', corner: 's w', finish: 'n s' }, put = (n, c, r, want) => tile(s, 15, 'toy_track_' + n, E[n], c, r, want); await put('corner', 0, 0, 'es'); await put('straight', 1, 0, 'ew'); await put('corner', 2, 0, 'sw'); await put('finish', 0, 1, 'ns'); await put('straight', 2, 1, 'ns'); await put('corner', 0, 2, 'ne'); await put('straight', 1, 2, 'ew'); await put('corner', 2, 2, 'nw'); await s.put('toy_track_tents', [15, 0, 15]) },
  streets: async (s) => { const E = { road_straight: 'e w', road_curve: 'e s', road_tee: 'n s w', road_cross: 'n e s w', road_bridge_water: 'n s', road_raised: 'e w', road_raised_ramp: 'n s', road_bridge_water_ramp: 's n' }, put = (n, c, r, want) => tile(s, 10, 'low_' + n, E[n], c, r, want)
    await put('road_cross', 1, 1, 'nesw'); await put('road_straight', 0, 1, 'ew'); await put('road_curve', 1, 0, 'se'); await put('road_curve', 2, 0, 'ws'); await put('road_straight', 2, 1, 'ew'); await s.put('low_pavement', [0, 0, 0]); await s.put('low_road_raised_ramp', [30, 0, 10], 90); await s.put('low_road_raised', [40, 0, 10]); await s.put('low_road_tee', [10, 0, 20], 90); await s.put('low_streetlight_double', [4, 0.27, 5.6]) },
  spacebase: async (s) => { await s.put('toy_base_module_1', [0, 0, 0]); await s.put('toy_base_tunnel_1', [10, 0, 0]); await s.put('toy_base_module_5', [20, 0, 0]); await s.put('toy_base_tunnel_1', [0, 0, 10], 90); await s.put('toy_base_garage', [0, 0, 20]); await s.put('toy_base_roof_base', [0, 5, 0]); await s.put('toy_base_roof_solar', [0, 5, 20]); for (const x of [-10, 0, 10, 20]) await s.put('toy_cliff_mars_tall', [x, 0, -10], 90) },
  diner: async (s) => { for (const x of [0, 4]) for (const z of [0, 4]) await s.put('toy_floor_checker', [x, 0, z]); await s.put('toy_wall_diner_window_closed', [0, 0, -2]); await s.put('toy_wall_diner_diner_hatch', [4, 0, -2]); await s.put('toy_wall_diner_doorway', [-2, 0, 0], 90); await s.put('toy_wall_diner', [-2, 0, 4], 90); for (const [x, z] of [[-2, -2], [6, -2], [-2, 6]]) await s.put('toy_pillar_diner_1', [x, 0, z]); for (const [n, x] of [['toy_counter_sink_backsplash', 1], ['toy_stove', 3], ['toy_counter_drawers_backsplash', 5]]) await s.put(n, [x, 0, -0.75]); await s.put('toy_cabinet_kitchen', [5, 0, -1.75]); await s.put('toy_table_round_1', [2, 0, 3.6]) },
  graveyard: async (s) => { for (const x of [0, 4, 8]) { await s.put(x === 4 ? 'toy_gate_graveyard' : 'toy_fence_graveyard_iron', [x, 0, 6]); await s.put('toy_fence_graveyard', [x, 0, -6]); for (const z of [-4, 0, 4]) await s.put('toy_ground_dirt', [x, 0, z]) } for (const z of [-4, 0, 4]) { await s.put('toy_fence_graveyard_iron', [-2, 0, z], 90); await s.put('toy_fence_graveyard_iron', [10, 0, z], 90) } for (const [x, z] of [[-2, 6], [-2, -6], [10, 6], [10, -6], [2, 6], [6, 6], [2, -6], [6, -6]]) await s.put('toy_fence_graveyard_pillar', [x, 0, z]); await s.put('toy_crypt', [4, 0, -2]); await s.put('toy_grave_1', [0, 0, 1]); await s.put('toy_grave_2', [8, 0, 1]) },
  scaffold: async (s) => { for (const [n, x, z, yaw] of [['high_corner', 0, 0, 0], ['high_railing', 4, 0, 0], ['medium_railing', 0, 4, 0], ['low_railing', 4, 4, 0]]) await s.put('toy_scaffold_wood_' + n, [x, 0, z], yaw); await s.put('toy_scaffold_wood_stairs', [8, 0, 0]) },
  lowdungeon: async (s) => { for (let x = 0; x < 5; x++) for (let z = 0; z < 4; z++) await s.put('low_floor_stone', [x * 2, 0, z * 2]); for (let x = 0; x < 5; x++) for (const y of [0, 2]) { if (x === 2) continue; await s.put('low_wall_stone', [x * 2, y, -1]) } await s.put('low_arch_stone', [4, 0, -1]); for (let z = 0; z < 4; z++) for (const y of [0, 2]) await s.put('low_wall_stone', [-1, y, z * 2], 90); await s.put('low_column_1', [2, 0, 4]); await s.put('low_column_2', [6, 0, 4]); await s.put('low_stairs_stone', [8, 0, 2]); for (const x of [2, 4]) await s.put('low_railing_stone', [x, 0, 6]) },
  fort: async (s) => { const R = 7.92, L = 14.82; for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) await s.put('real_tower_fort_round', [x * (L + 2 * R - 4), 0, z * (L + 2 * R - 4)]); const m = (L + 2 * R - 4) / 2, e = 2 * m; await s.put('real_wall_fort_1', [m, 0, 1.3], 180); await s.put('real_wall_fort_1', [1.3, 0, m], 270); await s.put('real_wall_fort_2', [e - 1.3, 0, m], 90); await s.put('real_wall_fort_4', [m - 3.7, 0, e - 1.3], 0); await s.put('real_wall_fort_gate_1', [m + 3.7, 0, e - 1.3], 0) },
  prototype: async (s) => { for (const x of [0, 4]) for (const z of [0, 4]) await s.put('toy_floor_grid', [x, 0, z]); await s.put('toy_proto_wall', [0, 0, -2]); await s.put('toy_proto_wall_doorway', [4, 0, -2]); await s.put('toy_proto_wall_window', [-2, 0, 0], 90); await s.put('toy_proto_wall_slope', [-2, 0, 4], 90); await s.put('toy_proto_stairs', [8, 0, 0]); await s.put('toy_proto_cube', [8, 0, -4]); await s.put('toy_proto_box_small', [0, 0, 3]) },
}
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DOC, { recursive: true })
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--')), flag = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }, items = [], view = flag('view', 'iso')
for (const [name, build] of Object.entries(EXAMPLES)) {
  if (wanted.length && !wanted.includes(name) && !wanted.includes(view)) continue
  const pack = new Pack('example', { family: 'hero', tags: '' }), s = new Site(pack, name); await build(s)
  const by = new Map(); for (const g of s.geos) if (!g.level) (by.get(g.mat) ?? by.set(g.mat, []).get(g.mat)).push(g); const meshes = [...by].map(([mat, list], i) => ({ name: 'm' + i, geo: M.merge(list), lods: [], material: mat })), materials = Object.fromEntries(meshes.map((m) => [m.material, { ...pack.materials[m.material], name: m.material, doubleSided: true }]))
  fs.writeFileSync(path.join(OUT, name + '.glb'), write({ meshes, materials })); items.push({ name, url: `/.cache/kits/${name}.glb`, bind: true })
}
for (const it of items) { const [f] = await drawSheets([it], 'kit-' + it.name, { cols: 1, rows: 1, cell: +flag('cell', 760), view, bar: true, zoom: 0.8 }); if (view === 'iso' && !process.argv.includes('--draft')) await sharp(f).extract({ left: 0, top: 60, width: 760, height: 640 }).jpeg({ quality: 80 }).toFile(path.join(DOC, it.name + '.jpg')); console.log(it.name) }
await closeBrowser()
