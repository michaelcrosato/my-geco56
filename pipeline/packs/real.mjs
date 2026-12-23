// Photo-scanned things from Poly Haven, cut down to what a browser game can afford.
import fs from 'node:fs'
import path from 'node:path'
import { held } from '../lib/held.mjs'
import * as M from '../lib/mesh.mjs'
const SRC = new URL('../../.cache/src/materials/', import.meta.url).pathname
/** One line per thing: folder, name, what to do. parts: a pattern picks nodes; each match is a model of its own when the name ends in #. */
export const LIST = [
  // stones and wood
  ['rock_moss_set_01', 'rock_mossy_#', { each: true, max: 1800, col: 'hull', tags: 'boulder forest', drop: 0.12 }], ['rock_moss_set_02', 'rock_mossy_#', { each: true, from: 7, max: 1800, col: 'hull', tags: 'boulder forest', drop: 0.12 }],
  ['boulder_01', 'boulder_rough', { max: 2600, col: 'hull', tags: 'rock' }], ['namaqualand_boulder_03', 'boulder_sandstone_1', { max: 2600, col: 'hull', tags: 'rock desert canyon' }], ['namaqualand_boulder_04', 'boulder_sandstone_2', { max: 2600, col: 'hull', tags: 'rock desert canyon' }],
  ['moon_rock_02', 'rock_moon_1', { scale: 7, max: 1500, col: 'hull', tags: 'space moon grey' }], ['moon_rock_03', 'rock_moon_2', { scale: 14, max: 1500, col: 'hull', tags: 'space moon grey' }], ['rock_face_01', 'cliff_1', { scale: 1.6, max: 5000, col: 'mesh', tags: 'rock wall mountain' }], ['rock_face_02', 'cliff_2', { scale: 1.8, max: 5000, col: 'mesh', tags: 'rock wall mountain mossy' }],
  ['tree_stump_01', 'stump_1', { max: 3000, col: 'hull', drop: 0.15, tags: 'forest' }], ['tree_stump_02', 'stump_2', { max: 3000, col: 'hull', drop: 0.2, tags: 'forest' }], ['dead_quiver_trunk', 'log_pale', { max: 1500, turn: [['z', 90]], tags: 'driftwood trunk desert' }], ['dry_branches_medium_01', 'branch_#', { each: true, max: 900, col: 'none', tags: 'stick twig forest' }],
  // plants
  ['fern_02', 'fern_#', { each: true, plant: 1400 }], ['othonna_cerarioides', 'bush_#', { each: true, only: /_[c-g]$/, plant: 3600 }], ['wild_rooibos_bush', 'bush_dry_#', { each: true, only: /_[b-e]$/, plant: 2200, tags: 'savanna desert' }], ['pachira_aquatica_01', 'sapling_#', { pairs: ['b', 'c'], plant: 4200, tags: 'small tree jungle money tree' }],
  ['periwinkle_plant', 'flower_periwinkle_#', { each: true, only: /_0[456]_/, plant: 1600, tags: 'pink garden' }], ['shrub_03', 'shrub_flowering_#', { each: true, plant: 1200, tags: 'wild meadow' }], ['nettle_plant', 'nettle_#', { each: true, only: /small_a|medium_a|tall_a/, plant: 1500, tags: 'weed herb' }], ['calathea_orbifolia_01', 'plant_calathea_#', { each: true, plant: 1800, tags: 'jungle indoor tropical' }],
  ['flower_gazania', 'flower_gazania_#', { each: true, only: /_[a-e]_/, plant: 1100, tags: 'orange daisy' }], ['celandine_01', 'flower_celandine_#', { each: true, plant: 1100, tags: 'yellow ground' }], ['dandelion_01', 'dandelion_#', { each: true, only: /_[cde]_/, plant: 900, tags: 'yellow flower meadow' }], ['grass_medium_01', 'grass_#', { each: true, only: /large_|mid_|tall_/, plant: 900, tags: 'meadow lawn' }], ['grass_medium_02', 'grass_dry_#', { each: true, only: /_[bce]$/, plant: 900, scale: 1.7, tags: 'meadow savanna' }], ['potted_plant_04', 'plant_potted', { max: 2400, tags: 'succulent indoor office' }],
  // barrels, boxes, rubbish
  ['barrel_01', 'barrel_explosive', { max: 1500, tags: 'red danger oil drum fuel' }], ['barrel_03', 'drum_blue', { max: 1300, tags: 'oil barrel steel industrial' }], ['wine_barrel_01', 'barrel_oak', { max: 2200, tags: 'wine cellar tavern' }], ['wooden_crate_01', 'chest_wood', { max: 2400, part: { lid: /_lid|_latch/ }, hinge: true, tags: 'loot box' }], ['wooden_crate_02', 'chest_sea', { max: 2400, part: { lid: /_lid/ }, hinge: true, tags: 'loot trunk pirate' }],
  ['old_military_crate', 'ammo_crate', { only: /_a$/, max: 3000, part: { lid: /_lid|_latch|_loop/ }, hinge: true, origin: 'ground', tags: 'military army' }], ['old_military_crate', 'ammo_crate_open', { only: /_b$/, max: 3000, origin: 'ground', tags: 'military army' }], ['cardboard_box_01', 'cardboard_box', { max: 900, tags: 'parcel package' }], ['metal_trash_can', 'trash_can', { only: /^metal_trash_can(_handle_(left|right)|_lid)?$/, max: 2600, part: { lid: /_lid/ }, origin: 'ground', tags: 'bin alley' }], ['metal_trash_can', 'trash_can_rusty', { only: /rust/, max: 2600, part: { lid: /_lid/ }, origin: 'ground', tags: 'bin alley' }],
  ['metal_jerrycan_green', 'jerrycan', { max: 2200, tags: 'fuel petrol canister military' }], ['old_tyre', 'tyre', { max: 1400, tags: 'garage junk' }], ['concrete_road_barrier_02', 'barrier_concrete', { max: 1500, tags: 'road block cover' }], ['utility_box_01', 'utility_box', { max: 1800, tags: 'electric cabinet street' }], ['korean_fire_extinguisher_01', 'fire_extinguisher', { max: 2600 }], ['water_manhole_cover', 'manhole_cover', { max: 1200, origin: 'top', col: 'none', tags: 'street' }],
  // statues and vases
  ['marble_bust_01', 'bust_marble', { max: 4000, tags: 'roman antique museum' }], ['gothic_statue', 'statue_queen', { max: 7000, col: 'hull', tags: 'gothic dark throne stone' }], ['lion_head', 'lion_head', { max: 5000, tags: 'bronze statue' }], ['antique_ceramic_vase_01', 'vase_ceramic', { max: 1600, tags: 'china blue white' }], ['brass_vase_03', 'vase_brass', { max: 1300 }],
  // furniture and lights
  ['armchair_01', 'armchair', { max: 3500, tags: 'rococo antique' }], ['sofa_02', 'sofa_leather', { tags: 'chesterfield black' }], ['woodentable_01', 'table_wood', { scale: 1.35 }], ['painted_wooden_chair_01', 'chair_white', {}], ['wooden_picnic_table', 'table_picnic', { max: 3600, tags: 'park garden bench' }], ['gothicbed_01', 'bed_gothic', { max: 5000, tags: 'four poster castle' }], ['wooden_bookshelf_worn', 'bookshelf_empty', { max: 2600 }], ['schooldesk_01', 'desk_school', { max: 2000, tags: 'classroom' }], ['television_01', 'television', { tags: 'crt retro' }],
  ['lantern_01', 'lantern_oil', { max: 3500, light: [0, 0.1, 0], tags: 'storm' }], ['wooden_lantern_01', 'lantern_wood', { max: 2600, part: { door: /_door/ }, light: [0, 0.18, 0] }], ['street_lamp_01', 'street_lamp', { max: 4000, light: [0, 3.4, 0], tags: 'victorian lamp post gas' }], ['industrial_wall_lamp', 'lamp_wall_industrial', { max: 1800, origin: 'keep', mount: 'wall', light: [0, 0, 0.12], tags: 'bulkhead bunker' }], ['lantern_chandelier_01', 'chandelier_lantern', { max: 3000, origin: 'keep', mount: 'ceiling', light: [0, -0.55, 0] }],
  ['brass_candleholders', 'candelabra_#', { each: true, max: 3600, origin: 'ground', tags: 'candle brass antique' }],
  // building pieces
  ['rollershutter_door', 'shutter_door', { only: /door$/, origin: 'ground', tags: 'garage shop roller' }], ['rollershutter_door', 'shutter_door_graffiti', { only: /graffiti/, origin: 'ground', tags: 'garage shop roller' }], ['rollershutter_window_01', 'shutter_window', { only: /_01$/, origin: 'ground', tags: 'shop roller' }], ['rollershutter_window_01', 'shutter_window_graffiti', { only: /graffiti/, origin: 'ground', tags: 'shop roller' }],
  ['large_castle_door', 'door_castle', { max: 5000, part: { door_left: /_left/, door_right: /_right/ }, swing: true, tags: 'gate double wooden iron' }], ['stone_fire_pit', 'fire_pit', { max: 1800, drop: 0.1, light: [0, 0.4, 0], tags: 'campfire camp' }], ['modular_industrial_pipes_01', 'pipe_industrial_#', { each: true, max: 1400, origin: 'center', tags: 'factory sewer steam' }], ['modular_fire_escape', 'fire_escape_*', { each: true, max: 2600, origin: 'keepish', tags: 'city alley stairs metal' }],
  // vehicles, tools, arms
  ['covered_car', 'car_covered', { max: 6000, type: 'vehicle', tags: 'parked tarpaulin' }], ['dutch_ship_medium', 'ship_sail', { max: 15000, keepError: 0.004, turn: [['y', -90]], origin: 'keep', type: 'vehicle', col: 'hull', tags: 'boat pirate galleon sea' }], ['cannon_01', 'cannon', { max: 6000, tags: 'pirate naval artillery' }], ['metal_tool_chest', 'tool_chest', { max: 4000, part: { lid: /_lid$/ }, tags: 'workshop garage' }], ['wooden_ladder_02', 'ladder_step', { max: 2400, tags: 'painter' }],
  ['wooden_axe', 'axe_wood', { held: '', max: 1500 }], ['wooden_hammer_01', 'hammer_claw', { held: 'x', max: 1500 }], ['crowbar_01', 'crowbar', { held: '', max: 1200, tags: 'weapon tool' }], ['pipe_wrench', 'pipe_wrench', { held: 'x', max: 1800 }], ['picke_dirty_01', 'pickaxe', { held: 'x', max: 1800 }], ['kite_shield', 'shield_kite', { held: '', max: 3000, turn: [] }], ['antique_katana_01', 'katana', { held: '', max: 1800 }],
]
const FORT = { wall_thick: 'wall_fort_thick', wall_thin: 'wall_fort', wall_stairs: 'stairs_fort', wall_walkway: 'walkway_fort', tower: 'tower_fort' }
/** Every model of Poly Haven that the packs use: what fetch-polyhaven.mjs fetches. */
export const ids = async () => [...new Set([...LIST, ...(await import('./things.mjs')).LIST].map((x) => x[0]).concat('modular_fort_01'))]
/** A pack from such a list. texture(big, o): how large its pictures are; more: what the list cannot say. */
export function scanned(list, { texture, more, own } = {}) { let now = {}; return {
  family: 'real', credit: 'polyhaven', tags: '', colors: false, apart: own,
  rename: (b, file) => { const s = b.replace(/_1k$|_1$|_diff(_alpha)?$|_diff(_alpha)?_1k$/g, '').replace(/_(diff|1k|alpha)\b/g, ''), id = path.basename(path.dirname(file ?? '')).replace(/^prop-/, ''); return own && !s.startsWith(id) ? `${id}_${s}` : s },
  texture: (b) => { const big = /rock|boulder|cliff|fort|ship|car|statue|bed|sofa|castle/.test(b); return texture?.(big, now) ?? { size: big ? 1024 : 768, normalSize: big ? 1024 : 512, ormSize: big ? 512 : 384, quality: 76 } },
  async material(pack, name, g, file) {
    if (/_(glass|lens|lense)$/i.test(name)) return { mat: pack.glass(), color: false }
    const bottle = /^wine_bottles_01_(glass|wine)_(\w+)/.exec(name); if (bottle) return bottle[1] === 'wine' ? 'drop' : { mat: /green/.test(bottle[2]) ? pack.material('glass_green', { pbrMetallicRoughness: { baseColorFactor: [0.02, 0.07, 0.03, 0.9], metallicFactor: 0, roughnessFactor: 0.08 }, alphaMode: 'BLEND' }) : pack.material('glass_brown', { pbrMetallicRoughness: { baseColorFactor: [0.16, 0.06, 0.015, 0.88], metallicFactor: 0, roughnessFactor: 0.08 }, alphaMode: 'BLEND' }), color: false }
    if (name === 'modular_chainlink_fence_wire') for (let i = 0; i < g.uv.length; i += 2) { const u = g.uv[i]; g.uv[i] = g.uv[i + 1] * 4; g.uv[i + 1] = u * 4 } // four meshes for one, as the file asks
    if (/_bulb$|chandelier_01_lamp$/.test(name)) { await pack.useFlat(); return { mat: 'flat', flat: [1, 0.72, 0.38], finish: 'glow', color: false } }
    void g; void file
  },
  async build(pack) {
    const load = (dir, keep) => { const d = path.join(SRC, 'prop-' + dir), f = fs.readdirSync(d); return pack.load(path.join(d, f.find((x) => /_fixed\.gltf$/.test(x)) ?? f.find((x) => /\.gltf$/.test(x))), keep) }
    const count = {}
    for (const [dir, name, o] of list) { now = o
      if (!fs.existsSync(path.join(SRC, 'prop-' + dir))) { pack.note(`${dir} is not there`); continue }
      const node = (g) => g.path.at(-1), { geos, nodes } = await load(dir, (g) => (!o.only || o.only.test(node(g))) && (!o.group || o.group(node(g)) !== undefined)), opts = { tags: o.tags, max: o.max, scale: o.scale, turn: o.turn, col: o.col, type: o.type, light: o.light, mount: o.mount, keepError: o.keepError ?? 0.006, origin: o.origin === 'keepish' ? 'keep' : o.origin ?? 'drop', shift: o.drop ? [0, -o.drop, 0] : undefined }
      if (o.plant) Object.assign(opts, { col: 'none', sway: true, max: o.plant, keepError: 0.02, double: true })
      if (o.held !== undefined) Object.assign(opts, held(name, o.held, { along: o.along }), o.turn ? { turn: o.turn } : {})
      const put = async (n, list) => {
        const pivots = {}; for (const g of list) { g.part = undefined; for (const [p, r] of Object.entries(o.part ?? {})) if (r.test(node(g))) { g.part = p; pivots[p] ??= { at: nodes[node(g)].slice(12, 15) } } }
        if (o.hinge) { const b = M.bounds(list.filter((g) => g.part)); pivots.lid = { at: [b.mid[0], b.lo[1] + 0.02, b.lo[2]] }; opts.hinge = { part: 'lid', axis: 'x', open: -1.7 } }
        if (o.swing) opts.hinge = { part: 'door_left', axis: 'y', open: 1.6 }; await pack.add(n, list, { ...opts, pivots })
      }
      const pick = geos.filter((g) => !o.only || o.only.test(node(g)))
      if (o.group) { // several parts are one thing: group says which, by the name of the part
        const sets = new Map(); for (const g of pick) { const n = o.group(node(g)); if (n !== undefined) (sets.get(n) ?? sets.set(n, []).get(n)).push(g) }
        for (const [n, list] of [...sets].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) await put(name.replace('#', n), list); continue
      }
      if (o.pairs) { for (const [i, k] of o.pairs.entries()) await put(name.replace('#', i + 1), geos.filter((g) => new RegExp(`_${k}$`).test(node(g))).map((g) => g)); continue }
      if (!o.each) { await put(name, pick); continue }
      const groups = new Map(); for (const g of pick) (groups.get(node(g)) ?? groups.set(node(g), []).get(node(g))).push(g)
      for (const [n, list] of [...groups].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) { const key = name.replace(/[#*]/, ''), i = count[key] = Math.max((count[key] ?? 0) + 1, 1), at = nodes[n].slice(12, 15); await put(name.includes('*') ? key + n.replace(/^modular_fire_escape_/, '') : name.replace('#', i), list.map((g) => pack.move(M.clone(g), [-at[0], o.origin === 'keepish' ? -M.bounds([g]).lo[1] : -at[1], -at[2]]))) }
    }
    await more?.(pack, load)
  },
} }
const node0 = (g) => g.path.at(-1)
export default scanned(LIST, { async more(pack, load) {
    // ---- a stone fort: 22 pieces that fit together
    const { geos, nodes } = await load('modular_fort_01'), groups = new Map(); for (const g of geos) (groups.get(node0(g)) ?? groups.set(node0(g), []).get(node0(g))).push(g)
    for (const [n, list] of [...groups].sort(([a], [b]) => a.localeCompare(b))) { const s = n.replace('modular_fort_01_', ''), at = nodes[n].slice(12, 15), k = Object.keys(FORT).find((x) => s.startsWith(x)), name = (k ? s.replace(k, FORT[k]) : 'fort_' + s).replace(/_0(\d)/g, '_$1').replace('_straight', ''); await pack.add(name, list.map((g) => pack.move(M.clone(g), at.map((x) => -x))), { origin: 'keep', turn: [['y', 90]], shift: /corner|tower/.test(name) ? [0, 0, 0] : [-M.bounds(list).size[2] / 2, 0, 0], kit: { name: 'fort', grid: [7.41, 7.53, 7.41], scheme: 'edge-out' }, role: /tower/.test(name) ? 'tower' : /gate/.test(name) ? 'door' : /stair/.test(name) ? 'stairs' : /corner/.test(name) ? 'corner' : /walkway|floor/.test(name) ? 'wall' : /wall/.test(name) ? 'wall' : 'trim', col: 'mesh', max: 5000, tags: 'castle fortress medieval battlement stone' }) }
} })
